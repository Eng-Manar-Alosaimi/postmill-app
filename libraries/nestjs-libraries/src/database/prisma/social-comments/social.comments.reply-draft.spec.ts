import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';

const { mockRedisSet, mockRedisDel } = vi.hoisted(() => ({
  mockRedisSet: vi.fn(),
  mockRedisDel: vi.fn(),
}));

vi.mock('@postmill-ai/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { set: mockRedisSet, del: mockRedisDel },
}));

import { SocialCommentsService } from './social.comments.service';

describe('SocialCommentsService — AI reply drafts (human approval)', () => {
  let service: SocialCommentsService;
  let repository: any;
  let postsService: any;
  let ai: { generateText: ReturnType<typeof vi.fn> };
  let guardrails: { checkOutput: ReturnType<typeof vi.fn> };

  const org = { id: 'org-1' } as any;
  const user = { id: 'user-1' } as any;
  const comment = {
    id: 'c-1',
    postId: 'p-1',
    isOwn: false,
    content: 'When is the next video?',
    aiDraft: null,
    aiDraftStatus: null,
  };

  const build = (withAi = true) =>
    new SocialCommentsService(
      repository,
      postsService,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      guardrails as any,
      undefined,
      withAi ? (ai as any) : undefined,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    mockRedisSet.mockResolvedValue('OK');
    repository = {
      getCommentById: vi.fn().mockResolvedValue({ ...comment }),
      setAiDraft: vi.fn().mockImplementation((_id, _org, data) => Promise.resolve({ ...comment, ...data })),
      updateCommentStatus: vi.fn().mockResolvedValue({}),
    };
    postsService = {
      getPostById: vi.fn().mockResolvedValue({
        id: 'p-1',
        content: 'New video out!',
        integration: { providerIdentifier: 'x' },
      }),
    };
    ai = { generateText: vi.fn().mockResolvedValue('  Next Friday! Thanks for watching.  ') };
    guardrails = { checkOutput: vi.fn().mockImplementation((m: string) => Promise.resolve(m)) };
    service = build();
  });

  describe('suggestReplyDraft', () => {
    it('generates a draft with the org AI and stores it as pending (nothing is sent)', async () => {
      const result = await service.suggestReplyDraft('org-1', 'p-1', 'c-1');

      expect(ai.generateText).toHaveBeenCalledWith(
        'utility',
        expect.stringContaining('When is the next video?'),
        expect.objectContaining({ orgId: 'org-1', platform: 'x' }),
      );
      // X replies must fit in a tweet.
      expect(ai.generateText.mock.calls[0][2].system).toContain('280');
      expect(repository.setAiDraft).toHaveBeenCalledWith('c-1', 'org-1', {
        aiDraft: 'Next Friday! Thanks for watching.',
        aiDraftStatus: 'pending',
      });
      expect(result).toEqual({ aiDraft: 'Next Friday! Thanks for watching.', aiDraftStatus: 'pending' });
    });

    it('rejects a comment from another post', async () => {
      repository.getCommentById.mockResolvedValue({ ...comment, postId: 'other' });
      await expect(service.suggestReplyDraft('org-1', 'p-1', 'c-1')).rejects.toThrow(BadRequestException);
      expect(ai.generateText).not.toHaveBeenCalled();
    });

    it("refuses to draft a reply to the account's own comment", async () => {
      repository.getCommentById.mockResolvedValue({ ...comment, isOwn: true });
      await expect(service.suggestReplyDraft('org-1', 'p-1', 'c-1')).rejects.toThrow(BadRequestException);
    });

    it('fails clearly when AI is not available', async () => {
      service = build(false);
      await expect(service.suggestReplyDraft('org-1', 'p-1', 'c-1')).rejects.toThrow(BadRequestException);
    });

    it('maps AI errors to 422 and stores nothing', async () => {
      ai.generateText.mockRejectedValue(new Error('provider exploded'));
      await expect(service.suggestReplyDraft('org-1', 'p-1', 'c-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(repository.setAiDraft).not.toHaveBeenCalled();
    });

    it('treats an empty AI answer as a failure', async () => {
      ai.generateText.mockResolvedValue('   ');
      await expect(service.suggestReplyDraft('org-1', 'p-1', 'c-1')).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(repository.setAiDraft).not.toHaveBeenCalled();
    });
  });

  describe('approveReplyDraft', () => {
    beforeEach(() => {
      repository.getCommentById.mockResolvedValue({ ...comment, aiDraft: 'draft', aiDraftStatus: 'pending' });
      (service as any).replyToComment = vi.fn().mockResolvedValue({ platformCommentId: 'r-1' });
    });

    it('sends the (possibly edited) text through the guarded path, then marks sent + handled', async () => {
      const result = await service.approveReplyDraft(
        'org-1', 'user-1', 'p-1', 'c-1', 'edited text', org, user, 'idem-1',
      );

      expect(guardrails.checkOutput).toHaveBeenCalledWith('edited text', { orgId: 'org-1', userId: 'user-1' });
      expect((service as any).replyToComment).toHaveBeenCalledWith('org-1', 'user-1', 'p-1', 'c-1', 'edited text');
      expect(repository.setAiDraft).toHaveBeenCalledWith('c-1', 'org-1', {
        aiDraft: 'edited text',
        aiDraftStatus: 'sent',
      });
      expect(repository.updateCommentStatus).toHaveBeenCalledWith('c-1', 'org-1', 'handled');
      expect(result).toEqual({ platformCommentId: 'r-1' });
    });

    it('refuses when there is no pending draft', async () => {
      repository.getCommentById.mockResolvedValue({ ...comment, aiDraftStatus: 'rejected' });
      await expect(
        service.approveReplyDraft('org-1', 'user-1', 'p-1', 'c-1', 'x', org, user),
      ).rejects.toThrow(BadRequestException);
      expect((service as any).replyToComment).not.toHaveBeenCalled();
    });

    it('keeps the draft pending when sending fails', async () => {
      (service as any).replyToComment.mockRejectedValue(new BadRequestException('X said no'));
      await expect(
        service.approveReplyDraft('org-1', 'user-1', 'p-1', 'c-1', 'x', org, user),
      ).rejects.toThrow(BadRequestException);
      expect(repository.setAiDraft).not.toHaveBeenCalled();
      expect(repository.updateCommentStatus).not.toHaveBeenCalled();
    });

    it('does not re-mark state on a duplicate (idempotent retry)', async () => {
      mockRedisSet.mockResolvedValue(null);
      const result = await service.approveReplyDraft(
        'org-1', 'user-1', 'p-1', 'c-1', 'x', org, user, 'idem-1',
      );
      expect(result).toEqual({ duplicate: true });
      expect((service as any).replyToComment).not.toHaveBeenCalled();
      expect(repository.setAiDraft).not.toHaveBeenCalled();
    });
  });

  describe('rejectReplyDraft', () => {
    it('marks a pending draft rejected', async () => {
      repository.getCommentById.mockResolvedValue({ ...comment, aiDraftStatus: 'pending' });
      await service.rejectReplyDraft('org-1', 'p-1', 'c-1');
      expect(repository.setAiDraft).toHaveBeenCalledWith('c-1', 'org-1', { aiDraftStatus: 'rejected' });
    });

    it('refuses when there is no pending draft', async () => {
      await expect(service.rejectReplyDraft('org-1', 'p-1', 'c-1')).rejects.toThrow(BadRequestException);
    });
  });
});
