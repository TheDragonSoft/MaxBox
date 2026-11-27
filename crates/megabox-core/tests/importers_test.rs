//! Zero-PII golden fixture & property tests for PC storefront importers and ROM/multi-disc scanner.

use megabox_core::db::CatalogDb;
use megabox_core::emulators::profiles::{
    build_emulator_args, built_in_emulator_profiles, discover_retroarch_cores,
};
use megabox_core::emulators::rom_scanner::{parse_rom_filename, scan_rom_directory};
use megabox_core::importers::epic::scan_epic_manifests_dir;
use megabox_core::importers::gog::scan_gog_install_roots;
use megabox_core::importers::merge_candidates;
use megabox_core::importers::standalone::{parse_lnk_bytes, scan_standalone_dir};
use megabox_core::importers::steam::{parse_vdf, scan_steam_root};
use megabox_core::importers::xbox::scan_xbox_roots;
use megabox_core::model::MediaAssetKind;
use proptest::prelude::*;
use std::fs;
use tempfile::tempdir;

#[test]
fn steam_epic_gog_cross_store_collapses_into_one_game_with_multiple_targets() {
    let tmp = tempdir().unwrap();

    // Steam fixture: libraryfolders.vdf + appmanifest + local librarycache art
    let steam_root = tmp.path().join("Steam");
    let steamapps = steam_root.join("steamapps");
    let libcache = steam_root.join("appcache").join("librarycache");
    fs::create_dir_all(&steamapps).unwrap();
    fs::create_dir_all(&libcache).unwrap();

    fs::write(
        steamapps.join("libraryfolders.vdf"),
        format!(
            "\"libraryfolders\"\n{{\n  \"0\"\n  {{\n    \"path\" \"{}\"\n  }}\n}}\n",
            steam_root.to_string_lossy().replace('\\', "\\\\")
        ),
    )
    .unwrap();
    fs::write(
        steamapps.join("appmanifest_292030.acf"),
        r#""AppState"
{
    "appid" "292030"
    "name" "The Witcher 3: Wild Hunt"
    "StateFlags" "4"
    "installdir" "The Witcher 3"
}"#,
    )
    .unwrap();
    fs::write(
        steamapps.join("appmanifest_228980.acf"),
        r#""AppState"
{
    "appid" "228980"
    "name" "Steamworks Common Redistributables"
    "StateFlags" "4"
}"#,
    )
    .unwrap();
    fs::write(libcache.join("292030_library_600x900.jpg"), b"fakejpg").unwrap();
    fs::write(libcache.join("292030_logo.png"), b"fakepng").unwrap();

    // GOG fixture: same game owned on GOG too
    let gog_root = tmp.path().join("GOGGames").join("Witcher3");
    fs::create_dir_all(&gog_root).unwrap();
    fs::write(
        gog_root.join("goggame-1207664643.info"),
        r#"{
            "gameId": "1207664643",
            "rootGameId": "1207664643",
            "name": "The Witcher 3: Wild Hunt",
            "playTasks": [{ "isPrimary": true, "path": "bin\\x64\\witcher3.exe" }]
        }"#,
    )
    .unwrap();

    // Epic fixture
    let epic_dir = tmp.path().join("EpicManifests");
    fs::create_dir_all(&epic_dir).unwrap();
    fs::write(
        epic_dir.join("hades.item"),
        r#"{
            "DisplayName": "Hades",
            "AppName": "Minos",
            "MainGameAppName": "Minos",
            "CatalogNamespace": "ns1",
            "CatalogItemId": "id1",
            "InstallLocation": "C:\\Games\\Hades",
            "LaunchExecutable": "Hades.exe",
            "bIsIncompleteInstall": false,
            "AppCategories": ["games"]
        }"#,
    )
    .unwrap();

    let mut candidates = scan_steam_root(&steam_root);
    assert_eq!(candidates.len(), 1); // Steamworks Redistributables filtered out
    assert_eq!(candidates[0].discovered_media.len(), 2);

    candidates.extend(scan_gog_install_roots(&[tmp.path().join("GOGGames")]));
    candidates.extend(scan_epic_manifests_dir(&epic_dir));

    let db = CatalogDb::open_in_memory().unwrap();
    let report = merge_candidates(&db, &candidates).unwrap();
    assert_eq!(report.games_added, 2); // Witcher 3 + Hades
    assert_eq!(report.games_updated, 1); // Witcher 3 merged Steam + GOG
    assert_eq!(report.targets_linked, 3);
    assert_eq!(report.media_linked, 2);

    let details = db
        .get_game_details("windows:the-witcher-3-wild-hunt")
        .unwrap()
        .expect("merged game");
    assert_eq!(details.targets.len(), 2);
    assert!(details
        .media
        .contains_key(MediaAssetKind::BoxFront.as_str()));
    assert!(details
        .media
        .contains_key(MediaAssetKind::ClearLogo.as_str()));
}

