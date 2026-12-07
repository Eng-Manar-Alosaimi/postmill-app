// Rule-based "what happened / what to do" summary for one channel. Pure: the
// service gathers KPIs, best-time slots and the top post, this turns them into
// structured findings the frontend renders through i18n (so the always-on
// fallback is translated, unlike free text). The AI narrative, when available,
// is generated from the same output.

import { KpiItem } from './analytics.types';

// Every canonical interaction metric. Only those a provider reports are
// present, so one list serves all channels — X contributes likes, replies,
// retweets, quotes and bookmarks.
export const ENGAGEMENT_METRICS = [
  'likes',
  'comments',
  'shares',
  'replies',
  'retweets',
  'reposts',
  'quotes',
  'bookmarks',
  'saves',
];

const REACH_DROP_PCT = -10;
// A channel counts as a mover only on a real change, not noise.
const CHANNEL_MOVE_PCT = 10;
// Compared per channel, in order: the first one a channel reports with a
// previous period wins.
const CHANNEL_MOVE_METRICS = ['impressions', 'views', 'followers'];
const EXCERPT_MAX = 120;

export interface ChannelSummaryInput {
  kpis: Pick<KpiItem, 'metric' | 'total' | 'previousTotal' | 'percentageChange'>[];
  bestSlots: { day: number; hour: number; confidence?: string }[];
  topPost: { postId: string; content: string; impressions: number } | null;
  // Org-wide summary only: each channel's KPIs, to name the best and worst mover.
  channels?: { name: string; identifier: string; kpis: Pick<KpiItem, 'metric' | 'percentageChange'>[] }[];
}

export type ChannelFinding =
  | { type: 'metric_change'; metric: string; total: number; percentageChange: number | null }
  | { type: 'top_post'; postId: string; excerpt: string; impressions: number }
  | { type: 'best_time'; day: number; hour: number; confidence: string }
  | {
      type: 'channel_up' | 'channel_down';
      name: string;
      identifier: string;
      metric: string;
      percentageChange: number;
    }
  | { type: 'no_data' };

export type ChannelAction =
  | { type: 'post_at_best_time'; day: number; hour: number }
  | { type: 'collect_more_posts' }
  | { type: 'repeat_top_post'; postId: string }
  | { type: 'recover_reach' }
  | { type: 'check_channel'; name: string };

export interface ChannelEngagement {
  total: number;
  previousTotal: number | null;
  percentageChange: number | null;
  rate: number | null;
}

export interface ChannelSummaryRules {
  findings: ChannelFinding[];
  actions: ChannelAction[];
  engagement: ChannelEngagement;
}

const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

export function buildChannelSummary(input: ChannelSummaryInput): ChannelSummaryRules {
  const byMetric = new Map(input.kpis.map((k) => [k.metric, k]));
  const findings: ChannelFinding[] = [];
  const actions: ChannelAction[] = [];

  const engaged = input.kpis.filter((k) => ENGAGEMENT_METRICS.includes(k.metric));
  const total = engaged.reduce((s, k) => s + k.total, 0);
  const hasPrevious = engaged.some((k) => k.previousTotal !== null);
  const previousTotal = hasPrevious
    ? engaged.reduce((s, k) => s + (k.previousTotal ?? 0), 0)
    : null;
  const impressions = byMetric.get('impressions');
  const engagement: ChannelEngagement = {
    total,
    previousTotal,
    percentageChange: previousTotal ? round1(((total - previousTotal) / previousTotal) * 100) : null,
    rate: impressions && impressions.total > 0 ? total / impressions.total : null,
  };

  for (const metric of ['followers', 'impressions']) {
    const k = byMetric.get(metric);
    if (k) {
      findings.push({
        type: 'metric_change',
        metric,
        total: k.total,
        percentageChange: round1(k.percentageChange),
      });
    }
  }
  if (engaged.length) {
    findings.push({
      type: 'metric_change',
      metric: 'engagement',
      total,
      percentageChange: engagement.percentageChange,
    });
  }

  const movers = channelMovers(input.channels ?? []);
  const up = movers[0];
  const down = movers[movers.length - 1];
  if (up && up.percentageChange >= CHANNEL_MOVE_PCT) {
    findings.push({ type: 'channel_up', ...up });
  }
  if (down && down !== up && down.percentageChange <= -CHANNEL_MOVE_PCT) {
    findings.push({ type: 'channel_down', ...down });
    actions.push({ type: 'check_channel', name: down.name });
  }

  if (input.topPost && input.topPost.impressions > 0) {
    const content = input.topPost.content.trim();
    findings.push({
      type: 'top_post',
      postId: input.topPost.postId,
      excerpt: content.length > EXCERPT_MAX ? `${content.slice(0, EXCERPT_MAX)}…` : content,
      impressions: input.topPost.impressions,
    });
    actions.push({ type: 'repeat_top_post', postId: input.topPost.postId });
  }

  // Low-confidence slots rest on one or two posts — not advice-worthy.
  const reliable = input.bestSlots
    .filter((s) => s.confidence === 'high' || s.confidence === 'medium')
    .slice(0, 3);
  for (const s of reliable) {
    findings.push({ type: 'best_time', day: s.day, hour: s.hour, confidence: s.confidence! });
  }
  actions.unshift(
    reliable.length
      ? { type: 'post_at_best_time', day: reliable[0].day, hour: reliable[0].hour }
      : { type: 'collect_more_posts' }
  );

  const impressionsChange = impressions?.percentageChange;
  if (impressionsChange !== null && impressionsChange !== undefined && impressionsChange <= REACH_DROP_PCT) {
    actions.push({ type: 'recover_reach' });
  }

  const measured = input.kpis.some((k) => k.total > 0) || findings.some((f) => f.type === 'top_post');
  if (!measured) {
    return { findings: [{ type: 'no_data' }], actions, engagement };
  }

  return { findings, actions, engagement };
}

// Each channel's change on its first comparable metric, best first.
function channelMovers(channels: NonNullable<ChannelSummaryInput['channels']>) {
  const moves: { name: string; identifier: string; metric: string; percentageChange: number }[] = [];
  for (const c of channels) {
    for (const metric of CHANNEL_MOVE_METRICS) {
      const k = c.kpis.find((x) => x.metric === metric);
      if (k && k.percentageChange !== null) {
        moves.push({ name: c.name, identifier: c.identifier, metric, percentageChange: round1(k.percentageChange)! });
        break;
      }
    }
  }
  return moves.sort((a, b) => b.percentageChange - a.percentageChange);
}
