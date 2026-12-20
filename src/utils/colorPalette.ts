export interface GeneratedColorPalette {
  base: string;
  steps: [string, string, string, string, string];
  border: string;
  softSurface: string;
  darkAccent: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return [154, 140, 56]; // fallback SUDENE olive #9A8C38
  }
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  weightB: number
): [number, number, number] {
  const w = clamp(weightB, 0, 1);
  return [
    a[0] * (1 - w) + b[0] * w,
    a[1] * (1 - w) + b[1] * w,
    a[2] * (1 - w) + b[2] * w,
  ];
}

/**
 * Generates a harmonious 5-step choropleth color ramp, subtle border color,
 * soft drawer tint, and dark accent from any single crop brand color.
 */
export function generateCropPalette(baseHex: string): GeneratedColorPalette {
  const baseRgb = hexToRgb(baseHex);
  const white: [number, number, number] = [255, 255, 255];
  const dark: [number, number, number] = [24, 24, 27];

  const s1 = rgbToHex(...mixRgb(baseRgb, white, 0.82));
  const s2 = rgbToHex(...mixRgb(baseRgb, white, 0.6));
  const s3 = rgbToHex(...mixRgb(baseRgb, white, 0.34));
  const s4 = rgbToHex(...mixRgb(baseRgb, dark, 0.04));
  const s5 = rgbToHex(...mixRgb(baseRgb, dark, 0.32));

  const border = rgbToHex(...mixRgb(baseRgb, dark, 0.16));
  const softSurface = rgbToHex(...mixRgb(baseRgb, white, 0.91));
  const darkAccent = rgbToHex(...mixRgb(baseRgb, dark, 0.24));

  return {
    base: rgbToHex(...baseRgb),
    steps: [s1, s2, s3, s4, s5],
    border,
    softSurface,
    darkAccent,
  };
}
