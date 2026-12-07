import { describe, it, expect } from 'vitest';
import { buildHighlightsPrompt, parseHighlights, toTranscriptLines } from './highlights';

describe('toTranscriptLines', () => {
  it('breaks on sentence ends and long gaps', () => {
    const lines = toTranscriptLines([
      { word: 'مرحبا', start: 0, end: 0.4 },
      { word: 'بكم.', start: 0.5, end: 0.9 },
      { word: 'اليوم', start: 1.0, end: 1.3 },
      { word: 'نتكلم', start: 3.0, end: 3.4 },
    ]);
    expect(lines).toEqual([
      { start: 0, end: 0.9, text: 'مرحبا بكم.' },
      { start: 1.0, end: 1.3, text: 'اليوم' },
      { start: 3.0, end: 3.4, text: 'نتكلم' },
    ]);
  });
});

describe('buildHighlightsPrompt', () => {
  it('includes timestamps and the length rules', () => {
    const p = buildHighlightsPrompt([{ start: 1, end: 2.5, text: 'hello' }], 120);
    expect(p).toContain('[1.0-2.5] hello');
    expect(p).toContain('15-90 seconds');
    expect(p).toContain('120.0 seconds');
  });
});

describe('parseHighlights', () => {
  it('reads JSON wrapped in prose, clamps, drops short and overlapping clips', () => {
    const raw = 'Here you go:\n' + JSON.stringify({
      clips: [
        { start: 100, end: 130, title: 'B', reason: 'r' },
        { start: 10, end: 40, title: 'A', reason: 'r' },
        { start: 20, end: 50, title: 'overlaps A', reason: 'r' },
        { start: 60, end: 65, title: 'too short', reason: 'r' },
        { start: 150, end: 400, title: 'too long', reason: 'r' },
      ],
    });
    const out = parseHighlights(raw, 200);
    expect(out.map((c) => c.title)).toEqual(['A', 'B', 'too long']);
    expect(out[2]).toMatchObject({ startSec: 150, endSec: 200 });
  });

  it('caps a long clip at 90 seconds', () => {
    const out = parseHighlights('{"clips":[{"start":0,"end":300,"title":"x","reason":""}]}', 600);
    expect(out[0]).toMatchObject({ startSec: 0, endSec: 90 });
  });

  it('returns nothing for garbage', () => {
    expect(parseHighlights('no json here', 100)).toEqual([]);
    expect(parseHighlights('{"clips": "nope"}', 100)).toEqual([]);
  });
});
