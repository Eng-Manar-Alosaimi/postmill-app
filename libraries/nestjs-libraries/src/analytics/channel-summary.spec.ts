import { describe, it, expect } from 'vitest';
import { buildChannelSummary, ChannelSummaryInput } from './channel-summary';

const kpi = (metric: string, total: number, previousTotal: number | null) => ({
  metric,
  label: metric,
  format: 'count',
  total,
  previousTotal,
  percentageChange:
    previousTotal ? ((total - previousTotal) / previousTotal) * 100 : null,
  sparkline: [],
});

const base: ChannelSummaryInput = {
  kpis: [
    kpi('followers', 1100, 1000),
    kpi('impressions', 8000, 10000),
    kpi('likes', 300, 200),
    kpi('replies', 40, 20),
    kpi('retweets', 50, 30),
    kpi('quotes', 5, 0),
    kpi('bookmarks', 5, 0),
  ],
  bestSlots: [
    { day: 2, hour: 14, avgEngagement: 90, postCount: 8, confidence: 'high' },
    { day: 4, hour: 9, avgEngagement: 70, postCount: 4, confidence: 'medium' },
    { day: 6, hour: 20, avgEngagement: 99, postCount: 1, confidence: 'low' },
  ],
  topPost: { postId: 'p1', content: 'A thread about launches', impressions: 4000 },
};

describe('buildChannelSummary', () => {
  it('reports follower, impression and engagement changes', () => {
    const { findings, engagement } = buildChannelSummary(base);

    expect(findings).toContainEqual({
      type: 'metric_change', metric: 'followers', total: 1100, percentageChange: 10,
    });
    expect(findings).toContainEqual({
      type: 'metric_change', metric: 'impressions', total: 8000, percentageChange: -20,
    });
    // X engagement counts every interaction type, not just likes.
    expect(engagement.total).toBe(400);
    expect(engagement.previousTotal).toBe(250);
    expect(engagement.rate).toBeCloseTo(400 / 8000);
    expect(findings).toContainEqual({
      type: 'metric_change', metric: 'engagement', total: 400, percentageChange: 60,
    });
  });

  it('lists only medium/high-confidence best times and suggests the top one', () => {
    const { findings, actions } = buildChannelSummary(base);

    const times = findings.filter((f) => f.type === 'best_time');
    expect(times).toEqual([
      { type: 'best_time', day: 2, hour: 14, confidence: 'high' },
      { type: 'best_time', day: 4, hour: 9, confidence: 'medium' },
    ]);
    expect(actions).toContainEqual({ type: 'post_at_best_time', day: 2, hour: 14 });
  });

  it('asks for more posts when no best time is reliable yet', () => {
    const { actions } = buildChannelSummary({
      ...base,
      bestSlots: [{ day: 1, hour: 1, avgEngagement: 5, postCount: 1, confidence: 'low' }],
    });
    expect(actions).toContainEqual({ type: 'collect_more_posts' });
    expect(actions.some((a) => a.type === 'post_at_best_time')).toBe(false);
  });

  it('names the top post and suggests repeating it', () => {
    const { findings, actions } = buildChannelSummary(base);
    expect(findings).toContainEqual({
      type: 'top_post', postId: 'p1', excerpt: 'A thread about launches', impressions: 4000,
    });
    expect(actions).toContainEqual({ type: 'repeat_top_post', postId: 'p1' });
  });

  it('suggests recovering reach when impressions fell by 10% or more', () => {
    expect(buildChannelSummary(base).actions).toContainEqual({ type: 'recover_reach' });
    const steady = buildChannelSummary({
      ...base,
      kpis: base.kpis.map((k) => (k.metric === 'impressions' ? kpi('impressions', 9500, 10000) : k)),
    });
    expect(steady.actions.some((a) => a.type === 'recover_reach')).toBe(false);
  });

  it('reports no_data when nothing was measured', () => {
    const result = buildChannelSummary({ kpis: [], bestSlots: [], topPost: null });
    expect(result.findings).toEqual([{ type: 'no_data' }]);
    expect(result.engagement).toEqual({
      total: 0, previousTotal: null, percentageChange: null, rate: null,
    });
  });

  it('truncates long top-post excerpts', () => {
    const { findings } = buildChannelSummary({
      ...base,
      topPost: { postId: 'p2', content: 'x'.repeat(300), impressions: 10 },
    });
    const top = findings.find((f) => f.type === 'top_post') as { excerpt: string };
    expect(top.excerpt.length).toBeLessThanOrEqual(121);
  });

  it('names the best and worst channel across accounts', () => {
    const { findings, actions } = buildChannelSummary({
      ...base,
      channels: [
        { name: 'My X', identifier: 'x', kpis: [{ metric: 'impressions', percentageChange: 40 }] },
        { name: 'My server', identifier: 'discord', kpis: [{ metric: 'followers', percentageChange: 2 }] },
        { name: 'My page', identifier: 'linkedin', kpis: [{ metric: 'impressions', percentageChange: -25.04 }] },
      ],
    });
    expect(findings).toContainEqual({
      type: 'channel_up', name: 'My X', identifier: 'x', metric: 'impressions', percentageChange: 40,
    });
    expect(findings).toContainEqual({
      type: 'channel_down', name: 'My page', identifier: 'linkedin', metric: 'impressions', percentageChange: -25,
    });
    expect(actions).toContainEqual({ type: 'check_channel', name: 'My page' });
  });

  it('ignores small channel changes and channels without a previous period', () => {
    const { findings, actions } = buildChannelSummary({
      ...base,
      channels: [
        { name: 'A', identifier: 'x', kpis: [{ metric: 'impressions', percentageChange: 5 }] },
        { name: 'B', identifier: 'x', kpis: [{ metric: 'impressions', percentageChange: null }] },
      ],
    });
    expect(findings.some((f) => f.type === 'channel_up' || f.type === 'channel_down')).toBe(false);
    expect(actions.some((a) => a.type === 'check_channel')).toBe(false);
  });
});
