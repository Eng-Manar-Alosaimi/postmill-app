import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';

vi.mock('@postmill-ai/nestjs-libraries/media/replicate-studio/video-merge', () => ({
  resolveClipsToFiles: vi.fn(async (_c: unknown, _o: string, _s: unknown, _r: unknown, dir: string) => [
    { path: `${dir}/raw_0.mp4` },
  ]),
}));

import { VideoToolsService } from './video-tools.service';
import { PLATFORM_VERSION_MODEL, SHORT_CLIP_MODEL } from './video-tool-jobs';

const make = () => {
  const org = { isVideoToolsEnabled: vi.fn().mockResolvedValue(true) };
  const lifecycle = {
    createPendingJob: vi.fn(async (p: any) => ({ id: `job-${p.model}-${Math.random()}` })),
    failJob: vi.fn(),
  };
  const videoRender = { enqueueVideoTool: vi.fn(async (_o: string, job: any) => ({ jobId: job.id })) };
  const files = { getFileById: vi.fn() };
  const aiModel = { resolveConfigForScope: vi.fn(), generateText: vi.fn() };
  const analytics = { getPublishedPostsUsingMedia: vi.fn(), getLatestPostMetrics: vi.fn() };
  const service = new VideoToolsService(
    org as any, lifecycle as any, {} as any, files as any, videoRender as any, {} as any,
    aiModel as any, analytics as any, {} as any, {} as any,
  );
  return { service, org, lifecycle, videoRender, files, aiModel, analytics };
};

describe('VideoToolsService', () => {
  let t: ReturnType<typeof make>;
  beforeEach(() => {
    t = make();
  });

  it('refuses when the workspace has not turned video tools on', async () => {
    t.org.isVideoToolsEnabled.mockResolvedValue(false);
    await expect(t.service.assertEnabled('org')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('queues one job per platform format, de-duplicated', async () => {
    const r = await t.service.platformVersions('org', 'u', 'f1', ['tiktok', 'shorts', 'tiktok']);
    expect(r.jobs.map((j) => j.presetId)).toEqual(['tiktok', 'shorts']);
    expect(t.lifecycle.createPendingJob).toHaveBeenCalledTimes(2);
    expect(t.lifecycle.createPendingJob.mock.calls[0][0].model).toBe(PLATFORM_VERSION_MODEL);
    expect(t.videoRender.enqueueVideoTool.mock.calls[1][2]).toEqual({ presetId: 'shorts' });
  });

  it('rejects an unknown platform before creating any job', async () => {
    await expect(t.service.platformVersions('org', 'u', 'f1', ['tiktok', 'myspace'])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(t.lifecycle.createPendingJob).not.toHaveBeenCalled();
  });

  it('queues vertical short clips with their windows', async () => {
    const r = await t.service.shortClips('org', 'u', 'f1', [{ startSec: 10, endSec: 40 }]);
    expect(r.jobs).toHaveLength(1);
    expect(t.lifecycle.createPendingJob.mock.calls[0][0].model).toBe(SHORT_CLIP_MODEL);
    expect(t.videoRender.enqueueVideoTool.mock.calls[0][2]).toEqual({
      presetId: 'tiktok',
      startSec: 10,
      endSec: 40,
    });
  });

  it('rejects clips longer than 90 seconds', async () => {
    await expect(
      t.service.shortClips('org', 'u', 'f1', [{ startSec: 0, endSec: 200 }]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('asks for an AI provider before finding highlights', async () => {
    t.aiModel.resolveConfigForScope.mockResolvedValue(null);
    await expect(t.service.findHighlights('org', 'u', 'f1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('groups the latest metrics per channel post', async () => {
    t.files.getFileById.mockResolvedValue({ id: 'f1', path: '/p.mp4', organizationId: 'org' });
    t.analytics.getPublishedPostsUsingMedia.mockResolvedValue([
      {
        id: 'p1', publishDate: new Date('2026-12-01'), releaseURL: 'https://x/1',
        integration: { id: 'i1', name: 'TikTok', picture: null, providerIdentifier: 'tiktok' },
      },
    ]);
    t.analytics.getLatestPostMetrics.mockResolvedValue([
      { postId: 'p1', metric: 'views', value: 1200 },
      { postId: 'p1', metric: 'likes', value: 80 },
    ]);
    const r = await t.service.performance('org', 'f1');
    expect(t.analytics.getPublishedPostsUsingMedia).toHaveBeenCalledWith('org', 'f1', '/p.mp4');
    expect(r.posts[0]).toMatchObject({
      channel: { name: 'TikTok', provider: 'tiktok' },
      metrics: { views: 1200, likes: 80 },
    });
  });
});
