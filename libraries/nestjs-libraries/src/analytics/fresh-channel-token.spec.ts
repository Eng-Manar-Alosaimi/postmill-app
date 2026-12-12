import { describe, it, expect, vi } from 'vitest';
import { refreshIfExpiring } from './fresh-channel-token';

const row = (expiresInMs: number | null, refreshToken: string | null = 'r') => ({
  token: 'old',
  refreshToken,
  tokenExpiration: expiresInMs === null ? null : new Date(Date.now() + expiresInMs),
});

describe('refreshIfExpiring', () => {
  it('refreshes an expired token and uses the new one', async () => {
    const refresher = { refresh: vi.fn().mockResolvedValue({ accessToken: 'new' }) };
    const out = await refreshIfExpiring(row(-1000), refresher as any);
    expect(refresher.refresh).toHaveBeenCalled();
    expect(out.token).toBe('new');
  });

  it('leaves a token that is still valid alone', async () => {
    const refresher = { refresh: vi.fn() };
    const out = await refreshIfExpiring(row(3_600_000), refresher as any);
    expect(refresher.refresh).not.toHaveBeenCalled();
    expect(out.token).toBe('old');
  });

  it('skips channels that cannot refresh, and keeps the token when refresh fails', async () => {
    const refresher = { refresh: vi.fn().mockResolvedValue(false) };
    expect((await refreshIfExpiring(row(-1000, null), refresher as any)).token).toBe('old');
    expect((await refreshIfExpiring(row(null), refresher as any)).token).toBe('old');
    expect((await refreshIfExpiring(row(-1000), refresher as any)).token).toBe('old');
  });
});
