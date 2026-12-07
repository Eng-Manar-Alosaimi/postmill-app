'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';

export const VIDEO_TOOLS_HREF = '/media/video-tools';

/** SWR key shared by the settings toggle, the media rail link and the tools page. */
export const VIDEO_TOOLS_KEY = 'video-tools-enabled';

/** Whether this workspace turned on the optional video tools section. */
export const useVideoToolsEnabled = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const res = await fetch('/settings/video-tools');
    if (!res.ok) return { enabled: false };
    return (await res.json()) as { enabled: boolean };
  }, [fetch]);
  return useSWR<{ enabled: boolean }>(VIDEO_TOOLS_KEY, load, {
    revalidateOnFocus: false,
  });
};
