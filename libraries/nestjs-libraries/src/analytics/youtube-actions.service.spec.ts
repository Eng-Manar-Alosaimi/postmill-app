import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('@postmill-ai/nestjs-libraries/integrations/refresh.integration.service', () => ({ RefreshIntegrationService: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/integrations/integration-token.utils', () => ({
  decryptIntegrationTokens: vi.fn((i: any) => i),
}));

vi.mock('@postmill-ai/nestjs-libraries/ai/ai-model.provider', () => ({ AIModelProvider: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/integrations/integration.manager', () => ({ IntegrationManager: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/analytics/analytics.repository', () => ({
  AnalyticsRepository: class {},
}));
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/social-comments/social.comments.repository', () => ({
  SocialCommentsRepository: class {},
}));

import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { YoutubeActionsService } from './youtube-actions.service';

const yt = { id: 'int1', name: 'Tech', providerIdentifier: 'youtube', providerVersion: 'v1', token: 'tok' };
const comment = { id: 'c1', integrationId: 'int1', platformCommentId: 'Ugx1', deletedAt: null };

describe('YoutubeActionsService', () => {
  let provider: any;
  let comments: any;
  let ai: any;
  let repo: any;
  let service: YoutubeActionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = {
      moderateComment: vi.fn().mockResolvedValue({ status: 'rejected' }),
      listPlaylists: vi.fn().mockResolvedValue([{ id: 'PL1', title: 'A', videos: 2, url: 'u' }]),
      addToPlaylist: vi.fn().mockResolvedValue({ added: true }),
      retention: vi.fn().mockResolvedValue({ views: 5, averageViewSeconds: 30, averageViewPercent: 40, curve: [] }),
    };
    repo = { getIntegrations: vi.fn().mockResolvedValue([yt]) };
    comments = { getCommentById: vi.fn().mockResolvedValue(comment), updateCommentStatus: vi.fn() };
    ai = { generateObject: vi.fn() };
    service = new YoutubeActionsService(
      repo,
      comments,
      { getSocialIntegrationUnchecked: vi.fn().mockReturnValue(provider) } as any,
      ai,
      { refresh: vi.fn() } as any,
    );
  });

  it('hides a synced comment and marks it handled; publishing again leaves the inbox status', async () => {
    await service.moderateComment('org1', 'int1', 'c1', 'rejected');
    expect(provider.moderateComment).toHaveBeenCalledWith('tok', 'Ugx1', 'rejected');
    expect(comments.updateCommentStatus).toHaveBeenCalledWith('c1', 'org1', 'handled');
    comments.updateCommentStatus.mockClear();
    await service.moderateComment('org1', 'int1', 'c1', 'published');
    expect(comments.updateCommentStatus).not.toHaveBeenCalled();
  });

  it('refuses a comment of another channel and a non-YouTube channel', async () => {
    comments.getCommentById.mockResolvedValue({ ...comment, integrationId: 'other' });
    await expect(service.moderateComment('org1', 'int1', 'c1', 'rejected')).rejects.toBeInstanceOf(NotFoundException);
    repo.getIntegrations.mockResolvedValue([{ ...yt, providerIdentifier: 'tiktok' }]);
    await expect(service.playlists('org1', 'int1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('takes video and playlist links', async () => {
    await service.addToPlaylist(
      'org1',
      'int1',
      'https://www.youtube.com/playlist?list=PLabcdefghij',
      'https://youtu.be/dQw4w9WgXcQ',
    );
    expect(provider.addToPlaylist).toHaveBeenCalledWith('tok', 'PLabcdefghij', 'dQw4w9WgXcQ');
    await service.retention('org1', 'int1', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 500);
    expect(provider.retention).toHaveBeenCalledWith('tok', 'dQw4w9WgXcQ', 365);
    await expect(service.retention('org1', 'int1', 'nope', 28)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('writes metadata and strips # from tags', async () => {
    ai.generateObject.mockResolvedValue({
      titles: ['T1', 'T2', 'T3', 'T4'],
      description: 'Desc',
      tags: ['#ai', 'tech'],
      thumbnail: { scene: 'face', text: 'WOW' },
    });
    const res = await service.writeMetadata('org1', 'int1', 'AI tools', 'short');
    expect(res).toEqual({ titles: ['T1', 'T2', 'T3'], description: 'Desc', tags: ['ai', 'tech'], thumbnail: { scene: 'face', text: 'WOW' } });
    expect(ai.generateObject.mock.calls[0][3].system).toContain('#Shorts');
    ai.generateObject.mockResolvedValue({ titles: [] });
    await expect(service.writeMetadata('org1', 'int1', 'x', 'video')).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('returns ideas with outlines', async () => {
    ai.generateObject.mockResolvedValue({ ideas: [{ title: 'A', outline: ['1', ''], why: 'w' }] });
    const { ideas } = await service.ideas('org1', 'int1', 'coffee', 'short', 3);
    expect(ideas).toEqual([{ title: 'A', format: '', hook: '', outline: ['1'], why: 'w' }]);
  });
});
