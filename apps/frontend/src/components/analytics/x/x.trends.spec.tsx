import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { XTrendsCard } from './x.trends';

const xTrends = vi.fn();
const push = vi.fn();

vi.mock('../hooks/useXTrends', () => ({
  useXTrends: (id: string) => xTrends(id),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

const suggest = vi.fn();
const data = {
  source: 'location' as const,
  trends: [{ name: '#الرياض', volume: '5400' }, { name: 'Jeddah', volume: '12K posts' }],
  fetchedAt: '2026-12-07T10:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  xTrends.mockReturnValue({ data, suggest, mutate: vi.fn() });
});

describe('XTrendsCard', () => {
  it('lists the trends with their volume and says where they come from', () => {
    render(<XTrendsCard integrationId="x1" />);
    expect(xTrends).toHaveBeenCalledWith('x1');
    expect(screen.getByText(/Trends in Saudi Arabia/)).toBeTruthy();
    expect(screen.getByText('#الرياض')).toBeTruthy();
    expect(screen.getByText('5.4K')).toBeTruthy();
    expect(screen.getByText('12K posts')).toBeTruthy();
  });

  it('suggests tweets for a picked trend and opens the composer only on "Use this tweet"', async () => {
    suggest.mockResolvedValue(['First idea', 'Second idea']);
    render(<XTrendsCard integrationId="x1" />);

    fireEvent.click(screen.getByText('Jeddah'));
    expect(suggest).toHaveBeenCalledWith('Jeddah');
    await waitFor(() => expect(screen.getByText('First idea')).toBeTruthy());
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByText('Use this tweet')[1]);
    const url = new URL(push.mock.calls[0][0], 'http://x');
    expect(url.pathname).toBe('/posts/post');
    expect(url.searchParams.get('channel')).toBe('x1');
    expect(decodeURIComponent(url.searchParams.get('content')!)).toBe('Second idea');
  });

  it('shows a retryable error when suggestions fail', async () => {
    suggest.mockRejectedValue(new Error('no ai'));
    render(<XTrendsCard integrationId="x1" />);

    fireEvent.click(screen.getByText('Jeddah'));
    await waitFor(() => expect(screen.getByText(/Could not write suggestions/)).toBeTruthy());
  });

  it('shows an error state when trends cannot load', () => {
    xTrends.mockReturnValue({ error: new Error('x'), suggest, mutate: vi.fn() });
    render(<XTrendsCard integrationId="x1" />);
    expect(screen.getByText('Could not load trends from X.')).toBeTruthy();
  });
});
