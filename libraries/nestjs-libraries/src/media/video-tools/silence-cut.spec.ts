import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  buildConcatFilter,
  cutSilenceLocalFile,
  keepRanges,
  parseDuration,
  parseSilences,
} from './silence-cut';

describe('parseSilences', () => {
  it('pairs silence_start/silence_end lines', () => {
    const stderr = [
      '[silencedetect @ 0x1] silence_start: 1.5',
      '[silencedetect @ 0x1] silence_end: 3.25 | silence_duration: 1.75',
      '[silencedetect @ 0x1] silence_start: 7',
      '[silencedetect @ 0x1] silence_end: 8 | silence_duration: 1',
    ].join('\n');
    expect(parseSilences(stderr, 10)).toEqual([
      { start: 1.5, end: 3.25 },
      { start: 7, end: 8 },
    ]);
  });

  it('closes a silence that runs to the end of the video', () => {
    expect(parseSilences('silence_start: 9.2', 10)).toEqual([{ start: 9.2, end: 10 }]);
  });

  it('clamps a negative start to zero', () => {
    expect(parseSilences('silence_start: -0.01\nsilence_end: 1', 5)).toEqual([
      { start: 0, end: 1 },
    ]);
  });
});

describe('parseDuration', () => {
  it('reads hh:mm:ss.cc', () => {
    expect(parseDuration('  Duration: 00:01:02.50, start: 0')).toBeCloseTo(62.5);
  });
  it('returns null when absent', () => {
    expect(parseDuration('nothing here')).toBeNull();
  });
});

describe('keepRanges', () => {
  it('keeps the speech between silences, padded', () => {
    expect(keepRanges([{ start: 2, end: 4 }], 10, 0.2)).toEqual([
      { start: 0, end: 2.2 },
      { start: 3.8, end: 10 },
    ]);
  });

  it('merges ranges that overlap after padding', () => {
    expect(keepRanges([{ start: 2, end: 2.3 }], 5, 0.2)).toEqual([{ start: 0, end: 5 }]);
  });

  it('returns nothing for a fully silent video', () => {
    expect(keepRanges([{ start: 0, end: 5 }], 5, 0)).toEqual([]);
  });

  it('keeps the whole video when there is no silence', () => {
    expect(keepRanges([], 5, 0.1)).toEqual([{ start: 0, end: 5 }]);
  });
});

describe('buildConcatFilter', () => {
  it('trims each range and concatenates video and audio', () => {
    const f = buildConcatFilter(
      [
        { start: 0, end: 1 },
        { start: 2, end: 3.5 },
      ],
      true,
    );
    expect(f).toContain('[0:v]trim=start=0.000:end=1.000,setpts=PTS-STARTPTS[v0]');
    expect(f).toContain('[0:a]atrim=start=2.000:end=3.500,asetpts=PTS-STARTPTS[a1]');
    expect(f).toMatch(/\[v0\]\[a0\]\[v1\]\[a1\]concat=n=2:v=1:a=1\[outv\]\[outa\]$/);
  });
});

function ffmpegBinary(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const p = require('ffmpeg-static') as string | undefined;
    if (p && fs.existsSync(p)) return p;
  } catch {}
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    return null;
  }
}

const ffmpeg = ffmpegBinary();

describe.skipIf(!ffmpeg)('cutSilenceLocalFile (real ffmpeg)', () => {
  it('removes a 3s pause from a 7s clip', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'silence-cut-'));
    try {
      const input = path.join(dir, 'in.mp4');
      // 2s tone, 3s silence, 2s tone.
      execFileSync(ffmpeg!, [
        '-y',
        '-f', 'lavfi', '-i', 'color=c=blue:s=160x120:d=7:r=25',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
        '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=3',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
        '-filter_complex', '[1:a][2:a][3:a]concat=n=3:v=0:a=1[a]',
        '-map', '0:v', '-map', '[a]',
        '-c:v', 'libx264', '-c:a', 'aac', '-shortest',
        input,
      ], { stdio: 'ignore' });

      const output = path.join(dir, 'out.mp4');
      const result = await cutSilenceLocalFile(input, output);

      expect(fs.existsSync(output)).toBe(true);
      expect(result.segments).toBe(2);
      expect(result.originalSec).toBeCloseTo(7, 0);
      expect(result.keptSec).toBeGreaterThan(3.5);
      expect(result.keptSec).toBeLessThan(5);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('refuses a video without sound', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'silence-cut-'));
    try {
      const input = path.join(dir, 'mute.mp4');
      execFileSync(ffmpeg!, [
        '-y', '-f', 'lavfi', '-i', 'color=c=red:s=160x120:d=2:r=25', '-c:v', 'libx264', input,
      ], { stdio: 'ignore' });
      await expect(cutSilenceLocalFile(input, path.join(dir, 'o.mp4'))).rejects.toThrow(/no sound/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
