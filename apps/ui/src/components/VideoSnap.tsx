/**
 * Focus-dwelling video snap: mounts a muted, looping gameplay preview only
 * after the focused card has dwelled for a short debounce, so fast gamepad
 * navigation across shelves never triggers media loads. Missing or broken
 * snaps render null — the poster stays (honest fallback).
 *
 * Note: class names are joined inline rather than via kit's `cx` because kit
 * imports this component; importing kit here would create a module cycle.
 */
import React from "react";
import { resolveMediaUrl } from "../ipc/client";
import { useMaxBoxStore } from "../store/useMaxBoxStore";

/** Focus dwell (ms) required before the snap starts loading & playing. */
const SNAP_DWELL_MS = 900;

export function VideoSnap({
  src,
  active,
  className,
}: {
  src: string | null | undefined;
  active: boolean;
  className?: string;
}): React.ReactElement | null {
  const enabled = useMaxBoxStore((s) => s.config?.video_snaps_enabled ?? true);
  const [dwell, setDwell] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const url = resolveMediaUrl(src ?? null);

  React.useEffect(() => {
    setDwell(false);
    if (!active) return;
    const timer = window.setTimeout(() => setDwell(true), SNAP_DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [active, enabled]);

  if (!enabled || !active || !dwell || failed || !url) {
    return null;
  }

  return (
    <video
      data-testid="video-snap"
      aria-hidden="true"
      src={url}
      muted
      loop
      playsInline
      autoPlay
      preload="auto"
      onError={() => setFailed(true)}
      className={["absolute inset-0 h-full w-full object-cover", className].filter(Boolean).join(" ")}
    />
  );
}
