import { useEffect, useRef, useState } from "react";
import { resolveMediaUrl } from "../ipc/client";

/**
 * Debounced hardware-accelerated MP4/WebM Video Snap player.
 * Immediately pauses and unloads when `suspended` (game running) or scrolling quickly.
 */
export function VideoSnapPlayer({
  videoPath,
  heroPath,
  enabled,
  suspended,
  className = "w-full h-full object-cover",
}: {
  videoPath?: string | null;
  heroPath?: string | null;
  enabled: boolean;
  suspended: boolean;
  className?: string;
}) {
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!enabled || suspended || !videoPath) {
      setActiveSrc(null);
      return;
    }
    const resolved = resolveMediaUrl(videoPath);
    const timer = window.setTimeout(() => setActiveSrc(resolved), 350);
    return () => window.clearTimeout(timer);
  }, [videoPath, enabled, suspended]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (suspended) {
      v.pause();
    }
  }, [suspended]);

  const heroUrl = resolveMediaUrl(heroPath);

  if (activeSrc && !suspended) {
    return (
      <video
        ref={videoRef}
        data-testid="video-snap-player"
        src={activeSrc}
        autoPlay
        muted
        loop
        playsInline
        className={className}
      />
    );
  }

  if (heroUrl) {
    return <img src={heroUrl} alt="" className={className} />;
  }

  return (
    <div
      className={`${className} bg-gradient-to-br from-[var(--mb-surface-elevated)] via-[var(--mb-bg)] to-black`}
    />
  );
}
