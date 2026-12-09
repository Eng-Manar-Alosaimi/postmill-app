import { describe, it, expect, vi } from 'vitest';
import { PlatformAgentBuilder, PLATFORMS, PLATFORM_SHARED_TOOL_NAMES } from './platform.agents';
import { collectIntegrationIds, scopeToolsToPlatform } from './platform-scope';

const ctxFor = (orgId: string) => {
  const map = new Map<string, string>([['organization', JSON.stringify({ id: orgId })]]);
  return { requestContext: { get: (k: string) => map.get(k) } };
};

const fakeTool = (id: string) => ({ id, execute: vi.fn().mockResolvedValue({ ok: id }) });

describe('collectIntegrationIds', () => {
  it('finds ids at the top level and inside nested arrays', () => {
    expect(
      collectIntegrationIds({
        integrationId: 'a',
        socialPost: [{ integrationId: 'b', value: [{ integrationId: 'a' }] }],
      }).sort()
    ).toEqual(['a', 'b']);
    expect(collectIntegrationIds({ integrationIds: ['c', 'd'] })).toEqual(['c', 'd']);
    expect(collectIntegrationIds({ postId: 'p' })).toEqual([]);
  });
});

describe('scopeToolsToPlatform', () => {
  const lookup = vi.fn().mockResolvedValue({ 'x-1': 'x', 'tt-1': 'tiktok' });

  it('runs a call on a channel of its own platform', async () => {
    const tool = fakeTool('schedulePostTool');
    const scoped = scopeToolsToPlatform({ schedulePostTool: tool }, 'X', ['x'], lookup);
    const ctx = ctxFor('org-1');
    await expect(
      scoped.schedulePostTool.execute({ socialPost: [{ integrationId: 'x-1' }] }, ctx)
    ).resolves.toEqual({ ok: 'schedulePostTool' });
    expect(lookup).toHaveBeenCalledWith('org-1');
    expect(tool.execute).toHaveBeenCalledWith({ socialPost: [{ integrationId: 'x-1' }] }, ctx);
  });

  it('refuses a channel of another platform before the tool runs', async () => {
    const tool = fakeTool('schedulePostTool');
    const scoped = scopeToolsToPlatform({ schedulePostTool: tool }, 'X', ['x'], lookup);
    await expect(
      scoped.schedulePostTool.execute({ socialPost: [{ integrationId: 'tt-1' }] }, ctxFor('org-1'))
    ).rejects.toThrow('The X agent can only use X channels');
    expect(tool.execute).not.toHaveBeenCalled();
  });

  it('refuses an id that is not a channel of this workspace', async () => {
    const tool = fakeTool('commentsInbox');
    const scoped = scopeToolsToPlatform({ commentsInbox: tool }, 'X', ['x'], lookup);
    await expect(
      scoped.commentsInbox.execute({ integrationId: 'other-org-channel' }, ctxFor('org-1'))
    ).rejects.toThrow('not a X channel');
  });

  it('passes calls that name no channel through without a lookup', async () => {
    const lookupSpy = vi.fn();
    const tool = fakeTool('listPosts');
    const scoped = scopeToolsToPlatform({ listPosts: tool }, 'X', ['x'], lookupSpy);
    await scoped.listPosts.execute({ startDate: '2026-12-01' }, ctxFor('org-1'));
    expect(lookupSpy).not.toHaveBeenCalled();
    expect(tool.execute).toHaveBeenCalled();
  });
});

describe('PlatformAgentBuilder', () => {
  const allNames = [...PLATFORM_SHARED_TOOL_NAMES, ...PLATFORMS.flatMap((p) => p.toolNames)];
  const tools = Object.fromEntries(allNames.map((n) => [n, fakeTool(n)]));
  const builder = new PlatformAgentBuilder({} as any, { getIntegrationsList: vi.fn() } as any);

  it('builds one agent per platform: x, instagram, youtube, tiktok', () => {
    expect(Object.keys(builder.agents(tools))).toEqual(['x', 'instagram', 'youtube', 'tiktok']);
  });

  it('gives every platform agent the shared tools, and only X the X tools', async () => {
    const agents = builder.agents(tools);
    for (const [id, agent] of Object.entries(agents)) {
      const ids = Object.keys(await (agent as any).listTools());
      expect(ids).toEqual(expect.arrayContaining(PLATFORM_SHARED_TOOL_NAMES));
      if (id === 'x') {
        expect(ids).toContain('xTrends');
        expect(ids).toContain('xTweetIdeas');
      } else {
        expect(ids).not.toContain('xTrends');
      }
      expect(ids).not.toContain('mediaStudioGenerate');
    }
  });

  it('wraps the tools with the platform guard', async () => {
    const lookupSource = {
      getIntegrationsList: vi.fn().mockResolvedValue([{ id: 'x-1', providerIdentifier: 'x' }]),
    };
    const guarded = new PlatformAgentBuilder({} as any, lookupSource as any);
    const tiktok = guarded.agents(tools).tiktok as any;
    const scheduled = (await tiktok.listTools()).schedulePostTool;
    await expect(
      scheduled.execute({ socialPost: [{ integrationId: 'x-1' }] }, ctxFor('org-1'))
    ).rejects.toThrow('The TikTok agent can only use TikTok channels');
  });
});
