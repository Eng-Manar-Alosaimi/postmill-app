import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Must be hoisted above the XProvider import.
vi.mock('twitter-api-v2', () => ({
  TwitterApi: vi.fn(),
}));

import { TwitterApi } from 'twitter-api-v2';
import { XProvider } from './social.adapter';

describe('XProvider analytics pagination', () => {
  const MockedTwitterApi = vi.mocked(TwitterApi);
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.DISABLE_X_ANALYTICS;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  function mockClient(pages: Array<{ data: { data: Array<{ id: string }> }; meta: { next_token?: string } }>) {
    let callIndex = 0;
    const client = {
      v2: {
        user: vi.fn().mockResolvedValue({ data: {} }),
        userTimeline: vi.fn(function () {
          const page = pages[callIndex++] ?? { data: { data: [] }, meta: {} };
          return Promise.resolve(page);
        }),
        tweets: vi.fn(function (ids: string[]) {
          return Promise.resolve({
            data: ids.map((id) => ({
              id,
              public_metrics: {
                impression_count: 1,
                bookmark_count: 0,
                like_count: 0,
                quote_count: 0,
                reply_count: 0,
                retweet_count: 0,
              },
            })),
          });
        }),
      },
    };
    MockedTwitterApi.mockImplementation(function () {
      return client as any;
    });
    return client;
  }

  it('stops paginating when the configured max page depth is reached', async () => {
    process.env.X_ANALYTICS_MAX_PAGE_DEPTH = '3';
    const provider = new XProvider();

    // Simulate 5 full pages of results available.
    const pages = Array.from({ length: 5 }, (_, i) => ({
      data: {
        data: Array.from({ length: 100 }, (_, j) => ({ id: `p${i}-${j}` })),
      },
      meta: { next_token: `tok-${i + 1}` },
    }));
    pages[pages.length - 1].meta.next_token = undefined;

    const client = mockClient(pages);

    const result = await provider.analytics('user-1', 'token:secret', 7, {
      client_id: 'app-key',
      client_secret: 'app-secret',
      instanceUrl: 'https://example.com',
    });

    expect(client.v2.userTimeline).toHaveBeenCalledTimes(3);
    expect(result.length).toBeGreaterThan(0);
    expect(client.v2.userTimeline).toHaveBeenLastCalledWith(
      'user-1',
      expect.objectContaining({ pagination_token: 'tok-2' })
    );
  });

  it('collects all tweets when fewer pages than the max depth exist', async () => {
    process.env.X_ANALYTICS_MAX_PAGE_DEPTH = '5';
    const provider = new XProvider();

    const pages = [
      {
        data: {
          data: Array.from({ length: 100 }, (_, j) => ({ id: `p0-${j}` })),
        },
        meta: { next_token: 'tok-1' },
      },
      {
        data: { data: [{ id: 'last-tweet' }] },
        meta: { next_token: undefined },
      },
    ];

    const client = mockClient(pages);

    await provider.analytics('user-1', 'token:secret', 7, {
      client_id: 'app-key',
      client_secret: 'app-secret',
      instanceUrl: 'https://example.com',
    });

    expect(client.v2.userTimeline).toHaveBeenCalledTimes(2);
    // The X tweets lookup accepts at most 100 ids — 101 tweets need two calls.
    expect(client.v2.tweets).toHaveBeenCalledTimes(2);
    const looked = client.v2.tweets.mock.calls.flatMap(([ids]) => ids as string[]);
    expect(looked).toEqual(expect.arrayContaining(['p0-0', 'p0-99', 'last-tweet']));
    for (const [ids] of client.v2.tweets.mock.calls) {
      expect((ids as string[]).length).toBeLessThanOrEqual(100);
    }
  });

  it('uses the default max page depth when no env var is set', async () => {
    delete process.env.X_ANALYTICS_MAX_PAGE_DEPTH;
    const provider = new XProvider();

    const pages = Array.from({ length: 12 }, (_, i) => ({
      data: {
        data: Array.from({ length: 100 }, (_, j) => ({ id: `p${i}-${j}` })),
      },
      meta: { next_token: `tok-${i + 1}` },
    }));
    pages[pages.length - 1].meta.next_token = undefined;

    const client = mockClient(pages);

    await provider.analytics('user-1', 'token:secret', 7, {
      client_id: 'app-key',
      client_secret: 'app-secret',
      instanceUrl: 'https://example.com',
    });

    expect(client.v2.userTimeline).toHaveBeenCalledTimes(10);
  });
});