#[test]
fn steam_nested_hashed_librarycache_and_cdn_fallback_resolve_artwork() {
    let tmp = tempdir().unwrap();
    let steam_root = tmp.path().join("Steam");
    let steamapps = steam_root.join("steamapps");
    let hashed_dir = steam_root
        .join("appcache")
        .join("librarycache")
        .join("1091500")
        .join("a1b2c3d4e5f6");
    fs::create_dir_all(&steamapps).unwrap();
    fs::create_dir_all(&hashed_dir).unwrap();

    fs::write(
        steamapps.join("libraryfolders.vdf"),
        format!(
            "\"libraryfolders\"\n{{\n  \"0\"\n  {{\n    \"path\" \"{}\"\n  }}\n}}\n",
            steam_root.to_string_lossy().replace('\\', "\\\\")
        ),
    )
    .unwrap();
    // Game 1: modern Steam nested hashed librarycache art
    fs::write(
        steamapps.join("appmanifest_1091500.acf"),
        r#""AppState"
{
    "appid" "1091500"
    "name" "Cyberpunk 2077"
    "StateFlags" "4"
    "installdir" "Cyberpunk 2077"
}"#,
    )
    .unwrap();
    fs::write(hashed_dir.join("library_600x900_2x.jpg"), b"cover").unwrap();
    fs::write(hashed_dir.join("header.jpg"), b"header").unwrap();
    fs::write(hashed_dir.join("library_hero.jpg"), b"hero").unwrap();
    fs::write(hashed_dir.join("logo.png"), b"logo").unwrap();

    // Game 2: Steam game with NO local cache files -> should fall back to Steam CDN URLs
    fs::write(
        steamapps.join("appmanifest_1245620.acf"),
        r#""AppState"
{
    "appid" "1245620"
    "name" "ELDEN RING"
    "StateFlags" "4"
    "installdir" "ELDEN RING"
}"#,
    )
    .unwrap();

    let candidates = scan_steam_root(&steam_root);
    assert_eq!(candidates.len(), 2);

    let db = CatalogDb::open_in_memory().unwrap();
    merge_candidates(&db, &candidates).unwrap();

    let games = db
        .query_games(&megabox_core::model::GameQuery::default())
        .unwrap();
    let cards = db.enrich_games_to_cards(games).unwrap();
    assert_eq!(cards.len(), 2);

    let cp = cards
        .iter()
        .find(|c| c.game.id == "windows:cyberpunk-2077")
        .expect("cyberpunk card");
    assert!(cp
        .artwork
        .cover
        .as_deref()
        .unwrap()
        .ends_with("library_600x900_2x.jpg"));
    assert!(cp
        .artwork
        .header
        .as_deref()
        .unwrap()
        .ends_with("header.jpg"));
    assert!(cp
        .artwork
        .hero
        .as_deref()
        .unwrap()
        .ends_with("library_hero.jpg"));
    assert!(cp.artwork.logo.as_deref().unwrap().ends_with("logo.png"));

    let er = cards
        .iter()
        .find(|c| c.game.id == "windows:elden-ring")
        .expect("elden ring card");
    assert_eq!(
        er.artwork.cover.as_deref(),
        Some("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900.jpg")
    );
    assert_eq!(
        er.artwork.header.as_deref(),
        Some(
            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg"
        )
    );
    assert_eq!(
        er.artwork.hero.as_deref(),
        Some("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_hero.jpg")
    );
    assert_eq!(
        er.artwork.logo.as_deref(),
        Some("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/logo.png")
    );
}

#[test]
fn xbox_and_standalone_importers_discover_games_and_skip_uninstallers() {
    let tmp = tempdir().unwrap();

    let xbox_root = tmp.path().join("XboxGames");
    let halo_content = xbox_root.join("Halo Infinite").join("Content");
    fs::create_dir_all(&halo_content).unwrap();
    fs::write(
        halo_content.join("MicrosoftGame.config"),
        r#"<?xml version="1.0" encoding="utf-8"?>
<Game configVersion="1">
  <Identity Name="Microsoft.254428597CFE2" Publisher="CN=Microsoft" Version="1.0.0.0"/>
  <ExecutableList>
    <Executable Name="HaloInfinite.exe" Id="Game"/>
  </ExecutableList>
  <ShellVisuals DefaultDisplayName="Halo Infinite"/>
</Game>"#,
    )
    .unwrap();
    let xbox_games = scan_xbox_roots(&[xbox_root]);
    assert_eq!(xbox_games.len(), 1);
    assert_eq!(xbox_games[0].canonical_title, "Halo Infinite");

    let standalone_root = tmp.path().join("DRMFree");
    let celeste_dir = standalone_root.join("Celeste");
    fs::create_dir_all(&celeste_dir).unwrap();
    fs::write(celeste_dir.join("Celeste.exe"), b"MZ").unwrap();
    fs::write(celeste_dir.join("unins000.exe"), b"MZ").unwrap();
    let standalone = scan_standalone_dir(&standalone_root);
    assert_eq!(standalone.len(), 1);
    assert_eq!(standalone[0].canonical_title, "Celeste");
}

