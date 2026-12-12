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

import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InstagramActionsService } from './instagram-actions.service';

const ig = {
  id: 'int1',
  internalId: '17841',
  name: 'Mann',
  providerIdentifier: 'instagram',
  providerVersion: 'v1',
  token: 'tok',
};
const comment = { id: 'c1', integrationId: 'int1', platformCommentId: 'pc1', deletedAt: null };

describe('InstagramActionsService', () => {
  let repo: any;
  let comments: any;
  let provider: any;
  let ai: any;
  let service: InstagramActionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = {
      taggedMedia: vi.fn().mockResolvedValue([{ id: 'm1', caption: 'hi' }]),
      storyInsights: vi.fn().mockResolvedValue([{ id: 's1', metrics: { reach: 10 } }]),
      hideComment: vi.fn().mockResolvedValue({ hidden: true }),
      deleteComment: vi.fn().mockResolvedValue({ deleted: true }),
    };
    repo = { getIntegrations: vi.fn().mockResolvedValue([ig]) };
    comments = {
      getCommentById: vi.fn().mockResolvedValue(comment),
      updateCommentStatus: vi.fn(),
      softDeleteCommentsByIds: vi.fn(),
    };
    const manager = { getSocialIntegrationUnchecked: vi.fn().mockReturnValue(provider) };
    ai = { generateObject: vi.fn() };
    service = new InstagramActionsService(repo, comments, manager as any, ai, { refresh: vi.fn() } as any);
  });

  it('reads tagged posts and stories for an Instagram channel', async () => {
    await expect(service.tagged('org1', 'int1')).resolves.toEqual({ posts: [{ id: 'm1', caption: 'hi' }] });
    expect(provider.taggedMedia).toHaveBeenCalledWith('17841', 'tok');
    await expect(service.stories('org1', 'int1')).resolves.toEqual({ stories: [{ id: 's1', metrics: { reach: 10 } }] });
  });

  it('explains when tagged posts are not available (Instagram-login channel)', async () => {
    delete provider.taggedMedia;
    await expect(service.tagged('org1', 'int1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a channel that is not Instagram', async () => {
    repo.getIntegrations.mockResolvedValue([{ ...ig, providerIdentifier: 'x' }]);
    await expect(service.stories('org1', 'int1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hides a synced comment by its platform id and marks it handled', async () => {
    await service.hideComment('org1', 'int1', 'c1', true);
    expect(provider.hideComment).toHaveBeenCalledWith('tok', 'pc1', true);
    expect(comments.updateCommentStatus).toHaveBeenCalledWith('c1', 'org1', 'handled');
  });

  it('deletes a comment and removes it from the inbox', async () => {
    await service.deleteComment('org1', 'int1', 'c1');
    expect(provider.deleteComment).toHaveBeenCalledWith('tok', 'pc1');
    expect(comments.softDeleteCommentsByIds).toHaveBeenCalledWith(['c1'], 'org1');
  });

  it('refuses a comment from another channel, and keeps the inbox when Instagram fails', async () => {
    comments.getCommentById.mockResolvedValue({ ...comment, integrationId: 'other' });
    await expect(service.deleteComment('org1', 'int1', 'c1')).rejects.toBeInstanceOf(NotFoundException);
    comments.getCommentById.mockResolvedValue(comment);
    provider.deleteComment.mockRejectedValue(new Error('400'));
    await expect(service.deleteComment('org1', 'int1', 'c1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(comments.softDeleteCommentsByIds).not.toHaveBeenCalled();
  });

  it('writes a caption and cleans the hashtags', async () => {
    ai.generateObject.mockResolvedValue({ caption: ' Hello ', hashtags: ['coffee', '#Riyadh Cafe', 3] });
    await expect(service.writeCaption('org1', 'int1', 'new coffee', 'reel', 'ar')).resolves.toEqual({
      caption: 'Hello',
      hashtags: ['#coffee', '#RiyadhCafe'],
    });
    expect(ai.generateObject.mock.calls[0][3].system).toContain('reel');
    await expect(service.writeCaption('org1', 'int1', ' ', 'post')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns ideas capped at the requested count', async () => {
    ai.generateObject.mockResolvedValue({
      ideas: [{ title: 'A', format: 'reel' }, { title: 'B' }, { title: '' }, { title: 'C' }],
    });
    const { ideas } = await service.contentIdeas('org1', 'int1', 'coffee', 'any', 2);
    expect(ideas.map((i) => i.title)).toEqual(['A', 'B']);
    ai.generateObject.mockResolvedValue({ ideas: [] });
    await expect(service.contentIdeas('org1', 'int1', 'coffee', 'any', 2)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });
});
