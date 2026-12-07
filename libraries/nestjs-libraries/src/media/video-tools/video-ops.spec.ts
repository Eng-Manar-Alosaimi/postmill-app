import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { probe } from './ffmpeg';
import {
  cleanupAudio,
  clipLength,
  coverTimestamps,
  extractFrame,
  findPlatformPreset,
  reframeFilter,
  reframeVideo,
} from './video-ops';

describe('platform presets', () => {
  it('vertical formats carry the platform length limits', () => {
    expect(findPlatformPreset('shorts')).toMatchObject({ width: 1080, height: 1920, maxDurationSec: 180 });
    expect(findPlatformPreset('tiktok')?.maxDurationSec).toBe(600);
    expect(findPlatformPreset('landscape')?.maxDurationSec).toBeNull();
    expect(findPlatformPreset('nope')).toBeUndefined();
  });
});

describe('reframeFilter', () => {
  it('fills then centre-crops', () => {
    expect(reframeFilter(1080, 1920)).toBe(
      'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1',
    );
  });
});

describe('clipLength', () => {
  it('applies window and cap', () => {
    expect(clipLength(300)).toBe(300);
    expect(clipLength(300, 0, undefined, 180)).toBe(180);
    expect(clipLength(300, 100, 130)).toBe(30);
    expect(clipLength(50, 40, 80)).toBe(10);
  });
  it('rejects an empty window', () => {
    expect(() => clipLength(50, 60, 70)).toThrow(/outside/);
  });
});

describe('coverTimestamps', () => {
  it('spreads evenly inside the video', () => {
    expect(coverTimestamps(9, 2)).toEqual([3, 6]);
    expect(coverTimestamps(10, 50)).toHaveLength(12);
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

describe.skipIf(!ffmpeg)('video ops (real ffmpeg)', () => {
  let dir: string;
  let input: string;

  const make = () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-ops-'));
    input = path.join(dir, 'in.mp4');
    execFileSync(ffmpeg!, [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc=s=640x360:d=6:r=25',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
      '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
      input,
    ], { stdio: 'ignore' });
  };
  const cleanup = () => fs.rmSync(dir, { recursive: true, force: true });

  it('reframes landscape to vertical and trims a window', async () => {
    make();
    try {
      const out = path.join(dir, 'v.mp4');
      const r = await reframeVideo(input, out, { width: 1080, height: 1920, startSec: 1, endSec: 4 });
      expect(r.durationSec).toBeCloseTo(3);
      const info = execFileSyncStderr(ffmpeg!, out);
      expect(info).toMatch(/1080x1920/);
      expect((await probe(out)).durationSec).toBeCloseTo(3, 0);
    } finally {
      cleanup();
    }
  }, 60_000);

  it('cleans up audio and keeps the length', async () => {
    make();
    try {
      const out = path.join(dir, 'a.mp4');
      await cleanupAudio(input, out);
      const p = await probe(out);
      expect(p.hasAudio).toBe(true);
      expect(p.durationSec).toBeCloseTo(6, 0);
    } finally {
      cleanup();
    }
  }, 60_000);

  it('extracts a small preview frame', async () => {
    make();
    try {
      const out = path.join(dir, 'f.jpg');
      await extractFrame(input, out, 2, 320);
      expect(fs.statSync(out).size).toBeGreaterThan(500);
      expect(execFileSyncStderr(ffmpeg!, out)).toMatch(/320x180/);
    } finally {
      cleanup();
    }
  }, 30_000);
});

function execFileSyncStderr(bin: string, file: string): string {
  try {
    execFileSync(bin, ['-hide_banner', '-i', file], { stdio: 'pipe' });
    return '';
  } catch (err) {
    return String((err as { stderr?: Buffer }).stderr ?? '');
  }
}
