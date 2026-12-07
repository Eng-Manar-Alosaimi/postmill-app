import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { MediaJobLifecycleService } from '@postmill-ai/nestjs-libraries/database/prisma/media-providers/media-job-lifecycle.service';
import { StorageService } from '@postmill-ai/nestjs-libraries/database/prisma/storage/storage.service';
import { FileService } from '@postmill-ai/nestjs-libraries/database/prisma/file/file.service';
import { OrganizationService } from '@postmill-ai/nestjs-libraries/database/prisma/organizations/organization.service';
import { AnalyticsRepository } from '@postmill-ai/nestjs-libraries/database/prisma/analytics/analytics.repository';
import { VideoRenderService } from '@postmill-ai/nestjs-libraries/media/design-render/video-render.service';
import { renderWorkDir } from '@postmill-ai/nestjs-libraries/media/design-render/render-job-spec';
import { resolveClipsToFiles } from '@postmill-ai/nestjs-libraries/media/replicate-studio/video-merge';
import { AiMediaService } from '@postmill-ai/nestjs-libraries/ai/governance/media.service';
import { AIModelProvider } from '@postmill-ai/nestjs-libraries/ai/ai-model.provider';
import { BudgetExceeded } from '@postmill-ai/nestjs-libraries/ai/governance/errors';
import { BrandsService } from '@postmill-ai/nestjs-libraries/brands/brands.service';
import { DesignService } from '@postmill-ai/nestjs-libraries/database/prisma/design/design.service';
import { bannerBrandFrom, buildBrandBannersDoc } from './brand-banners';
import { probe } from './ffmpeg';
import { coverTimestamps, extractFrame, findPlatformPreset } from './video-ops';
import {
  AUDIO_CLEANUP_MODEL,
  PLATFORM_VERSION_MODEL,
  SHORT_CLIP_MODEL,
  SILENCE_CUT_MODEL,
  VideoToolModel,
  VideoToolParams,
} from './video-tool-jobs';
import {
  buildHighlightsPrompt,
  Highlight,
  MAX_CLIP_SEC,
  MAX_HIGHLIGHTS,
  MIN_CLIP_SEC,
  parseHighlights,
  toTranscriptLines,
} from './highlights';

export const COVER_CANDIDATES = 8;
const COVER_PREVIEW_WIDTH = 480;
// Speech-to-text and the AI pick run inside the request; keep inputs bounded.
const MAX_HIGHLIGHT_SOURCE_SEC = 60 * 60;

export type PostPerformanceRow = {
  postId: string;
  publishDate: Date;
  releaseURL: string | null;
  channel: { id: string; name: string; picture: string | null; provider: string };
  metrics: Record<string, number>;
};

/**
 * The opt-in Video tools section. Every entry point checks the workspace's
 * `videoToolsEnabled` switch; the heavy renders run as queued local-ffmpeg jobs
 * (one output file per job), the quick reads (covers, highlights, performance)
 * answer in the request.
 */
@Injectable()
export class VideoToolsService {
  constructor(
    private _organizationService: OrganizationService,
    private _lifecycle: MediaJobLifecycleService,
    private _storage: StorageService,
    private _fileService: FileService,
    private _videoRender: VideoRenderService,
    private _aiMedia: AiMediaService,
    private _aiModel: AIModelProvider,
    private _analytics: AnalyticsRepository,
    private _brands: BrandsService,
    private _designs: DesignService,
  ) {}

  async assertEnabled(orgId: string) {
    if (!(await this._organizationService.isVideoToolsEnabled(orgId))) {
      throw new ForbiddenException('Video tools are turned off for this workspace');
    }
  }

  // ── Queued renders ──

  silenceCut(orgId: string, userId: string, fileId: string, folderId?: string | null) {
    return this._enqueue(orgId, userId, SILENCE_CUT_MODEL, fileId, {}, folderId);
  }

  audioCleanup(orgId: string, userId: string, fileId: string, folderId?: string | null) {
    return this._enqueue(orgId, userId, AUDIO_CLEANUP_MODEL, fileId, {}, folderId);
  }

  async platformVersions(
    orgId: string,
    userId: string,
    fileId: string,
    presetIds: string[],
    folderId?: string | null,
  ) {
    const unique = [...new Set(presetIds)];
    for (const id of unique) {
      if (!findPlatformPreset(id)) throw new BadRequestException(`Unknown platform format: ${id}`);
    }
    if (!unique.length) throw new BadRequestException('Choose at least one platform');
    const jobs: { presetId: string; jobId: string }[] = [];
    for (const presetId of unique) {
      const { jobId } = await this._enqueue(
        orgId, userId, PLATFORM_VERSION_MODEL, fileId, { presetId }, folderId,
      );
      jobs.push({ presetId, jobId });
    }
    return { jobs };
  }

