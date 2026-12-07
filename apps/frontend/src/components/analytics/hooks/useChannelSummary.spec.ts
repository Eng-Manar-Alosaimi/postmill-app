import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const mockFetchFn = vi.fn();
vi.mock('@postmill-ai/helpers/utils/custom.fetch', () => ({
  useFetch: () => mockFetchFn,
}));
vi.mock('swr', () => ({ default: vi.fn() }));

import useSWR from 'swr';
import { useChannelSummary } from './useChannelSummary';

const mockUseSWR = vi.mocked(useSWR);
const params = { integrationId: 'x1', from: '2026-11-07', to: '2026-12-07' };

describe('useChannelSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSWR.mockReturnValue({ data: undefined, error: undefined, isLoading: false } as any);
  });

  it('keys by channel and range, and sends the timezone and UI language', () => {
    renderHook(() => useChannelSummary(params));
    const key = mockUseSWR.mock.calls[0][0] as string;
    expect(key).toContain('/public/v1/analytics/channel/x1/summary?');
    expect(key).toContain('from=2026-11-07');
    expect(key).toContain('to=2026-12-07');
    expect(key).toContain('tz=');
    expect(key).toContain('lang=');
  });

  it('does not fetch without a channel', () => {
    renderHook(() => useChannelSummary({ ...params, integrationId: '' }));
    expect(mockUseSWR.mock.calls[0][0]).toBeNull();
  });

  it('never revalidates in the background (each fetch may spend AI budget)', () => {
    renderHook(() => useChannelSummary(params));
    expect(mockUseSWR.mock.calls[0][2]).toMatchObject({
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
    });
  });

  it('POSTs and throws on failure', async () => {
    renderHook(() => useChannelSummary(params));
    const load = mockUseSWR.mock.calls[0][1] as (p: string) => Promise<unknown>;

    mockFetchFn.mockResolvedValueOnce({ ok: true, json: async () => ({ findings: [] }) });
    expect(await load('/path')).toEqual({ findings: [] });
    expect(mockFetchFn).toHaveBeenCalledWith('/path', { method: 'POST' });

    mockFetchFn.mockResolvedValueOnce({ ok: false });
    await expect(load('/path')).rejects.toBeTruthy();
  });
});
