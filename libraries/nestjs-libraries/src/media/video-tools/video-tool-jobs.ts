import { cutSilenceLocalFile } from './silence-cut';
import { cleanupAudio, findPlatformPreset, reframeVideo } from './video-ops';

/**
 * Job models of the opt-in video tools. Each is a queued local-ffmpeg render
 * (same path as the clip merge) that turns one source video into one new file.
 */
export const SILENCE_CUT_MODEL = 'local/ffmpeg-silence-cut';
export const PLATFORM_VERSION_MODEL = 'local/ffmpeg-platform-version';
export const AUDIO_CLEANUP_MODEL = 'local/ffmpeg-audio-cleanup';
export const SHORT_CLIP_MODEL = 'local/ffmpeg-short-clip';

export const VIDEO_TOOL_MODELS = [
  SILENCE_CUT_MODEL,
  PLATFORM_VERSION_MODEL,
  AUDIO_CLEANUP_MODEL,
  SHORT_CLIP_MODEL,
] as const;

export type VideoToolModel = (typeof VIDEO_TOOL_MODELS)[number];

export function isVideoToolModel(model: string | null | undefined): model is VideoToolModel {
  return !!model && (VIDEO_TOOL_MODELS as readonly string[]).includes(model);
}

export interface VideoToolParams {
  /** platform-version / short-clip: PLATFORM_VERSION_PRESETS id. */
  presetId?: string;
  /** short-clip: the window to keep (seconds). */
  startSec?: number;
  endSec?: number;
}

/** Run one video tool over a local source file, writing `outputPath`. */
export async function runVideoTool(
  model: VideoToolModel,
  inputPath: string,
  outputPath: string,
  params: VideoToolParams = {},
): Promise<void> {
  switch (model) {
    case SILENCE_CUT_MODEL:
      await cutSilenceLocalFile(inputPath, outputPath);
      return;
    case AUDIO_CLEANUP_MODEL:
      await cleanupAudio(inputPath, outputPath);
      return;
    case PLATFORM_VERSION_MODEL: {
      const preset = findPlatformPreset(params.presetId || '');
      if (!preset) throw new Error(`Unknown platform format: ${params.presetId}`);
      await reframeVideo(inputPath, outputPath, {
        width: preset.width,
        height: preset.height,
        maxDurationSec: preset.maxDurationSec,
      });
      return;
    }
    case SHORT_CLIP_MODEL: {
      const preset = findPlatformPreset(params.presetId || 'tiktok')!;
      await reframeVideo(inputPath, outputPath, {
        width: preset.width,
        height: preset.height,
        startSec: params.startSec,
        endSec: params.endSec,
      });
      return;
    }
  }
}