describe('XProvider analytics series', () => {
  const MockedTwitterApi = vi.mocked(TwitterApi);
  const originalEnv = process.env;
  const creds = {
    client_id: 'app-key',
    client_secret: 'app-secret',
    instanceUrl: 'https://example.com',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.DISABLE_X_ANALYTICS;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env = originalEnv;
  });

  type T = { id: string; created_at: string; impressions: number; likes: number };

  function mockClient(tweets: T[], followers = 1234, fullPages = false) {
    const client = {
      v2: {
        user: vi.fn().mockResolvedValue({
          data: { id: 'user-1', public_metrics: { followers_count: followers } },
        }),
        userTimeline: vi.fn().mockResolvedValue(
          fullPages
            ? { data: { data: tweets.map(({ id }) => ({ id })) }, meta: { next_token: 'more' } }
            : { data: { data: tweets.map(({ id }) => ({ id })) }, meta: {} }
        ),
        tweets: vi.fn((ids: string[]) =>
          Promise.resolve({
            data: tweets
              .filter((t) => ids.includes(t.id))
              .map((t) => ({
                id: t.id,
                created_at: t.created_at,
                public_metrics: {
                  impression_count: t.impressions,
                  bookmark_count: 0,
                  like_count: t.likes,
                  quote_count: 0,
                  reply_count: 0,
                  retweet_count: 0,
                },
              })),
          })
        ),
      },
    };
    MockedTwitterApi.mockImplementation(function () {
      return client as any;
    });
    return client;
  }

  const series = (result: { label: string; data: { total: string; date: string }[] }[], label: string) =>
    Object.fromEntries(
      (result.find((r) => r.label === label)?.data ?? []).map((p) => [p.date, Number(p.total)])
    );

  it('returns one point per publish day instead of a 0→total ramp', async () => {
    mockClient([
      { id: 'a', created_at: '2026-12-05T09:00:00.000Z', impressions: 100, likes: 5 },
      { id: 'b', created_at: '2026-12-05T18:00:00.000Z', impressions: 50, likes: 1 },
      { id: 'c', created_at: '2026-12-07T08:00:00.000Z', impressions: 30, likes: 2 },
    ]);
    const result = await new XProvider().analytics('user-1', 'token:secret', 3, creds);

    const impressions = series(result, 'IMPRESSION');
    expect(impressions['2026-12-05']).toBe(150);
    expect(impressions['2026-12-07']).toBe(30);
    // A day in the window with no posts is a real zero, not a missing point.
    expect(impressions['2026-12-06']).toBe(0);
    expect(series(result, 'LIKE')['2026-12-05']).toBe(6);
  });

  it('reports followers as a single point for today', async () => {
    const client = mockClient(
      [{ id: 'a', created_at: '2026-12-07T08:00:00.000Z', impressions: 1, likes: 0 }],
      4321
    );
    const result = await new XProvider().analytics('user-1', 'token:secret', 7, creds);

    expect(client.v2.user).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ 'user.fields': ['public_metrics'] })
    );
    expect(result.find((r) => r.label === 'FOLLOWERS')?.data).toEqual([
      { total: '4321', date: '2026-12-07' },
    ]);
  });

  it('keeps the post series when the followers lookup fails', async () => {
    const client = mockClient([
      { id: 'a', created_at: '2026-12-07T08:00:00.000Z', impressions: 9, likes: 0 },
    ]);
    client.v2.user.mockRejectedValue(new Error('rate limited'));
    const result = await new XProvider().analytics('user-1', 'token:secret', 2, creds);

    expect(result.find((r) => r.label === 'FOLLOWERS')).toBeUndefined();
    expect(series(result, 'IMPRESSION')['2026-12-07']).toBe(9);
  });

  it('still reports followers when there are no posts in the window', async () => {
    mockClient([], 77);
    const result = await new XProvider().analytics('user-1', 'token:secret', 7, creds);

    expect(result).toEqual([{ label: 'FOLLOWERS', data: [{ total: '77', date: '2026-12-07' }] }]);
  });

  it('does not zero-fill days older than the fetched tweets when pagination was capped', async () => {
    process.env.X_ANALYTICS_MAX_PAGE_DEPTH = '1';
    const tweets = Array.from({ length: 100 }, (_, i) => ({
      id: `t${i}`,
      created_at: '2026-12-06T10:00:00.000Z',
      impressions: 1,
      likes: 0,
    }));
    mockClient(tweets, 1, true);
    const result = await new XProvider().analytics('user-1', 'token:secret', 7, creds);

    const impressions = series(result, 'IMPRESSION');
    expect(impressions['2026-12-06']).toBe(100);
    expect(impressions['2026-12-07']).toBe(0);
    // Older days may hold posts we never fetched — leave them unwritten.
    expect(impressions['2026-12-02']).toBeUndefined();
  });
});

