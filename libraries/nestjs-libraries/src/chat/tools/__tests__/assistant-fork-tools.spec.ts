import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { executeTool, makeOrganization, makeUser } from './tool-test.harness';
import { XTrendsTool } from '../x.trends.tool';
import { XTweetIdeasTool } from '../x.tweet.ideas.tool';
import { PerformanceSummaryTool } from '../performance.summary.tool';
import { DiscordTopMembersTool } from '../discord.top.members.tool';
import { CommentReplyDraftTool } from '../comments.reply.draft.tool';
import { VideoHighlightsTool } from '../video.highlights.tool';
import { VideoShortClipsTool } from '../video.short.clips.tool';
import { VideoEditTool } from '../video.edit.tool';
import { summarizeToolCall } from '../comms-action-summary';

const run = (tool: any, inputData: any, access: any = { mode: 'user' }) =>
  executeTool(tool, { inputData, organization: makeOrganization(), user: makeUser(), access });

const mcpReadOnly = { mode: 'mcp', scopes: ['mcp:read'] };

describe('assistant tools for the fork features', () => {
  it('xTrends returns the trends for the channel', async () => {
    const svc = {
      getTrends: vi.fn().mockResolvedValue({
        source: 'location',
        trends: [{ name: '#الرياض' }],
        fetchedAt: '2026-12-08T00:00:00.000Z',
      }),
    };
    const res = await run(new XTrendsTool(svc as any), { integrationId: 'x-1' });
    expect(svc.getTrends).toHaveBeenCalledWith(expect.objectContaining({ id: 'org-test-1' }), 'x-1');
    expect(res.trends[0].name).toBe('#الرياض');
  });

  it('xTweetIdeas only returns suggestions', async () => {
    const svc = { suggestTweets: vi.fn().mockResolvedValue({ suggestions: ['a', 'b', 'c'] }) };
    const res = await run(new XTweetIdeasTool(svc as any), { integrationId: 'x-1', trend: '#t', lang: 'ar' });
    expect(svc.suggestTweets).toHaveBeenCalledWith(expect.objectContaining({ id: 'org-test-1' }), 'x-1', '#t', 'ar');
    expect(res.suggestions).toHaveLength(3);
  });

  it('performanceSummary uses the channel summary with an id and the org summary without', async () => {
    const summary = { findings: [], actions: [], engagement: {}, ai: { status: 'not_configured' } };
    const svc = {
      getChannelSummary: vi.fn().mockResolvedValue(summary),
      getOrgSummary: vi.fn().mockResolvedValue(summary),
    };
    const tool = new PerformanceSummaryTool(svc as any);
    await run(tool, { from: '2026-12-01', to: '2026-12-08', integrationId: 'x-1', lang: 'ar' });
    expect(svc.getChannelSummary).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'org-test-1' }), 'x-1', '2026-12-01', '2026-12-08', { tz: undefined, lang: 'ar' },
    );
    await run(tool, { from: '2026-12-01', to: '2026-12-08' });
    expect(svc.getOrgSummary).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'org-test-1' }), '2026-12-01', '2026-12-08', [], { tz: undefined, lang: undefined },
    );
  });

  it('discordTopMembers defaults to 7 days', async () => {
    const svc = { getTopMembers: vi.fn().mockResolvedValue({ members: [], fetchedAt: 'now' }) };
    await run(new DiscordTopMembersTool(svc as any), { integrationId: 'd-1' });
    expect(svc.getTopMembers).toHaveBeenCalledWith(expect.objectContaining({ id: 'org-test-1' }), 'd-1', 7);
  });

  it('commentReplyDraft saves a pending draft and needs write access', async () => {
    const svc = { suggestReplyDraft: vi.fn().mockResolvedValue({ aiDraft: 'شكرًا!', aiDraftStatus: 'pending' }) };
    const tool = new CommentReplyDraftTool(svc as any);
    const res = await run(tool, { postId: 'p-1', commentId: 'c-1' });
    expect(svc.suggestReplyDraft).toHaveBeenCalledWith('org-test-1', 'p-1', 'c-1');
    expect(res.aiDraftStatus).toBe('pending');
    await expect(run(tool, { postId: 'p-1', commentId: 'c-1' }, mcpReadOnly)).rejects.toThrow('mcp:posts:write');
  });

  const videoSvc = () => ({
    assertEnabled: vi.fn().mockResolvedValue(undefined),
    findHighlights: vi.fn().mockResolvedValue({ clips: [{ startSec: 0, endSec: 30, title: 't', reason: 'r' }] }),
    shortClips: vi.fn().mockResolvedValue({ jobs: [{ startSec: 0, endSec: 30, jobId: 'j-1' }] }),
    silenceCut: vi.fn().mockResolvedValue({ jobId: 'j-2' }),
    audioCleanup: vi.fn().mockResolvedValue({ jobId: 'j-3' }),
    platformVersions: vi.fn().mockResolvedValue({ jobs: [{ presetId: 'reels', jobId: 'j-4' }] }),
  });

  it('video tools check the workspace switch before working', async () => {
    const svc = videoSvc();
    svc.assertEnabled.mockRejectedValue(new Error('Video tools are turned off for this workspace'));
    await expect(run(new VideoHighlightsTool(svc as any), { fileId: 'f-1' })).rejects.toThrow('turned off');
    expect(svc.findHighlights).not.toHaveBeenCalled();
  });

  it('videoHighlights and videoShortClips pass org and user', async () => {
    const svc = videoSvc();
    const hl = await run(new VideoHighlightsTool(svc as any), { fileId: 'f-1' });
    expect(svc.findHighlights).toHaveBeenCalledWith('org-test-1', expect.any(String), 'f-1');
    expect(hl.clips).toHaveLength(1);
    const cut = await run(new VideoShortClipsTool(svc as any), { fileId: 'f-1', clips: [{ startSec: 0, endSec: 30 }] });
    expect(svc.shortClips).toHaveBeenCalledWith('org-test-1', expect.any(String), 'f-1', [{ startSec: 0, endSec: 30 }]);
    expect(cut.jobs[0].jobId).toBe('j-1');
  });

  it('videoEdit routes each operation', async () => {
    const svc = videoSvc();
    const tool = new VideoEditTool(svc as any);
    expect((await run(tool, { fileId: 'f-1', operation: 'silenceCut' })).jobs).toEqual([{ jobId: 'j-2' }]);
    expect((await run(tool, { fileId: 'f-1', operation: 'audioCleanup' })).jobs).toEqual([{ jobId: 'j-3' }]);
    await run(tool, { fileId: 'f-1', operation: 'platformVersions', presetIds: ['reels'] });
    expect(svc.platformVersions).toHaveBeenCalledWith('org-test-1', expect.any(String), 'f-1', ['reels']);
  });

  it('has readable chat-app summaries for the outward tools', () => {
    expect(summarizeToolCall('videoShortClips', { fileId: 'f-1', clips: [{}, {}] })).toBe(
      'Cut 2 short clip(s) from video f-1 (one video export each)',
    );
    expect(summarizeToolCall('commentReplyDraft', { postId: 'p', commentId: 'c' })).toContain('not sent');
  });
});
