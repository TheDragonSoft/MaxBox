/**
 * Game Details background music: mounts a hidden, looping audio track while
 * details are open for a game with a resolvable Music asset and the setting
 * is on. Navigating away unmounts Game DetailsView, which unmounts this
 * element and stops playback naturally — there is no global audio singleton.
 *
 * The element stays mounted even if the track fails to load (e2e asserts it
 * is ATTACHED, not visible); no error handling is faked here.
 *
 * `key={url}` forces a clean remount when the resolved track changes.
 */
import React from "react";
import { resolveMediaUrl } from "../ipc/client";
import { useMaxBoxStore } from "../store/useMaxBoxStore";

export function BackgroundMusicAudio({
  src,
}: {
  src: string | null | undefined;
}): React.ReactElement | null {
  const enabled = useMaxBoxStore((s) => s.config?.background_music_enabled ?? true);
  // ADR-0003 §7: launching a game suspends UI media — never play under a game.
  const sessionRunning = useMaxBoxStore((s) => s.session_running);
  const [failed, setFailed] = React.useState(false);
  const url = resolveMediaUrl(src ?? null);

if (!enabled || sessionRunning || failed || !url) {
    return null;
  }

  return (
    <audio
      key={url}
      data-testid="background-music"
      src={url}
      onError={() => setFailed(true)}
      loop
      autoPlay
      aria-hidden="true"
      className="hidden"
    />
  );
}
