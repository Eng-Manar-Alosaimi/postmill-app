'use client';

import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { useCallback } from 'react';
import useSWR from 'swr';
import i18next from 'i18next';
import { createFetchError } from '../utils';
import { browserTimezone } from './useBestTime';

// Mirrors the backend ChannelSummaryResponse (analytics-insights.service.ts).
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

export interface ChannelSummaryResponse {
  findings: ChannelFinding[];
  actions: ChannelAction[];
  engagement: {
    total: number;
    previousTotal: number | null;
    percentageChange: number | null;
    rate: number | null;
  };
  ai:
    | { status: 'ok'; text: string }
    | { status: 'not_configured' | 'budget_exceeded' | 'failed' };
}

interface ChannelSummaryParams {
  integrationId: string;
  from: string;
  to: string;
}

const SWR_OPTS = { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false };

const useSummaryLoader = () => {
  const fetch = useFetch();
  return useCallback(
    async (path: string) => {
      const res = await fetch(path, { method: 'POST' });
      if (!res.ok) throw createFetchError('channel_summary_fetch_failed', 'Failed to load summary');
      return res.json() as Promise<ChannelSummaryResponse>;
    },
    [fetch]
  );
};

const summaryQuery = (from: string, to: string) =>
  new URLSearchParams({ from, to, tz: browserTimezone(), lang: i18next.resolvedLanguage || 'en' });

/**
 * Rule-based summary for one channel, plus an AI narrative when the org has a
 * provider. POST because it may spend AI budget — so it is fetched once per
 * channel/range and never revalidated in the background.
 */
export const useChannelSummary = (params: ChannelSummaryParams) => {
  const load = useSummaryLoader();
  const query = summaryQuery(params.from, params.to);
  const key = params.integrationId
    ? `/public/v1/analytics/channel/${encodeURIComponent(params.integrationId)}/summary?${query.toString()}`
    : null;

  return useSWR(key, load, SWR_OPTS);
};

/**
 * The same summary across all of the org's accounts (or the given channels),
 * naming the best and worst moving channel. Pass enabled=false to skip it.
 */
export const useOrgSummary = (params: { from: string; to: string; integrations: string[]; enabled?: boolean }) => {
  const load = useSummaryLoader();
  const query = summaryQuery(params.from, params.to);
  if (params.integrations.length) query.set('integrations', params.integrations.join(','));
  const key = params.enabled === false ? null : `/public/v1/analytics/summary?${query.toString()}`;
  return useSWR(key, load, SWR_OPTS);
};
