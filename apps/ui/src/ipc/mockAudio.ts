/** Procedurally generated WAV (8kHz 8-bit mono, ~0.5s two-tone loop) used ONLY
 * by the browser mock backend for background-music E2E assertions — no
 * third-party audio. */
function buildMockWavDataUrl(): string {
  const sampleRate = 8000;
  const seconds = 0.5;
  const samples = Math.floor(sampleRate * seconds);
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const writeStr = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, "data");
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    const hz = t < seconds / 2 ? 220 : 330;
    view.setUint8(44 + i, 128 + Math.round(48 * Math.sin(2 * Math.PI * hz * t)));
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return "data:audio/wav;base64," + btoa(binary);
}

export const MOCK_MUSIC_DATA_URL = buildMockWavDataUrl();