  async shortClips(
    orgId: string,
    userId: string,
    fileId: string,
    clips: { startSec: number; endSec: number }[],
    folderId?: string | null,
  ) {
    if (!clips.length) throw new BadRequestException('Choose at least one clip');
    if (clips.length > MAX_HIGHLIGHTS) {
      throw new BadRequestException(`At most ${MAX_HIGHLIGHTS} clips at a time`);
    }
    for (const c of clips) {
      const span = c.endSec - c.startSec;
      if (!(c.startSec >= 0) || !(span >= 1) || span > MAX_CLIP_SEC) {
        throw new BadRequestException(`Each clip must be 1-${MAX_CLIP_SEC} seconds`);
      }
    }
    const jobs: { startSec: number; endSec: number; jobId: string }[] = [];
    for (const c of clips) {
      const { jobId } = await this._enqueue(
        orgId, userId, SHORT_CLIP_MODEL, fileId,
        { presetId: 'tiktok', startSec: c.startSec, endSec: c.endSec }, folderId,
      );
      jobs.push({ ...c, jobId });
    }
    return { jobs };
  }

  // ── In-request tools ──

  /** Candidate cover frames as small JPEG previews (data URLs). */
  async coverCandidates(orgId: string, fileId: string) {
    return this._withSource(orgId, fileId, async (source, dir) => {
      const { durationSec } = await probe(source);
      const frames: { timeSec: number; dataUrl: string }[] = [];
      for (const [i, t] of coverTimestamps(durationSec, COVER_CANDIDATES).entries()) {
        const out = path.join(dir, `cover_${i}.jpg`);
        await extractFrame(source, out, t, COVER_PREVIEW_WIDTH);
        frames.push({
          timeSec: t,
          dataUrl: `data:image/jpeg;base64,${fs.readFileSync(out).toString('base64')}`,
        });
      }
      return { durationSec, frames };
    });
  }

  /** Save the full-size frame at `timeSec` to the media library. */
  async saveCover(orgId: string, fileId: string, timeSec: number, folderId?: string | null) {
    return this._withSource(orgId, fileId, async (source, dir) => {
      const { durationSec } = await probe(source);
      if (!(timeSec >= 0) || timeSec > durationSec) {
        throw new BadRequestException('That moment is outside the video');
      }
      const out = path.join(dir, 'cover.jpg');
      await extractFrame(source, out, timeSec);
      const stored = await this._lifecycle.storeToolArtifact({
        organizationId: orgId,
        buffer: fs.readFileSync(out),
        mime: 'image/jpeg',
        baseName: `cover-${Date.now()}`,
        operation: 'image',
        folderId,
      });
      return { id: stored.mediaId, path: stored.path };
    });
  }

  /**
   * Long video → short clips, step 1: transcribe and let the AI pick the best
   * standalone moments. The person then chooses which to cut (`shortClips`).
   */
  async findHighlights(orgId: string, userId: string, fileId: string): Promise<{ clips: Highlight[] }> {
    const config = await this._aiModel.resolveConfigForScope('utility', orgId).catch(() => null);
    if (!config) {
      throw new ServiceUnavailableException('ai_not_configured');
    }
    return this._withSource(orgId, fileId, async (source) => {
      const { durationSec, hasAudio } = await probe(source);
      if (!hasAudio) throw new BadRequestException('This video has no speech to work with');
      if (durationSec < MIN_CLIP_SEC * 2) {
        throw new BadRequestException('This video is already short');
      }
      if (durationSec > MAX_HIGHLIGHT_SOURCE_SEC) {
        throw new BadRequestException('Videos up to one hour are supported');
      }
      try {
        const { words } = await this._aiMedia.speechToTextWords(fs.readFileSync(source), {
          orgId,
          userId,
        });
        const lines = toTranscriptLines(words);
        if (!lines.length) throw new BadRequestException('No speech was found in this video');
        const answer = await this._aiModel.generateText(
          'utility',
          buildHighlightsPrompt(lines, durationSec),
          {
            orgId,
            userId,
            system: 'You are a short-form video editor. Reply with JSON only.',
          },
        );
        return { clips: parseHighlights(answer, durationSec) };
      } catch (err) {
        if (err instanceof BudgetExceeded) throw new ServiceUnavailableException('budget_exceeded');
        throw err;
      }
    });
  }