describe('XProvider trends', () => {
  const MockedTwitterApi = vi.mocked(TwitterApi);
  const creds = { client_id: 'k', client_secret: 's', instanceUrl: '' };

  beforeEach(() => vi.clearAllMocks());

  function mockClients(userGet: any, appGet?: any) {
    const appClient = { v2: { get: appGet ?? vi.fn() } };
    const userClient = {
      v2: { get: userGet },
      appLogin: vi.fn().mockResolvedValue(appClient),
    };
    MockedTwitterApi.mockImplementation(function () {
      return userClient as any;
    });
    return { userClient, appClient };
  }

  it('returns personalized trends when the account has them', async () => {
    const userGet = vi.fn().mockResolvedValue({
      data: [
        { trend_name: '#Riyadh', post_count: '12K posts', category: 'Trending' },
        { trend_name: '' },
      ],
    });
    const { userClient } = mockClients(userGet);

    const result = await new XProvider().trends('tok:sec', creds);

    expect(userGet).toHaveBeenCalledWith('users/personalized_trends', {
      'personalized_trend.fields': 'trend_name,post_count,category',
    });
    expect(userClient.appLogin).not.toHaveBeenCalled();
    expect(result).toEqual({
      source: 'personalized',
      trends: [{ name: '#Riyadh', volume: '12K posts', category: 'Trending' }],
    });
  });

  it('falls back to Saudi location trends when personalized trends fail', async () => {
    const appGet = vi.fn().mockResolvedValue({
      data: [{ trend_name: 'الهلال', tweet_count: 5400 }, { trend_name: 'جدة' }],
    });
    mockClients(vi.fn().mockRejectedValue(new Error('403 premium required')), appGet);

    const result = await new XProvider().trends('tok:sec', creds);

    expect(appGet).toHaveBeenCalledWith('trends/by/woeid/23424938', {
      max_trends: 20,
      'trend.fields': 'trend_name,tweet_count',
    });
    expect(result).toEqual({
      source: 'location',
      trends: [{ name: 'الهلال', volume: '5400' }, { name: 'جدة' }],
    });
  });

  it('falls back when personalized trends come back empty', async () => {
    const appGet = vi.fn().mockResolvedValue({ data: [] });
    mockClients(vi.fn().mockResolvedValue({ data: [] }), appGet);

    const result = await new XProvider().trends('tok:sec', creds);

    expect(appGet).toHaveBeenCalled();
    expect(result).toEqual({ source: 'location', trends: [] });
  });
});
