import { describe, it, expect } from 'vitest';
import { DesignerDocService } from '@postmill-ai/nestjs-libraries/media/designer-doc/designer-doc.service';
import { BANNER_FORMATS, bannerBrandFrom, buildBrandBannersDoc, readableOn } from './brand-banners';

describe('bannerBrandFrom', () => {
  it('uses colour roles first', () => {
    const b = bannerBrandFrom(
      {
        name: 'قناتي',
        palette: ['#000000', '#ff0000'],
        colorRoles: [
          { index: 1, hex: '#ff0000', role: 'background' },
          { index: 0, hex: '#000000', role: 'accent' },
        ],
        fontFamilies: ['Tajawal'],
      },
      { tagline: ' كل يوم جديد ' },
    );
    expect(b).toMatchObject({ background: '#ff0000', accent: '#000000', fontFamily: 'Tajawal', tagline: 'كل يوم جديد' });
  });

  it('falls back to the palette and readable text', () => {
    const b = bannerBrandFrom({ name: null, palette: ['#ffffff', '#123456'], fontFamilies: [] }, {});
    expect(b).toMatchObject({ name: 'My channel', background: '#ffffff', accent: '#123456', text: '#111111', fontFamily: 'Cairo' });
  });
});

describe('readableOn', () => {
  it('picks dark text on light colours', () => {
    expect(readableOn('#fafafa')).toBe('#111111');
    expect(readableOn('#101010')).toBe('#ffffff');
  });
});

describe('buildBrandBannersDoc', () => {
  const brand = bannerBrandFrom(
    { name: 'Manar', palette: ['#0f172a', '#38bdf8'], fontFamilies: ['Cairo'] },
    { tagline: 'Tech every week', logoSrc: 'https://cdn.example.com/logo.png' },
  );

  it('has one output per banner format, content inside the safe area', () => {
    const doc = buildBrandBannersDoc(brand) as any;
    expect(doc.outputs.map((o: any) => o.formatId)).toEqual(BANNER_FORMATS.map((f) => f.id));
    for (const [i, o] of doc.outputs.entries()) {
      const safe = BANNER_FORMATS[i].safe;
      for (const el of o.children.filter((c: any) => c.type !== 'shape')) {
        expect(el.x).toBeGreaterThanOrEqual(safe.x - 1);
        expect(el.x + el.width).toBeLessThanOrEqual(safe.x + safe.width + 1);
        expect(el.y).toBeGreaterThanOrEqual(safe.y - 1);
        expect(el.y + el.height).toBeLessThanOrEqual(safe.y + safe.height + 1);
      }
    }
  });

  it('passes the Designer document validation', () => {
    const svc = new DesignerDocService();
    expect(() => svc.validate(buildBrandBannersDoc(brand))).not.toThrow();
    expect(() => svc.validate(buildBrandBannersDoc({ ...brand, logoSrc: undefined, tagline: undefined }))).not.toThrow();
  });
});