#[test]
fn rom_scanner_collapses_m3u_multi_disc_and_cue_tracks_and_builds_emulator_args() {
    let tmp = tempdir().unwrap();
    let ps1_dir = tmp.path().join("ps1");
    fs::create_dir_all(&ps1_dir).unwrap();

    // Multi-disc game managed by .m3u
    fs::write(ps1_dir.join("Final Fantasy VII (USA) (Disc 1).chd"), b"d1").unwrap();
    fs::write(ps1_dir.join("Final Fantasy VII (USA) (Disc 2).chd"), b"d2").unwrap();
    fs::write(ps1_dir.join("Final Fantasy VII (USA) (Disc 3).chd"), b"d3").unwrap();
    fs::write(
        ps1_dir.join("Final Fantasy VII (USA).m3u"),
        "Final Fantasy VII (USA) (Disc 1).chd\nFinal Fantasy VII (USA) (Disc 2).chd\nFinal Fantasy VII (USA) (Disc 3).chd\n",
    )
    .unwrap();

    // Standalone .cue referencing .bin track (track must not duplicate)
    fs::write(
        ps1_dir.join("Castlevania - Symphony of the Night (USA).bin"),
        b"b",
    )
    .unwrap();
    fs::write(
        ps1_dir.join("Castlevania - Symphony of the Night (USA).cue"),
        "FILE \"Castlevania - Symphony of the Night (USA).bin\" BINARY\n  TRACK 01 MODE2/2352\n",
    )
    .unwrap();

    // Two regional copies of one title -> collapses to one canonical game with 2 LaunchTargets
    fs::write(ps1_dir.join("Metal Gear Solid (USA) (Rev 1).chd"), b"u").unwrap();
    fs::write(ps1_dir.join("Metal Gear Solid (Europe).chd"), b"e").unwrap();

    let exts = vec!["m3u".into(), "chd".into(), "cue".into(), "bin".into()];
    let cands = scan_rom_directory(&ps1_dir, "ps1", "duckstation", None, &exts);
    assert_eq!(cands.len(), 4); // FF7 (.m3u), Castlevania (.cue), MGS USA, MGS Europe

    let db = CatalogDb::open_in_memory().unwrap();
    let report = merge_candidates(&db, &cands).unwrap();
    assert_eq!(report.games_added, 3); // FF7, Castlevania, Metal Gear Solid
    assert_eq!(report.targets_linked, 4);

    let mgs = db
        .get_game_details("ps1:metal-gear-solid")
        .unwrap()
        .expect("mgs collapsed");
    assert_eq!(mgs.targets.len(), 2);

    // Emulator profiles & RetroArch core discovery
    let ra_dir = tmp.path().join("RetroArch");
    fs::create_dir_all(ra_dir.join("cores")).unwrap();
    fs::write(ra_dir.join("cores").join("snes9x_libretro.dll"), b"dll").unwrap();
    assert_eq!(discover_retroarch_cores(&ra_dir), vec!["snes9x_libretro"]);

    let profiles = built_in_emulator_profiles();
    let ra = profiles.iter().find(|p| p.id == "retroarch").unwrap();
    let argv = build_emulator_args(
        ra,
        "D:\\ROMs\\snes\\chrono.sfc",
        Some("snes9x_libretro.dll"),
    );
    assert_eq!(
        argv,
        vec![
            "-f",
            "-L",
            "snes9x_libretro.dll",
            "D:\\ROMs\\snes\\chrono.sfc"
        ]
    );
}

proptest! {
    #[test]
    fn parsers_never_panic_on_arbitrary_input(raw in ".*", bytes in prop::collection::vec(any::<u8>(), 0..256)) {
        let _ = parse_vdf(&raw);
        let _ = parse_rom_filename(&raw);
        let _ = parse_lnk_bytes(&bytes);
    }
}
