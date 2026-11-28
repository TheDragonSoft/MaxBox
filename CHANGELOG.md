# Changelog

All notable changes to MaxBox are documented here.

## [0.8.0] — 2026-11-28

### Summaries

- **[app, tooling]** Per-platform background music (second v1.1 item, built on the reserved MediaAssetKind::Music slot — no migrations): the local media indexer now binds a platform-default track (<MediaRoot>/<Platform>/Music/<Platform>.mp3) to every game of that platform lacking its own music (source platform_music; per-game matches always win; locked assets never touched), and upsert_media_asset gained change detection so unchanged bindings are never recounted in media_linked. Game Details plays the game's music via a hidden looping <audio> (background_music_enabled config, default on, Storage-page toggle) that unmounts on navigation AND on game-session start (new session_running store flag — ADR-0003 §7 suspend rule). Mock backend ships a procedurally generated ~4KB WAV for the E2E attached-assertion. Reviewer FIX applied (session suspension); NITs applied (sibling-consistent toggle read, onError fallback, honest linked counts).

- **[app, tooling]** RetroAchievements integration (first v1.1 item): user credentials (username + Web API key) live in the OS keyring via SecretStore; new core client verified against the live RA docs + RAWeb source — X-API-Key header only (never in URLs, so reqwest error text can't leak it), API_GetGameList.php (per-console, session-cached per the docs' aggressive-caching guidance) with exact-title matching, API_GetGameInfoAndUserProgress.php for real per-achievement chips, verified console-ID map (Dreamcast=40, NDS=18, Arcade=27 — corrections vs commonly cited values), badge URLs on media.retroachievements.org. games.ra_game_id added via an ATOMIC migration 0002 (BEGIN IMMEDIATE/COMMIT so a crash can't brick the catalog); auto-resolved matches persist and stay user-correctable (SET MATCH BY ID with strict numeric validation, available in every state); details view gains an Achievements tab with honest not_configured/no_match/error/progress states and earned-first chips. Mock backend ships procedural fixtures; e2e covers the credentials flow. Reviewer's 4 FIXes applied: sanitized error text (status only), correctable progress-state matches, numeric-input guard, atomic migration.

- **[app]** Token-only theming completes the 1.1 backlog: three built-in themes (Steam Dark identity, Neon Arcade obsidian/cyan/rose, Clean Glass frosted/emerald) ship as compile-time constant tables applying all 17 --color-bp-* tokens to <html> with a data-theme attribute, applied on boot, refreshConfig and patchConfig (every config path, incl. onboarding). Customization gains a real theme picker (built-in themes only — user JSON packs load as metadata and honestly state that pack colors apply once pack support is wired); picker mirrors the applier's resolution exactly via exported resolveThemeId so a stale/empty active_theme never desyncs ring vs reality. Mock bootstrap returns the three manifests verbatim from themes.rs. Compile-time-typed token keys make a missing token a build error. Reviewer BLOCKER fixed (e2e theme-switch steps had been lost to the runtime crash — restored with neon-arcade + revert-to-steam-dark assertions) plus its FIXes and the red/rose differentiation in neon-arcade.

### Features

- `4e98657` feat(ui): token-only theming with three built-in themes
- `4319b09` feat(ui): per-platform background music on game details
- `4a8f5aa` feat: RetroAchievements integration (credentials, matching, chips)

## [0.7.0] — 2026-11-27

### Summaries

- **[app, tooling, docs]** Attract mode idle showcase (pulled forward from the v1.1 deferrals, ADR-0003 amendment appended): after 90 idle seconds on a booted, overlay-free, session-free shell the full-screen showcase arms — rotating hero artwork with a slow Ken Burns drift and hero-fade crossfades, logo/title with honest fallbacks, platform+playtime caption, pulsing 'press any button' hint; honest empty state when no hero art exists. Dismissal input is swallowed (module-level attractJustDismissed flag + capture-phase pointerdown swallow) so dismissing can never double-act on a focused control; game sessions force-exit; prefers-reduced-motion neutralizes both animations. Config flag attract_mode_enabled (default on, Settings → System toggle) with regenerated bindings; e2e uses Playwright virtual clock (runFor 91s) to exercise the real idle path.

- **[app, tooling]** Settings completion: Launch at Startup toggle (Power page) wires the orphaned config.launch_on_startup through save_settings -> os set_launch_on_startup (Windows Run key); per-target pre-launch / post-exit hooks editor on the Game Properties versions page backed by the new set_launch_target_hooks IPC command (kiosk EditGame gate, trim/empty clears the hook) — launcher.rs already executes both hooks around the session. Reviewer's stale-props FIX applied: fresh details are pushed to the parent after saves so remounting editors can never re-seed (or silently clear) saved hooks; also tightened the missing kiosk gate on the pre-existing set_default_target command (Rust + mock parity).

### Features

- `e564ec9` feat(ui): attract-mode idle showcase with Ken Burns hero rotation
- `289ebd6` feat(settings): launch-at-startup toggle + per-target launch hooks editor

## [0.6.0] — 2026-11-27

### Summaries

- **[app, tooling]** Wire the four BYO-key scrapers (SteamGridDB, IGDB, ScreenScraper, EmuMovies) end to end: new scrapers::game_pipeline keyed pipeline (providers run only when every credential is configured, per-provider failures isolated as warnings), scrape_game on-demand IPC command with kiosk EditGame gate + bounded HTTP client and an honest no-providers error, Scrape After Import setting gating the background pass (boot + post-scan), keyed-first auto pass with zero-key fallback, and 'Scrape metadata & artwork…' SCRAPE NOW action in the Game Properties General page. apply_scraped_metadata now reports whether anything actually changed (locked/empty/identical values never bump updated_at or claim metadata_updated).

- **[app]** Video snaps playback: new VideoSnap component mounts a muted, looping, playsInline <video> after a 900ms focus dwell (config.video_snaps_enabled gates it; broken/missing snaps honestly fall back to the poster), wired into the Home spotlight lead card, Library poster capsules (per-capsule DOM focus), and the Game Details hero — always beneath the scrims/logo so text stays readable, with bp-hero-fade crossfades matching the Steam BP hero treatment. Mock backend advertises a ~2.5KB procedurally generated WebM (headless-Chromium canvas capture) so E2E asserts real playback; Tauri paths unchanged (maxbox-media:// streams real snap files). Zero Rust changes: backend already resolves GameArtwork.video.

- **[app]** Windows CI caught the legacy data migration missing TOML-escaped backslash paths: the settings.toml media-root rewrite now handles both raw and escaped legacy prefixes (plus a raw-form test), fixing the v0.5.0 tagged build.

### Features

- `f3ee7c9` feat(ui): debounced video snap playback on focused cards + details hero
- `28b1bdb` feat(scrapers): wire BYO-key providers end to end

## [1.0.0] — 2026-11-27

### Summaries

- **[app, tooling, ci, docs]** Full product rebrand MegaBox -> MaxBox (ADR-0005): crates maxbox-core/maxbox-win, binary maxbox.exe, media protocol maxbox-media://, data dir %LOCALAPPDATA%/MaxBox with one-time legacy migration (dir rename + settings.toml media-root prefix rewrite, tested), updater slug, registry Run key, release scripts/workflows (MaxBox release titles, maxbox-* assets), @maxbox/ui package, UI strings/wordmarks, README + marketing site.

- **[app]** Console sound design + motion polish: original WebAudio synth engine (nav tick, confirm/back chirps, error buzz, boot pad — zero audio assets), sounds wired into the central 10-foot input router + error toasts + boot; boot splash with logo and animated loading bar; view-swap rise+fade on route changes; hero artwork crossfade on spotlight changes; staggered card entrances on Home shelves/grids; interface-sound toggle + volume in Quick Access; prefers-reduced-motion disables all motion.

### Features

- `479c75a` feat!: full rebrand MegaBox -> MaxBox with legacy data migration (ADR-0005)
- `43aab1c` feat(ui): console sound design + motion polish (sfx, boot splash, transitions)

## [0.4.0] — 2026-11-27

### Summaries

- **[docs]** New marketing README (logo, badges, screenshots, build instructions, controls table) + self-contained static marketing site in website/ (dark Big Picture aesthetic, hero, features, screenshots lightbox, download CTA, Valve non-affiliation disclaimer) + GitHub Actions Pages deployment workflow.

- **[app, tooling, docs]** Automatic zero-key artwork sync: new scrapers/steam_store.rs resolves any game title against the public Steam storefront catalog (storesearch + appdetails, verified keyless) and streams verified CDN artwork (header/library_600x900/hero/logo on shared.akamai.steamstatic.com) into the Media Root; new scrapers/auto.rs background pass (boot +4s and after every scan, paused during gameplay, honors user locks, capped at 250 games/run with 4-way concurrency) walks artless games and falls back to an auto-downloaded LaunchBox GamesDB Metadata.zip metadata cache; new typed ScrapeProgressEvent + db.list_games_without_media; UI toasts completion and refreshes shelves live.

- **[app, tooling, docs]** Rebuild apps/ui from scratch as a pure Steam Big Picture-style console UI (original code): expanding hero carousel + What's New/Friends/Recommended rails, poster-wall Library with LB/RB tabs, cinematic Game Details with properties modal, console Settings, main-menu/search/profile/quick-access/OSK overlays, onboarding wizard; new spatial focus engine + dual-layer gamepad input; kept Tauri bindings & IPC mock untouched; rewrote unit + Playwright E2E to the new flows.

### Features

- `06f1726` feat(core): automatic zero-key artwork sync for every game
- `85cd460` feat(ui): rebuild apps/ui from scratch as pure Big Picture console UX

### Maintenance & Docs

- `fe12cb4` docs: marketing README + static website + GitHub Pages deploy workflow
- `dce073a` ci(forgejo): remove unsupported permissions field to silence workflow warning [skip-note]

## [0.3.0] — 2026-11-27

### Summaries

- **[app, docs]** Rebuild MegaBox as a pure Steam Big Picture (GamepadUI) launcher with working Windows XInput + HTML5 gamepad navigation, fixed Steam artwork & Windows media protocol resolution, and native custom game + artwork adding (ADR-0004).

### Features

- `9686940` feat(ui): rebuild pure Steam Big Picture UX, fix Windows gamepad & artwork, add custom game pickers

## [0.2.2] — 2026-11-27

### Summaries

- **[ci, tooling, docs]** Add automated Forgejo tag-release workflow (.forgejo/workflows/forgejo-release.yml) and tooling/publish-forgejo-release.py publishing Portable ZIP, standalone GUI megabox.exe and SHA256SUMS.txt directly to Forgejo Releases

### Maintenance & Docs

- `aebfacb` ci(forgejo): publish Windows portable releases directly to Forgejo Releases on v* tags
- `570e9d5` ci(forgejo): verify Windows cross-build without 500ing Forgejo artifact upload [skip-note]
- `7eaa0f8` ci(forgejo): switch artifact upload to actions/upload-artifact@v3 [skip-note]

## [0.2.1] — 2026-11-27

### Summaries

- **[ci]** Use Forgejo official upload-artifact@v4 in .forgejo/workflows/devbox-ci.yml to avoid GitHub GHESNotSupportedError on devbox-runner

- **[ci, tooling]** Pin shared CARGO_TARGET_DIR cache and 30m timeout on devbox-host Forgejo CI and honor CARGO_TARGET_DIR in tooling/check-windows.sh

### Maintenance & Docs

- `4653023` ci(forgejo): use shared devbox CARGO_TARGET_DIR cache and honor env in check-windows.sh
- `5d24f6f` ci(forgejo): use Forgejo official upload-artifact@v4 action

## [0.2.0] — 2026-11-26

### Summaries

- **[docs]** Codify MegaBox v1 product, Tauri v2 + React/Three.js UI shell, unified Game+LaunchTarget catalog, scraping, input, launch lifecycle, kiosk lock, and Windows packaging architecture in ADR-0003 and docs/architecture.md

- **[app, tooling, ci, docs]** Implement MegaBox v1 across 6 milestones per ADR-0003: SQLite WAL+FTS5 catalog, Smart Collections, Argon2id Kiosk PIN, zero-login PC storefront & multi-disc ROM importers, zero-key/BYO-key scrapers with OS keyring, Tauri v2 Windows shell with HTTP 206 Range streaming, gilrs gamepad daemon, launch/playtime tracker, unified React+Three.js 10-foot UI, tokenized themes, and Forgejo/GitHub CI + NSIS/Portable ZIP packaging

### Features

- `68a3c21` feat(ui): build unified 10-foot React + Three.js UI, tokenized themes, OSK and kiosk PIN modal
- `c7fd96b` feat(win): add Tauri v2 shell, typed IPC, Range media protocol, gamepad daemon and launcher
- `ee230e0` feat(scrapers): add SecretStore, local media indexer, LaunchBox XML/ZIP cache and BYO-key providers
- `f8bca38` feat(importers): add Steam, Epic, GOG, Xbox, standalone and multi-disc ROM scanners
- `4afc74f` feat(core): add SQLite WAL+FTS5 catalog, smart collections, portable config and kiosk PIN

### Maintenance & Docs

- `a66f51b` ci(release): wire UI E2E, NSIS/Portable Windows packaging, 10k perf thresholds and docs
- `c92e14e` docs(architecture): record ADR-0003 and v1 system architecture

## [0.1.0] — 2026-11-26

### Maintenance & Docs

- Initialized repository from Homelab DevKit template.
