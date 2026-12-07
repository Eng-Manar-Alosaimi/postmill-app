'use client';

import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { useCallback } from 'react';
import useSWR from 'swr';
import { createFetchError } from '../utils';

// Mirrors the backend DiscordInsightsService responses.
export interface DiscordMember {
  id: string;
  name: string;
  avatar?: string;
  messages: number;
}

export interface DiscordRole {
  id: string;
  name: string;
}

const SWR_OPTS = { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false };

/**
 * One Discord server: most active members (cached by the backend, since it
 * reads channel history), assignable roles, and moderation actions.
 */
export const useDiscordServer = (integrationId: string, days: 7 | 30) => {
  const fetch = useFetch();
  const base = `/public/v1/analytics/channel/${encodeURIComponent(integrationId)}/discord`;

  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) throw createFetchError('discord_fetch_failed', 'Failed to load Discord data');
      return res.json();
    },
    [fetch]
  );

  const members = useSWR<{ members: DiscordMember[]; fetchedAt: string }>(
    integrationId ? `${base}/top-members?days=${days}` : null,
    load,
    SWR_OPTS
  );
  const roles = useSWR<{ roles: DiscordRole[] }>(integrationId ? `${base}/roles` : null, load, SWR_OPTS);

  const act = useCallback(
    async (path: string, method: 'POST' | 'PUT' | 'DELETE') => {
      const res = await fetch(`${base}${path}`, { method });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw createFetchError('discord_action_failed', body.message || 'Discord action failed');
      }
    },
    [fetch, base]
  );

  const kick = useCallback(
    (userId: string) => act(`/members/${encodeURIComponent(userId)}/kick`, 'POST'),
    [act]
  );
  const setRole = useCallback(
    (userId: string, roleId: string, add: boolean) =>
      act(`/members/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}`, add ? 'PUT' : 'DELETE'),
    [act]
  );

  return { members, roles, kick, setRole };
};
