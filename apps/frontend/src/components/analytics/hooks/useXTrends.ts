'use client';

import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { useCallback } from 'react';
import useSWR from 'swr';
import i18next from 'i18next';
import { createFetchError } from '../utils';

// Mirrors the backend XTrendsResponse (x-trends.service.ts).
export interface XTrendsResponse {
  source: 'personalized' | 'location';
  trends: { name: string; volume?: string; category?: string }[];
  fetchedAt: string;
}

/**
 * Trends for one X account. X bills every read, so the backend caches them
 * for a few hours; here they load once per account and never revalidate in
 * the background.
 */
export const useXTrends = (integrationId: string) => {
  const fetch = useFetch();

  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) throw createFetchError('x_trends_fetch_failed', 'Failed to load trends');
      return res.json() as Promise<XTrendsResponse>;
    },
    [fetch]
  );

  const key = integrationId
    ? `/public/v1/analytics/channel/${encodeURIComponent(integrationId)}/x-trends`
    : null;

  const swr = useSWR(key, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });

  // AI tweet suggestions for one trend. POST because it spends AI budget.
  // Nothing is posted: the caller opens the composer with the chosen text.
  const suggest = useCallback(
    async (trend: string): Promise<string[]> => {
      const res = await fetch(
        `/public/v1/analytics/channel/${encodeURIComponent(integrationId)}/x-trends/suggestions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trend, lang: i18next.resolvedLanguage || 'en' }),
        }
      );
      if (!res.ok) throw createFetchError('x_trends_suggest_failed', 'Failed to write suggestions');
      return ((await res.json()) as { suggestions: string[] }).suggestions;
    },
    [fetch, integrationId]
  );

  return { ...swr, suggest };
};
