/**
 * High-contrast inline SVG cover/header/hero/logo artwork for offline dev preview & Playwright E2E
 * (zero external network dependency; real Windows builds use Steam librarycache + Steam CDN + local files).
 */

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface MockArtSpec {
  title: string;
  tagline: string;
  c1: string;
  c2: string;
  accent: string;
}

export function makeMockPoster(spec: MockArtSpec): string {
  return svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${spec.c1}"/>
        <stop offset="100%" stop-color="${spec.c2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="32%" r="55%">
        <stop offset="0%" stop-color="${spec.accent}" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="${spec.c2}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="fade" x1="0" y1="0.45" x2="0" y2="1">
        <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
        <stop offset="100%" stop-color="#070a0f" stop-opacity="0.92"/>
      </linearGradient>
    </defs>
    <rect width="600" height="900" fill="url(#bg)"/>
    <rect width="600" height="900" fill="url(#glow)"/>
    <circle cx="300" cy="310" r="175" fill="none" stroke="${spec.accent}" stroke-opacity="0.28" stroke-width="3"/>
    <circle cx="300" cy="310" r="118" fill="${spec.accent}" fill-opacity="0.12" stroke="${spec.accent}" stroke-opacity="0.4" stroke-width="2"/>
    <polygon points="300,190 405,365 195,365" fill="none" stroke="${spec.accent}" stroke-opacity="0.35" stroke-width="4"/>
    <rect width="600" height="900" fill="url(#fade)"/>
    <text x="44" y="750" font-family="Segoe UI, Inter, sans-serif" font-weight="800" font-size="44" fill="#ffffff" letter-spacing="-0.5">${escapeXml(spec.title)}</text>
    <text x="44" y="796" font-family="Segoe UI, Inter, sans-serif" font-weight="600" font-size="20" fill="${spec.accent}" letter-spacing="3">${escapeXml(spec.tagline.toUpperCase())}</text>
  </svg>`);
}

export function makeMockHeader(spec: MockArtSpec): string {
  return svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="920" height="430" viewBox="0 0 920 430">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${spec.c1}"/>
        <stop offset="100%" stop-color="${spec.c2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="72%" cy="38%" r="55%">
        <stop offset="0%" stop-color="${spec.accent}" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="${spec.c2}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="left" x1="0" y1="0" x2="0.7" y2="0">
        <stop offset="0%" stop-color="#070a0f" stop-opacity="0.88"/>
        <stop offset="100%" stop-color="#070a0f" stop-opacity="0.08"/>
      </linearGradient>
    </defs>
    <rect width="920" height="430" fill="url(#bg)"/>
    <rect width="920" height="430" fill="url(#glow)"/>
    <circle cx="670" cy="205" r="145" fill="none" stroke="${spec.accent}" stroke-opacity="0.3" stroke-width="3"/>
    <circle cx="670" cy="205" r="88" fill="${spec.accent}" fill-opacity="0.14"/>
    <rect width="920" height="430" fill="url(#left)"/>
    <text x="48" y="295" font-family="Segoe UI, Inter, sans-serif" font-weight="900" font-size="52" fill="#ffffff" letter-spacing="-1">${escapeXml(spec.title)}</text>
    <text x="50" y="340" font-family="Segoe UI, Inter, sans-serif" font-weight="700" font-size="20" fill="${spec.accent}" letter-spacing="4">${escapeXml(spec.tagline.toUpperCase())}</text>
  </svg>`);
}

export function makeMockHero(spec: MockArtSpec): string {
  return svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="620" viewBox="0 0 1920 620">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="0.8">
        <stop offset="0%" stop-color="${spec.c1}"/>
        <stop offset="60%" stop-color="${spec.c2}"/>
        <stop offset="100%" stop-color="#0e141b"/>
      </linearGradient>
      <radialGradient id="glow" cx="76%" cy="35%" r="50%">
        <stop offset="0%" stop-color="${spec.accent}" stop-opacity="0.46"/>
        <stop offset="100%" stop-color="${spec.c2}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1920" height="620" fill="url(#bg)"/>
    <rect width="1920" height="620" fill="url(#glow)"/>
    <path d="M0 540 L380 390 L760 470 L1220 280 L1620 420 L1920 310 L1920 620 L0 620 Z" fill="#090d12" fill-opacity="0.42"/>
    <circle cx="1440" cy="230" r="190" fill="none" stroke="${spec.accent}" stroke-opacity="0.22" stroke-width="3"/>
    <circle cx="1440" cy="230" r="120" fill="${spec.accent}" fill-opacity="0.1"/>
  </svg>`);
}

export function makeMockLogo(spec: MockArtSpec): string {
  return svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="160" viewBox="0 0 720 160">
    <text x="8" y="96" font-family="Segoe UI, Inter, sans-serif" font-weight="900" font-size="64" fill="#ffffff" letter-spacing="-1.2">${escapeXml(spec.title)}</text>
    <text x="12" y="136" font-family="Segoe UI, Inter, sans-serif" font-weight="700" font-size="18" fill="${spec.accent}" letter-spacing="5">${escapeXml(spec.tagline.toUpperCase())}</text>
  </svg>`);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
