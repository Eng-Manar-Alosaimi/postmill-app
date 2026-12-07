import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';

const execFileAsync = promisify(execFile);

/**
 * Silence cut: drop the quiet stretches of a talking video. Pure ffmpeg over a
 * LOCAL file — no storage or network access (the caller resolves the source
 * into the job workdir first, like the clip merge).
 */

export interface SilenceCutOptions {
  /** Audio level below which a stretch counts as silence (dB). */
  noiseDb: number;
  /** Shortest pause that gets removed (seconds). */
  minSilenceSec: number;
  /** Breathing room kept on each side of the speech (seconds). */
  paddingSec: number;
}

export const DEFAULT_SILENCE_CUT: SilenceCutOptions = {
  noiseDb: -30,
  minSilenceSec: 0.6,
  paddingSec: 0.15,
};

export interface TimeRange {
  start: number;
  end: number;
}

// Pieces shorter than this after padding are dropped: a 1-frame keep is a glitch, not speech.
const MIN_KEEP_SEC = 0.1;

// A filter graph with thousands of trims gets slow and unwieldy; a video that
// fragments this much is noise, not pauses, so fail clearly instead.
export const MAX_KEEP_SEGMENTS = 400;

function getFfmpegPath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const staticPath = require('ffmpeg-static') as string | undefined;
    if (staticPath && fs.existsSync(staticPath)) return staticPath;
  } catch {}
  return 'ffmpeg';
}

/** Parse ffmpeg `silencedetect` stderr into silence ranges (seconds). */
export function parseSilences(stderr: string, durationSec: number): TimeRange[] {
  const out: TimeRange[] = [];
  let openStart: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (s) {
      openStart = Math.max(0, parseFloat(s[1]));
      continue;
    }
    const e = line.match(/silence_end:\s*([\d.]+)/);
    if (e && openStart !== null) {
      out.push({ start: openStart, end: parseFloat(e[1]) });
      openStart = null;
    }
  }
  // A video that ends while silent never prints a silence_end.
  if (openStart !== null && durationSec > openStart) {
    out.push({ start: openStart, end: durationSec });
  }
  return out;
}

/** Parse the container duration (seconds) from ffmpeg stderr; null when absent. */
export function parseDuration(stderr: string): number | null {
  const m = stderr.match(/Duration:\s(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseFloat(m[3]);
}

/** The complement of the silences, padded and clamped to [0, duration]. */
export function keepRanges(
  silences: TimeRange[],
  durationSec: number,
  paddingSec: number,
): TimeRange[] {
  const raw: TimeRange[] = [];
  let cursor = 0;
  for (const s of [...silences].sort((a, b) => a.start - b.start)) {
    if (s.start > cursor) raw.push({ start: cursor, end: s.start });
    cursor = Math.max(cursor, s.end);
  }
  if (cursor < durationSec) raw.push({ start: cursor, end: durationSec });

  const padded = raw.map((r) => ({
    start: Math.max(0, r.start - paddingSec),
    end: Math.min(durationSec, r.end + paddingSec),
  }));

  // Padding can make neighbours overlap: merge them.
  const merged: TimeRange[] = [];
  for (const r of padded) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else merged.push({ ...r });
  }
  return merged.filter((r) => r.end - r.start >= MIN_KEEP_SEC);
}

/** The ffmpeg filter graph that trims each kept range and concatenates them. */
export function buildConcatFilter(ranges: TimeRange[], hasAudio: boolean): string {
  const parts: string[] = [];
  const labels: string[] = [];
  ranges.forEach((r, i) => {
    const start = r.start.toFixed(3);
    const end = r.end.toFixed(3);
    parts.push(`[0:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[v${i}]`);
    labels.push(`[v${i}]`);
    if (hasAudio) {
      parts.push(`[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS[a${i}]`);
      labels.push(`[a${i}]`);
    }
  });
  const outs = hasAudio ? '[outv][outa]' : '[outv]';
  parts.push(`${labels.join('')}concat=n=${ranges.length}:v=1:a=${hasAudio ? 1 : 0}${outs}`);
  return parts.join(';');
}

async function runFfmpeg(args: string[]): Promise<string> {
  try {
    const { stderr } = await execFileAsync(getFfmpegPath(), args, {
      maxBuffer: 64 * 1024 * 1024,
    });
    return stderr;
  } catch (err) {
    const stderr = (err as { stderr?: string }).stderr || '';
    throw new Error(`ffmpeg failed: ${stderr.slice(-800) || (err as Error).message}`);
  }
}

// `ffmpeg -i` with no output exits non-zero by design; only its stderr matters.
async function probe(inputPath: string): Promise<string> {
  try {
    const { stderr } = await execFileAsync(getFfmpegPath(), ['-hide_banner', '-i', inputPath]);
    return stderr;
  } catch (err) {
    return (err as { stderr?: string }).stderr || '';
  }
}

export interface SilenceCutResult {
  originalSec: number;
  keptSec: number;
  segments: number;
}

/**
 * Detect silences in `inputPath` and write the tightened video to `outputPath`.
 * Throws when the video has no audio track or nothing would be left.
 */
export async function cutSilenceLocalFile(
  inputPath: string,
  outputPath: string,
  options: SilenceCutOptions = DEFAULT_SILENCE_CUT,
): Promise<SilenceCutResult> {
  const info = await probe(inputPath);
  if (!/Stream #\d+:\d+.*Video:/.test(info)) {
    throw new Error('Could not read this file as a video');
  }
  if (!/Stream #\d+:\d+.*Audio:/.test(info)) {
    throw new Error('This video has no sound, so there are no pauses to remove');
  }
  const duration = parseDuration(info);
  if (!duration) {
    throw new Error('Could not read the video length');
  }

  const detect = await runFfmpeg([
    '-hide_banner',
    '-i',
    inputPath,
    '-map',
    '0:a:0',
    '-af',
    `silencedetect=noise=${options.noiseDb}dB:d=${options.minSilenceSec}`,
    '-f',
    'null',
    '-',
  ]);

  const ranges = keepRanges(parseSilences(detect, duration), duration, options.paddingSec);
  if (ranges.length === 0) {
    throw new Error('The whole video is silent');
  }
  if (ranges.length > MAX_KEEP_SEGMENTS) {
    throw new Error('The audio is too noisy to find clear pauses');
  }

  await runFfmpeg([
    '-y',
    '-i',
    inputPath,
    '-filter_complex',
    buildConcatFilter(ranges, true),
    '-map',
    '[outv]',
    '-map',
    '[outa]',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    outputPath,
  ]);

  const keptSec = ranges.reduce((sum, r) => sum + (r.end - r.start), 0);
  return { originalSec: duration, keptSec, segments: ranges.length };
}
