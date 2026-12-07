import { probe, runFfmpeg, WEB_VIDEO_ENCODE } from './ffmpeg';

/**
 * Pure ffmpeg operations behind the opt-in video tools (local files only; the
 * caller resolves storage and writes results back).
 */

/** Per-platform output: frame size plus the platform's length limit. */
export interface PlatformVersionPreset {
  id: string;
  width: number;
  height: number;
  /** Longest video the platform accepts for this format; null = no practical cap. */
  maxDurationSec: number | null;
}

// Limits checked Dec 2026: Shorts 3 min hard cap; Reels allow longer, but past
// 3 min they are not recommended to new audiences; TikTok uploads up to 10 min
// for every account. Square/landscape feed video has no practical cap here.
export const PLATFORM_VERSION_PRESETS: PlatformVersionPreset[] = [
  { id: 'tiktok', width: 1080, height: 1920, maxDurationSec: 600 },
  { id: 'reels', width: 1080, height: 1920, maxDurationSec: 180 },
  { id: 'shorts', width: 1080, height: 1920, maxDurationSec: 180 },
  { id: 'square', width: 1080, height: 1080, maxDurationSec: null },
  { id: 'landscape', width: 1920, height: 1080, maxDurationSec: null },
];

export function findPlatformPreset(id: string): PlatformVersionPreset | undefined {
  return PLATFORM_VERSION_PRESETS.find((p) => p.id === id);
}

export interface ReframeOptions {
  width: number;
  height: number;
  /** Optional window to keep (seconds). */
  startSec?: number;
  endSec?: number;
  /** Hard cap on the output length (seconds). */
  maxDurationSec?: number | null;
}

/** The scale+crop chain that fills the frame and crops the overflow from the centre. */
export function reframeFilter(width: number, height: number): string {
  return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`;
}

/** Output length after the optional window and cap; throws on an empty window. */
export function clipLength(
  durationSec: number,
  startSec = 0,
  endSec?: number,
  maxDurationSec?: number | null,
): number {
  const start = Math.max(0, startSec);
  const end = Math.min(durationSec, endSec ?? durationSec);
  if (end <= start) throw new Error('The chosen part is outside the video');
  const span = end - start;
  return maxDurationSec ? Math.min(span, maxDurationSec) : span;
}

/**
 * Resize (fill + centre crop) to the target frame, optionally trimming a window
 * and capping the length. Used for platform versions and short clips.
 */
export async function reframeVideo(
  inputPath: string,
  outputPath: string,
  options: ReframeOptions,
): Promise<{ durationSec: number }> {
  const { durationSec: sourceSec, hasAudio } = await probe(inputPath);
  const start = Math.max(0, options.startSec ?? 0);
  const length = clipLength(sourceSec, start, options.endSec, options.maxDurationSec);

  await runFfmpeg([
    '-y',
    '-ss', start.toFixed(3),
    '-i', inputPath,
    '-t', length.toFixed(3),
    '-vf', reframeFilter(options.width, options.height),
    '-r', '30',
    ...(hasAudio ? [] : ['-an']),
    ...WEB_VIDEO_ENCODE,
    outputPath,
  ]);
  return { durationSec: length };
}

/** Light noise reduction + loudness normalisation to the -16 LUFS web target. */
export const AUDIO_CLEANUP_FILTER =
  'highpass=f=80,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11';

export async function cleanupAudio(inputPath: string, outputPath: string): Promise<void> {
  const { hasAudio } = await probe(inputPath);
  if (!hasAudio) throw new Error('This video has no sound to clean up');
  await runFfmpeg([
    '-y',
    '-i', inputPath,
    '-af', AUDIO_CLEANUP_FILTER,
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-movflags', '+faststart',
    outputPath,
  ]);
}

/** Evenly spread candidate cover timestamps, skipping the very first/last frames. */
export function coverTimestamps(durationSec: number, count: number): number[] {
  const n = Math.max(1, Math.min(count, 12));
  const step = durationSec / (n + 1);
  return Array.from({ length: n }, (_, i) => Number((step * (i + 1)).toFixed(2)));
}

/** Grab one frame as JPEG. `maxWidth` shrinks it for previews; omit for full size. */
export async function extractFrame(
  inputPath: string,
  outputPath: string,
  timeSec: number,
  maxWidth?: number,
): Promise<void> {
  await runFfmpeg([
    '-y',
    '-ss', Math.max(0, timeSec).toFixed(2),
    '-i', inputPath,
    '-frames:v', '1',
    ...(maxWidth ? ['-vf', `scale='min(${maxWidth},iw)':-2`] : []),
    '-q:v', maxWidth ? '5' : '2',
    outputPath,
  ]);
}
