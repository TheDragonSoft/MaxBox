//! Zero-network tests for local drop-in media indexing, LaunchBox GamesDB XML/ZIP cache,
//! BYO-key secret gating, and Field-Lock preservation during scraping.

use megabox_core::config::resolve_media_dir;
use megabox_core::db::CatalogDb;
use megabox_core::model::{Game, GameMetadataPatch, MediaAssetKind};
use megabox_core::scrapers::launchbox_db::LaunchBoxMetadataCache;
use megabox_core::scrapers::local_media::index_local_media_root;
use megabox_core::scrapers::{
    apply_scrape_to_catalog, list_provider_statuses, ProviderStatus, ScraperProviderId,
};
use megabox_core::secrets::{MemorySecretStore, SecretKey, SecretStore};
use std::fs::{self, File};
use std::io::Write;
use tempfile::tempdir;

#[test]
fn provider_statuses_report_honest_not_configured_without_embedded_keys() {
    let store = MemorySecretStore::new();
    let statuses = list_provider_statuses(&store, false);

    let find = |id: ScraperProviderId| statuses.iter().find(|s| s.id == id).unwrap().status.clone();
    assert_eq!(find(ScraperProviderId::LocalMedia), ProviderStatus::Ready);
    assert_eq!(
        find(ScraperProviderId::LaunchBoxDb),
        ProviderStatus::NotConfigured
    );
    assert_eq!(
        find(ScraperProviderId::SteamGridDb),
        ProviderStatus::NotConfigured
    );
    assert_eq!(find(ScraperProviderId::Igdb), ProviderStatus::NotConfigured);

    store
        .set_secret(SecretKey::SteamGridDbApiKey, "user-supplied-key")
        .unwrap();
    let refreshed = list_provider_statuses(&store, true);
    assert_eq!(
        refreshed
            .iter()
            .find(|s| s.id == ScraperProviderId::SteamGridDb)
            .unwrap()
            .status,
        ProviderStatus::Ready
    );
    assert_eq!(
        refreshed
            .iter()
            .find(|s| s.id == ScraperProviderId::LaunchBoxDb)
            .unwrap()
            .status,
        ProviderStatus::Ready
    );
}

#[test]
fn local_media_root_indexes_drop_in_artwork_and_video_snaps() {
    let tmp = tempdir().unwrap();
    let db = CatalogDb::open_in_memory().unwrap();
    let game = Game::new("Chrono Trigger", "snes", 1000).unwrap();
    db.upsert_game(&game).unwrap();

    let box_dir = resolve_media_dir(tmp.path(), "Super Nintendo", MediaAssetKind::BoxFront);
    let spine_dir = resolve_media_dir(tmp.path(), "Super Nintendo", MediaAssetKind::BoxSpine);
    let video_dir = resolve_media_dir(tmp.path(), "Super Nintendo", MediaAssetKind::VideoSnap);
    fs::create_dir_all(&box_dir).unwrap();
    fs::create_dir_all(&spine_dir).unwrap();
    fs::create_dir_all(&video_dir).unwrap();

    fs::write(box_dir.join("Chrono Trigger.png"), b"png").unwrap();
    fs::write(spine_dir.join("chrono-trigger.jpg"), b"jpg").unwrap();
    fs::write(video_dir.join("Chrono Trigger.mp4"), b"mp4").unwrap();

    let linked = index_local_media_root(&db, tmp.path()).unwrap();
    assert_eq!(linked, 3);

    let details = db.get_game_details(&game.id).unwrap().unwrap();
    assert!(details
        .media
        .contains_key(MediaAssetKind::BoxFront.as_str()));
    assert!(details
        .media
        .contains_key(MediaAssetKind::BoxSpine.as_str()));
    assert!(details
        .media
        .contains_key(MediaAssetKind::VideoSnap.as_str()));
}

#[test]
fn launchbox_metadata_zip_streams_into_cache_and_respects_field_locks() {
    let tmp = tempdir().unwrap();
    let zip_path = tmp.path().join("Metadata.zip");
    {
        let file = File::create(&zip_path).unwrap();
        let mut zip = zip::ZipWriter::new(file);
        zip.start_file("Metadata.xml", zip::write::SimpleFileOptions::default())
            .unwrap();
        zip.write_all(
            br#"<?xml version="1.0" standalone="yes"?>
<LaunchBox>
  <Game>
    <Name>Super Metroid</Name>
    <Platform>Super Nintendo Entertainment System</Platform>
    <ReleaseYear>1994</ReleaseYear>
    <Developer>Nintendo R&amp;D1</Developer>
    <Publisher>Nintendo</Publisher>
    <Overview>Explore Zebes to recover the last Metroid.</Overview>
    <Genres>Action; Adventure</Genres>
    <MaxPlayers>1</MaxPlayers>
  </Game>
</LaunchBox>"#,
        )
        .unwrap();
        zip.finish().unwrap();
    }

    let mut cache = LaunchBoxMetadataCache::open_in_memory().unwrap();
    let imported = cache.import_from_path(&zip_path).unwrap();
    assert_eq!(imported, 1);

    let scraped = cache
        .lookup("snes", "Super Metroid")
        .unwrap()
        .expect("found in launchbox cache");
    assert_eq!(scraped.release_year, Some(1994));
    assert_eq!(scraped.developer.as_deref(), Some("Nintendo R&D1"));
    assert_eq!(
        scraped.genres.as_deref(),
        Some(&["Action".to_owned(), "Adventure".to_owned()][..])
    );

    // Lock developer manually, then apply scraped metadata
    let db = CatalogDb::open_in_memory().unwrap();
    let game = Game::new("Super Metroid", "snes", 1000).unwrap();
    db.upsert_game(&game).unwrap();
    db.apply_user_metadata_patch(
        &game.id,
        &GameMetadataPatch {
            developer: Some(Some("Custom Locked Dev".to_owned())),
            lock_edited_fields: true,
            ..GameMetadataPatch::default()
        },
    )
    .unwrap();

    let (meta_ok, _) = apply_scrape_to_catalog(&db, &game.id, Some(&scraped), &[]).unwrap();
    assert!(meta_ok);

    let updated = db.get_game(&game.id).unwrap().unwrap();
    assert_eq!(updated.developer.as_deref(), Some("Custom Locked Dev"));
    assert_eq!(updated.release_year, Some(1994));
    assert_eq!(updated.publisher.as_deref(), Some("Nintendo"));
}
