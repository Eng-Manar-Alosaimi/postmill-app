import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';

const execFileAsync = promisify(execFile);

/** Shared ffmpeg plumbing for the opt-in video tools (pure, local files only). */

export function getFfmpegPath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const staticPath = require('ffmpeg-static') as string | undefined;
    if (staticPath && fs.existsSync(staticPath)) return staticPath;
  } catch {}
  return 'ffmpeg';
}

/** Run ffmpeg; resolves with stderr (where ffmpeg logs), rejects with its tail. */
export async function runFfmpeg(args: string[]): Promise<string> {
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

/** Parse the container duration (seconds) from ffmpeg stderr; null when absent. */
export function parseDuration(stderr: string): number | null {
  const m = stderr.match(/Duration:\s(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseFloat(m[3]);
}

export interface ProbeResult {
  durationSec: number;
  hasAudio: boolean;
}

/** Read duration + audio presence. Throws when the file is not a readable video. */
export async function probe(inputPath: string): Promise<ProbeResult> {
  let info = '';
  try {
    // `ffmpeg -i` with no output exits non-zero by design; only its stderr matters.
    const { stderr } = await execFileAsync(getFfmpegPath(), ['-hide_banner', '-i', inputPath]);
    info = stderr;
  } catch (err) {
    info = (err as { stderr?: string }).stderr || '';
  }
  if (!/Stream #\d+:\d+.*Video:/.test(info)) {
    throw new Error('Could not read this file as a video');
  }
  const durationSec = parseDuration(info);
  if (!durationSec) {
    throw new Error('Could not read the video length');
  }
  return { durationSec, hasAudio: /Stream #\d+:\d+.*Audio:/.test(info) };
}

/** Common H.264/AAC web-friendly encode flags. */
export const WEB_VIDEO_ENCODE = [
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-movflags', '+faststart',
];
