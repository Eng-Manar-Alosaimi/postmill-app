import { DESIGNER_DOC_VERSION } from '@postmill-ai/nestjs-libraries/media/designer-doc/designer-doc.migrate';
import type { DesignerDoc } from '@postmill-ai/nestjs-libraries/media/designer-doc/designer-doc.schema';

/**
 * Brand kit → channel banners: one editable Designer design whose outputs are
 * the profile/cover banner of each platform, laid out from the brand's colours,
 * font, logo and name. Pure — the service loads the brand and saves the design.
 */

export interface BannerFormat {
  id: string;
  name: string;
  width: number;
  height: number;
  /** Where text/logo stay visible on every device (platform crops the rest). */
  safe: { x: number; y: number; width: number; height: number };
}

// Sizes checked Dec 2026 against the platforms' published guidance.
export const BANNER_FORMATS: BannerFormat[] = [
  // Desktop/TV show the full 2560x1440; phones only the centre 1235x338.
  { id: 'youtube-banner', name: 'YouTube Banner', width: 2560, height: 1440, safe: { x: 662, y: 551, width: 1235, height: 338 } },
  // Mobile trims ~60px top/bottom; the avatar covers the bottom-left.
  { id: 'x-header', name: 'X Header', width: 1500, height: 500, safe: { x: 300, y: 70, width: 1100, height: 330 } },
  // The profile photo covers the left side.
  { id: 'linkedin-banner', name: 'LinkedIn Banner', width: 1584, height: 396, safe: { x: 420, y: 40, width: 1004, height: 316 } },
  // 2x of the 820x312 desktop display; phones crop the sides.
  { id: 'facebook-cover', name: 'Facebook Cover', width: 1640, height: 624, safe: { x: 260, y: 60, width: 1120, height: 440 } },
];

export interface BannerBrand {
  name: string;
  tagline?: string;
  background: string;
  accent: string;
  text: string;
  fontFamily: string;
  /** Media-library path of the main logo, when the brand has one. */
  logoSrc?: string;
}

const base = (id: string, x: number, y: number, width: number, height: number) => ({
  id,
  x: Math.round(x),
  y: Math.round(y),
  width: Math.round(width),
  height: Math.round(height),
  rotation: 0,
  opacity: 1,
  locked: false,
  hidden: false,
});

/** Black or white, whichever reads better on `hex`. */
export function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#111111' : '#ffffff';
}

function bannerChildren(f: BannerFormat, brand: BannerBrand, prefix: string) {
  const { safe } = f;
  const children: Record<string, unknown>[] = [];

  // Accent band along the bottom edge, outside the safe area.
  children.push({
    ...base(`${prefix}-band`, 0, f.height - Math.round(f.height * 0.06), f.width, Math.round(f.height * 0.06)),
    type: 'shape',
    shape: 'rect',
    fill: brand.accent,
  });

  const logoSize = brand.logoSrc ? Math.round(safe.height * 0.7) : 0;
  const gap = brand.logoSrc ? Math.round(safe.height * 0.12) : 0;
  const textX = safe.x + logoSize + gap;
  const textW = safe.width - logoSize - gap;

  if (brand.logoSrc) {
    children.push({
      ...base(`${prefix}-logo`, safe.x, safe.y + (safe.height - logoSize) / 2, logoSize, logoSize),
      type: 'image',
      src: brand.logoSrc,
      fitMode: 'contain',
    });
  }

  const nameSize = Math.round(Math.min(safe.height * (brand.tagline ? 0.34 : 0.45), textW / Math.max(4, brand.name.length) * 1.6));
  const tagSize = Math.round(nameSize * 0.45);
  const blockH = nameSize * 1.2 + (brand.tagline ? tagSize * 1.3 + nameSize * 0.2 : 0);
  const top = safe.y + (safe.height - blockH) / 2;
  const align = brand.logoSrc ? 'left' : 'center';

  children.push({
    ...base(`${prefix}-name`, textX, top, textW, nameSize * 1.2),
    type: 'text',
    text: brand.name,
    fontFamily: brand.fontFamily,
    fontSize: nameSize,
    fontWeight: 800,
    fill: brand.text,
    align,
    lineHeight: 1.2,
    letterSpacing: 0,
  });
  if (brand.tagline) {
    children.push({
      ...base(`${prefix}-tagline`, textX, top + nameSize * 1.4, textW, tagSize * 1.3),
      type: 'text',
      text: brand.tagline,
      fontFamily: brand.fontFamily,
      fontSize: tagSize,
      fontWeight: 500,
      fill: brand.accent,
      align,
      lineHeight: 1.3,
      letterSpacing: 0,
    });
  }
  return children;
}

export function buildBrandBannersDoc(brand: BannerBrand): DesignerDoc {
  return {
    version: DESIGNER_DOC_VERSION,
    mode: 'image',
    outputs: BANNER_FORMATS.map((f) => ({
      id: `o-${f.id}`,
      formatId: f.id,
      name: f.name,
      width: f.width,
      height: f.height,
      background: brand.background,
      children: bannerChildren(f, brand, f.id),
    })),
  } as unknown as DesignerDoc;
}

type BrandLike = {
  name: string | null;
  palette: string[];
  colorRoles?: { index: number; hex: string; role: string }[];
  fontFamilies: string[];
};

/** Pick banner colours/font from a brand kit, with sensible fallbacks. */
export function bannerBrandFrom(brand: BrandLike, extras: { tagline?: string; logoSrc?: string }): BannerBrand {
  const role = (r: string) => brand.colorRoles?.find((c) => c.role === r)?.hex;
  const palette = brand.palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  const background = role('background') || role('primary') || palette[0] || '#111827';
  const accent = role('accent') || palette.find((c) => c.toLowerCase() !== background.toLowerCase()) || '#f59e0b';
  const text = role('text') || readableOn(background);
  return {
    name: (brand.name || '').trim() || 'My channel',
    tagline: extras.tagline?.trim() || undefined,
    background,
    accent,
    text,
    fontFamily: brand.fontFamilies[0] || 'Cairo',
    logoSrc: extras.logoSrc,
  };
}
