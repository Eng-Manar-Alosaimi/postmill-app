import { describe, it, expect, vi } from 'vitest';
import { DiscordProvider } from './social.adapter';

describe('DiscordProvider.analytics', () => {
  it('logs a warning and returns [] when the fetch throws', async () => {
    const provider = new DiscordProvider();
    (provider as any).fetch = vi.fn(async () => {
      throw new Error('boom');
    });
    const warn = vi
      .spyOn((provider as any).logger, 'warn')
      .mockImplementation(() => undefined);

    const result = await provider.analytics('guild-id', 'token', 0, {
      token: 'bot-token',
    } as any);

    expect(result).toEqual([]);
    expect(warn).toHaveBeenCalledWith('Discord analytics failed');
    // Security 3AK: no token/body content in the logged message.
    const msg = warn.mock.calls[0]?.[0] as string;
    expect(msg).not.toContain('bot-token');
  });
});

describe('DiscordProvider.authenticate', () => {
  const client = { client_id: 'id', client_secret: 'secret' } as any;

  it('throws the provider reason when the token exchange fails', async () => {
    const provider = new DiscordProvider();
    (provider as any).fetch = vi.fn(async () => ({
      json: async () => ({
        error: 'invalid_grant',
        error_description: 'Invalid "redirect_uri" in request.',
      }),
    }));

    await expect(
      provider.authenticate({ code: 'x', codeVerifier: 'y' }, client)
    ).rejects.toThrow(
      'Discord token exchange failed: Invalid "redirect_uri" in request.'
    );
  });

  it('throws an actionable error when no server was selected (no guild in token response)', async () => {
    const provider = new DiscordProvider();
    (provider as any).fetch = vi.fn(async () => ({
      json: async () => ({
        access_token: 'at',
        expires_in: 3600,
        refresh_token: 'rt',
        scope: 'identify guilds',
      }),
    }));

    await expect(
      provider.authenticate({ code: 'x', codeVerifier: 'y' }, client)
    ).rejects.toThrow('No Discord server was selected');
  });
});

describe('DiscordProvider server insights', () => {
  const json = (body: unknown) => ({ json: async () => body });
  const day = (offset: number, hour = 12) =>
    new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10) + `T${String(hour).padStart(2, '0')}:00:00.000Z`;
  const msg = (id: string, author: string, ts: string, bot = false) => ({
    id,
    timestamp: ts,
    author: { id: author, username: author, bot },
  });

  // Routes Discord REST URLs to canned responses.
  function mockFetch(provider: DiscordProvider, routes: Record<string, (url: string) => unknown>) {
    const fetch = vi.fn(async (url: string) => {
      const key = Object.keys(routes).find((k) => url.includes(k));
      if (!key) throw new Error(`unexpected ${url}`);
      const body = routes[key](url);
      if (body instanceof Error) throw body;
      return json(body);
    });
    (provider as any).fetch = fetch;
    return fetch;
  }

  it('reports members, online and daily message activity without bots', async () => {
    const provider = new DiscordProvider();
    mockFetch(provider, {
      'guilds/g1?with_counts': () => ({ approximate_member_count: 50, approximate_presence_count: 7 }),
      'guilds/g1/channels': () => [
        { id: 'c1', type: 0 },
        { id: 'voice', type: 2 },
        { id: 'secret', type: 0 },
      ],
      'channels/c1/messages': () => [
        msg('3', 'u1', day(0)),
        msg('2', 'u2', day(0)),
        msg('1', 'botty', day(0), true),
        msg('0', 'u1', day(1)),
      ],
      'channels/secret/messages': () => new Error('50001 Missing Access'),
    });

    const result = await provider.analytics('g1', 'tok', 2, { token: 'bot' } as any);
    const series = (label: string) => result.find((r) => r.label === label)?.data;

    expect(series('Members')?.[0].total).toBe('50');
    expect(series('Online')?.[0].total).toBe('7');
    const messages = series('Messages')!;
    expect(messages.map((p) => p.total)).toEqual(['0', '1', '2']); // 2 days ago, yesterday, today
    expect(series('Active Members')!.map((p) => p.total)).toEqual(['0', '1', '2']);
  });

  it('does not emit days older than a capped channel history', async () => {
    const provider = new DiscordProvider();
    (provider as any).maxHistoryPages = 1;
    const full = Array.from({ length: 100 }, (_, i) => msg(String(1000 - i), 'u1', day(0)));
    mockFetch(provider, {
      'guilds/g1?with_counts': () => ({ approximate_member_count: 1 }),
      'guilds/g1/channels': () => [{ id: 'c1', type: 0 }],
      'channels/c1/messages': () => full,
    });

    const result = await provider.analytics('g1', 'tok', 7, { token: 'bot' } as any);
    const messages = result.find((r) => r.label === 'Messages')!.data;

    // Only today is fully read, so older days are not stored as zeros.
    expect(messages).toEqual([]);
  });

  it('ranks the most active human members', async () => {
    const provider = new DiscordProvider();
    mockFetch(provider, {
      'guilds/g1/channels': () => [{ id: 'c1', type: 0 }],
      'channels/c1/messages': () => [
        msg('4', 'u2', day(0)),
        msg('3', 'u1', day(0)),
        msg('2', 'u2', day(0)),
        msg('1', 'botty', day(0), true),
      ],
    });

    const top = await provider.topMembers('g1', 'bot', 7);
    expect(top.map((m) => [m.id, m.messages])).toEqual([
      ['u2', 2],
      ['u1', 1],
    ]);
  });

  it('lists assignable roles and runs moderation calls with the bot token', async () => {
    const provider = new DiscordProvider();
    const fetch = mockFetch(provider, {
      'guilds/g1/roles': () => [
        { id: 'g1', name: '@everyone', position: 0 },
        { id: 'r1', name: 'Mods', position: 2 },
        { id: 'r2', name: 'Bot role', position: 3, managed: true },
        { id: 'r3', name: 'VIP', position: 1 },
      ],
      'guilds/g1/members/u1': () => ({}),
    });

    expect(await provider.guildRoles('g1', 'bot')).toEqual([
      { id: 'r1', name: 'Mods' },
      { id: 'r3', name: 'VIP' },
    ]);

    await provider.kickMember('g1', 'bot', 'u1');
    await provider.setMemberRole('g1', 'bot', 'u1', 'r3', true);
    await provider.setMemberRole('g1', 'bot', 'u1', 'r3', false);

    const calls = fetch.mock.calls.slice(1).map(([url, opts]: any) => [url.replace('https://discord.com/api/', ''), opts.method]);
    expect(calls).toEqual([
      ['guilds/g1/members/u1', 'DELETE'],
      ['guilds/g1/members/u1/roles/r3', 'PUT'],
      ['guilds/g1/members/u1/roles/r3', 'DELETE'],
    ]);
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bot bot');
  });
});