  /** How the same video did on every channel it was published to. */
  async performance(orgId: string, fileId: string): Promise<{ posts: PostPerformanceRow[] }> {
    if (!fileId) throw new BadRequestException('fileId is required');
    const file = await this._fileService.getFileById(orgId, fileId).catch(() => null);
    if (!file || file.organizationId !== orgId) throw new BadRequestException('File not found');
    const posts = await this._analytics.getPublishedPostsUsingMedia(orgId, file.id, file.path);
    const metrics = await this._analytics.getLatestPostMetrics(orgId, posts.map((p) => p.id));
    const byPost = new Map<string, Record<string, number>>();
    for (const m of metrics) {
      const row = byPost.get(m.postId) ?? {};
      row[m.metric] = Number(m.value);
      byPost.set(m.postId, row);
    }
    return {
      posts: posts.map((p) => ({
        postId: p.id,
        publishDate: p.publishDate,
        releaseURL: p.releaseURL,
        channel: {
          id: p.integration.id,
          name: p.integration.name,
          picture: p.integration.picture,
          provider: p.integration.providerIdentifier,
        },
        metrics: byPost.get(p.id) ?? {},
      })),
    };
  }

  /**
   * Brand kit → channel banners: one editable design with an output per
   * platform banner (YouTube, X, LinkedIn, Facebook), opened in the Designer.
   */
  async brandBanners(orgId: string, userId: string, brandId: string, tagline?: string) {
    const brand = await this._brands.getBrandOwnedStrict(orgId, brandId);
    const logoId =
      brand.logoRoles?.find((l) => l.role === 'main')?.fileId ?? brand.logoFileIds[0];
    const logo = logoId
      ? await this._fileService.getFileById(orgId, logoId).catch(() => null)
      : null;
    const doc = buildBrandBannersDoc(
      bannerBrandFrom(brand, {
        tagline,
        logoSrc: logo && logo.organizationId === orgId ? logo.path : undefined,
      }),
    );
    const design = await this._designs.createDesign(orgId, userId, {
      name: `${brand.name || 'Brand'} — channel banners`,
      doc,
    });
    return { designId: design.id };
  }

  // ── Plumbing ──

  private async _enqueue(
    orgId: string,
    userId: string,
    model: VideoToolModel,
    fileId: string,
    params: VideoToolParams,
    folderId?: string | null,
  ): Promise<{ jobId: string }> {
    const job = await this._lifecycle.createPendingJob({
      organizationId: orgId,
      userId,
      provider: 'replicate',
      operation: 'video',
      model,
      folderId,
      creditType: undefined,
      costUsd: 0,
    });

    // Resolve the source host-side into the job workdir (same as the clip merge);
    // the ffmpeg run happens later in the queued, concurrency-limited worker.
    const workDir = renderWorkDir(job.id);
    await fs.promises.mkdir(workDir, { recursive: true });
    try {
      await this._resolveInto(orgId, fileId, workDir);
    } catch (err) {
      await this._lifecycle.failJob(job, (err as Error).message);
      await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
      throw err;
    }
    return this._videoRender.enqueueVideoTool(orgId, job, params, folderId);
  }

  /** Writes the source to `<dir>/raw_0.mp4` (size-capped) and returns that path. */
  private async _resolveInto(orgId: string, fileId: string, dir: string): Promise<string> {
    const [input] = await resolveClipsToFiles(
      [{ fileId }],
      orgId,
      this._storage,
      async (id) => {
        const file = await this._fileService.getFileById(orgId, id);
        if (!file || file.organizationId !== orgId) {
          throw new BadRequestException('File not found');
        }
        return file.path;
      },
      dir,
    );
    return input.path;
  }

  private async _withSource<T>(
    orgId: string,
    fileId: string,
    fn: (sourcePath: string, dir: string) => Promise<T>,
  ): Promise<T> {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'postmill-video-tools-'));
    try {
      const source = await this._resolveInto(orgId, fileId, dir);
      return await fn(source, dir);
    } catch (err) {
      // ffmpeg/probe failures here are about the chosen video ("no sound", "not a
      // video"): surface them as a 400 the page can show, not a 500.
      if (err instanceof HttpException) throw err;
      throw new BadRequestException((err as Error).message);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}
