import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { XDashboard, sumSeries } from './x.dashboard';
import type { ChannelSummaryResponse } from '../hooks/useChannelSummary';

const integrations = vi.fn();
const channelDetail = vi.fn();
const channelSummary = vi.fn();
const posts = vi.fn();

vi.mock('@postmill-ai/frontend/components/launches/helpers/use.integration.list', () => ({
  useIntegrationList: () => integrations(),
}));
vi.mock('../hooks/useChannelDetail', () => ({
  useChannelDetail: (p: unknown) => channelDetail(p),
}));
vi.mock('../hooks/useChannelSummary', () => ({
  useChannelSummary: (p: unknown) => channelSummary(p),
}));
vi.mock('../hooks/usePosts', () => ({
  usePosts: (p: unknown) => posts(p),
}));
// The trends card has its own spec.
vi.mock('./x.trends', () => ({
  XTrendsCard: ({ integrationId }: { integrationId: string }) => <div data-testid="x-trends">{integrationId}</div>,
}));
// Chart.js needs a real canvas; the chart itself is covered by its own spec.
vi.mock('../charts/line.chart', () => ({
  LineChart: () => <div data-testid="line-chart" />,
}));

const xAccount = { id: 'x1', name: 'Manar on X', identifier: 'x', picture: '', disabled: false };

const summary = (over: Partial<ChannelSummaryResponse> = {}): ChannelSummaryResponse => ({
  findings: [
    { type: 'metric_change', metric: 'impressions', total: 800, percentageChange: -20 },
    { type: 'best_time', day: 2, hour: 14, confidence: 'high' },
  ],
  actions: [{ type: 'collect_more_posts' }, { type: 'recover_reach' }],
  engagement: { total: 40, previousTotal: 20, percentageChange: 100, rate: 0.05 },
  ai: { status: 'not_configured' },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  integrations.mockReturnValue({ data: [xAccount], isLoading: false });
  channelDetail.mockReturnValue({ data: { kpis: [], series: {}, topPosts: [] }, mutate: vi.fn() });
  channelSummary.mockReturnValue({ data: summary(), isLoading: false, mutate: vi.fn() });
  posts.mockReturnValue({ data: { posts: [], total: 0 }, mutate: vi.fn() });
});

describe('XDashboard', () => {
  it('asks to connect X when no X account exists', () => {
    integrations.mockReturnValue({
      data: [{ ...xAccount, id: 'li', identifier: 'linkedin' }],
      isLoading: false,
    });
    render(<XDashboard />);
    expect(screen.getByText('No X account connected')).toBeTruthy();
    expect(channelSummary).toHaveBeenCalledWith(expect.objectContaining({ integrationId: '' }));
  });

  it('scopes every query to the first enabled X account', () => {
    integrations.mockReturnValue({
      data: [{ ...xAccount, id: 'old', disabled: true }, xAccount],
      isLoading: false,
    });
    render(<XDashboard />);
    expect(channelDetail).toHaveBeenCalledWith(expect.objectContaining({ integrationId: 'x1' }));
    expect(channelSummary).toHaveBeenCalledWith(expect.objectContaining({ integrationId: 'x1' }));
    expect(posts).toHaveBeenCalledWith(
      expect.objectContaining({ integrations: ['x1'], sort: 'impressions', dir: 'desc' })
    );
    expect(screen.getByTestId('x-trends').textContent).toBe('x1');
  });

  it('shows the rule-based summary and best times when AI is not configured', () => {
    render(<XDashboard />);
    expect(screen.getByText('What happened')).toBeTruthy();
    expect(
      screen.getByText(/Post at a few different times this week/)
    ).toBeTruthy();
    expect(screen.getByText(/Impressions dropped/)).toBeTruthy();
    expect(screen.getByText('Tue 2p')).toBeTruthy();
    expect(screen.queryByText(/automatic summary/)).toBeNull();
  });

  it('shows the AI narrative instead of the rule lists when AI succeeded', () => {
    channelSummary.mockReturnValue({
      data: summary({ ai: { status: 'ok', text: 'Reach fell this month.\n\nPost on Tuesdays.' } }),
      isLoading: false,
      mutate: vi.fn(),
    });
    render(<XDashboard />);
    expect(screen.getByText('Reach fell this month.')).toBeTruthy();
    expect(screen.getByText('Post on Tuesdays.')).toBeTruthy();
    expect(screen.queryByText('What happened')).toBeNull();
    // Best times stay visible next to the AI text.
    expect(screen.getByText('Tue 2p')).toBeTruthy();
  });

  it('explains the fallback when the AI budget is used up', () => {
    channelSummary.mockReturnValue({
      data: summary({ ai: { status: 'budget_exceeded' } }),
      isLoading: false,
      mutate: vi.fn(),
    });
    render(<XDashboard />);
    expect(screen.getByText(/AI budget is used up/)).toBeTruthy();
    expect(screen.getByText('What to do')).toBeTruthy();
  });
});

describe('sumSeries', () => {
  it('adds the chosen metrics per day, sorted by date', () => {
    expect(
      sumSeries(
        {
          likes: [{ date: '2026-12-02', value: 3 }, { date: '2026-12-01', value: 1 }],
          replies: [{ date: '2026-12-01', value: 2 }],
          impressions: [{ date: '2026-12-01', value: 999 }],
        },
        ['likes', 'replies']
      )
    ).toEqual([
      { date: '2026-12-01', value: 3 },
      { date: '2026-12-02', value: 3 },
    ]);
  });
});
