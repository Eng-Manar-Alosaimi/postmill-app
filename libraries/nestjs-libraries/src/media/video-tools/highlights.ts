/**
 * Long video → short clips: turn word-level speech timings into a timestamped
 * transcript the AI can read, and validate the moments it picks. Pure — the AI
 * call and the cutting live in the service.
 */

export interface TimedWord {
  word: string;
  start: number;
  end: number;
}

export interface TranscriptLine {
  start: number;
  end: number;
  text: string;
}

export interface Highlight {
  startSec: number;
  endSec: number;
  title: string;
  reason: string;
}

export const MIN_CLIP_SEC = 15;
export const MAX_CLIP_SEC = 90;
export const MAX_HIGHLIGHTS = 6;
// Keeps the prompt bounded for long videos (roughly an hour of speech).
const MAX_TRANSCRIPT_CHARS = 60_000;

/** Group words into lines that break on sentence ends, long gaps or ~20 words. */
export function toTranscriptLines(words: TimedWord[]): TranscriptLine[] {
  const lines: TranscriptLine[] = [];
  let current: TimedWord[] = [];
  const flush = () => {
    if (!current.length) return;
    lines.push({
      start: current[0].start,
      end: current[current.length - 1].end,
      text: current.map((w) => w.word).join(' '),
    });
    current = [];
  };
  for (const w of words) {
    const prev = current[current.length - 1];
    if (prev && w.start - prev.end > 1.2) flush();
    current.push(w);
    if (/[.!?؟。]$/.test(w.word) || current.length >= 20) flush();
  }
  flush();
  return lines;
}

const fmt = (sec: number) => sec.toFixed(1);

export function buildHighlightsPrompt(lines: TranscriptLine[], durationSec: number): string {
  let transcript = lines.map((l) => `[${fmt(l.start)}-${fmt(l.end)}] ${l.text}`).join('\n');
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    transcript = transcript.slice(0, MAX_TRANSCRIPT_CHARS);
  }
  return [
    `Video length: ${fmt(durationSec)} seconds.`,
    `Pick up to ${MAX_HIGHLIGHTS} moments that work as standalone short vertical clips (TikTok, Reels, Shorts).`,
    `Each clip must be ${MIN_CLIP_SEC}-${MAX_CLIP_SEC} seconds, start and end on sentence boundaries from the timestamps, and make sense without the rest of the video.`,
    'Prefer a strong hook in the first seconds, a clear point, and emotion or a surprising fact.',
    'Write "title" and "reason" in the same language as the transcript, short.',
    'Answer with JSON only: {"clips":[{"start":number,"end":number,"title":string,"reason":string}]}',
    '',
    'Transcript:',
    transcript,
  ].join('\n');
}

/** Parse + sanitise the AI answer: clamp to the video, enforce length, drop overlaps. */
export function parseHighlights(raw: string, durationSec: number): Highlight[] {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    return [];
  }
  const clips = (parsed as { clips?: unknown }).clips;
  if (!Array.isArray(clips)) return [];

  const out: Highlight[] = [];
  for (const c of clips) {
    const start = Number((c as any)?.start);
    const end = Number((c as any)?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const startSec = Math.max(0, start);
    let endSec = Math.min(durationSec, end);
    if (endSec - startSec > MAX_CLIP_SEC) endSec = startSec + MAX_CLIP_SEC;
    if (endSec - startSec < MIN_CLIP_SEC) continue;
    if (out.some((o) => startSec < o.endSec && endSec > o.startSec)) continue;
    out.push({
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      title: String((c as any)?.title ?? '').slice(0, 120),
      reason: String((c as any)?.reason ?? '').slice(0, 300),
    });
    if (out.length >= MAX_HIGHLIGHTS) break;
  }
  return out.sort((a, b) => a.startSec - b.startSec);
}
