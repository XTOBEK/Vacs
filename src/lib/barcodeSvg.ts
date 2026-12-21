/**
 * Pure TypeScript Code-39 barcode encoder returning SVG rect runs.
 * Encodes uppercase alphanumeric IDs + hyphens (e.g. "VACS-EMP-2026-000001")
 * reliably for standard optical/camera barcode scanners with zero external deps.
 */

const CODE39_PATTERNS: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  G: "nnnnnwwnw",
  H: "wnnnnwwnn",
  I: "nnwnnwwnn",
  J: "nnnnwwwnn",
  K: "wnnnnnnww",
  L: "nnwnnnnww",
  M: "wnwnnnnwn",
  N: "nnnnwnnww",
  O: "wnnnwnnwn",
  P: "nnwnwnnwn",
  Q: "nnnnnnwww",
  R: "wnnnnnwwn",
  S: "nnwnnnwwn",
  T: "nnnnwnwwn",
  U: "wwnnnnnnw",
  V: "nwwnnnnnw",
  W: "wwwnnnnnn",
  X: "nwnnwnnnw",
  Y: "wwnnwnnnn",
  Z: "nwwnwnnnn",
  "-": "nwnnnnwnw",
  ".": "wwnnnnwnn",
  " ": "nwwnnnwnn",
  $: "nwnwnwnnn",
  "/": "nwnwnnnwn",
  "+": "nwnnnwnwn",
  "%": "nnnwnwnwn",
  "*": "nwnnwnwnn",
};

export interface BarcodeBar {
  x: number;
  width: number;
}

export function encodeCode39Bars(rawValue: string): {
  bars: BarcodeBar[];
  totalWidth: number;
  sanitizedValue: string;
} {
  const sanitized = String(rawValue || "")
    .toUpperCase()
    .replace(/[^0-9A-Z\-. $/+%]/g, "");
  const full = `*${sanitized || "VACS"}*`;
  const narrow = 1;
  const wide = 2.6;
  const interCharGap = narrow;

  let cursor = 0;
  const bars: BarcodeBar[] = [];

  for (let i = 0; i < full.length; i++) {
    const ch = full[i];
    const pattern = CODE39_PATTERNS[ch] || CODE39_PATTERNS["-"];
    for (let j = 0; j < pattern.length; j++) {
      const w = pattern[j] === "w" ? wide : narrow;
      const isBar = j % 2 === 0;
      if (isBar) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
    if (i < full.length - 1) {
      cursor += interCharGap;
    }
  }

  return {
    bars,
    totalWidth: cursor,
    sanitizedValue: sanitized || "VACS",
  };
}
