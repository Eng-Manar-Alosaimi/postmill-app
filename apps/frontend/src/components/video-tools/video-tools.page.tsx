'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { Button } from '@postmill-ai/react/form/button';
import { useToaster } from '@postmill-ai/react/toaster/toaster';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { useMediaPicker } from '@postmill-ai/frontend/components/media-tools/use-media-picker';
import { VideoPlayer } from '@postmill-ai/frontend/components/media-tools/replicate/players/video-player';
import { useVideoToolsEnabled } from './use-video-tools';

type JobData = {
  status: string;
  result: { urls: string[] } | null;
  error: string | null;
};

const useJob = (jobId: string | null) => {
  const fetch = useFetch();
  return useSWR<JobData>(
    jobId ? `silence-cut-job-${jobId}` : null,
    async () => (await fetch(`/media/replicate/jobs/${jobId}`)).json(),
    {
      refreshInterval: (data) =>
        data && (data.status === 'completed' || data.status === 'failed') ? 0 : 4000,
    }
  );
};

const SilenceCutCard = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const [source, setSource] = useState<{ fileId: string; name?: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const { data: job } = useJob(jobId);

  const picker = useMediaPicker({
    title: t('video_tools_pick_video', 'Choose a video'),
    kinds: ['video'],
    requireFile: true,
    onSelect: (item) => {
      if (item.type !== 'video' || !item.fileId) {
        toaster.show(t('please_choose_video_clip', 'Please choose a video clip'), 'warning');
        return;
      }
      setSource({ fileId: item.fileId, name: item.name });
      setJobId(null);
    },
  });

  const working = starting || (!!jobId && job?.status !== 'completed' && job?.status !== 'failed');

  useEffect(() => {
    if (job?.status === 'completed') {
      toaster.show(t('silence_cut_done', 'Done. The new video is saved in your media library.'), 'success');
    }
  }, [job?.status, toaster, t]);

  const start = useCallback(async () => {
    if (!source) return;
    setStarting(true);
    try {
      const res = await fetch('/media/replicate/silence-cut', {
        method: 'POST',
        body: JSON.stringify({ fileId: source.fileId }),
      });
      const data = await res.json();
      if (!res.ok || !data.jobId) throw new Error(data?.message);
      setJobId(data.jobId);
    } catch {
      toaster.show(t('silence_cut_start_failed', 'Could not start. Please try again.'), 'warning');
    } finally {
      setStarting(false);
    }
  }, [source, fetch, toaster, t]);

  return (
    <div className="flex flex-col gap-[16px] rounded-[8px] border border-newTableBorder p-[20px]">
      <div className="flex flex-col gap-[4px]">
        <h2 className="text-[16px] font-[600] text-textColor">
          {t('silence_cut_title', 'Remove silent parts')}
        </h2>
        <p className="text-[13px] text-newTableText">
          {t(
            'silence_cut_body',
            'Cuts the silent gaps out of a talking video so it feels tighter. The original stays as it is, and the new version is saved to your media library.'
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-[12px]">
        <Button secondary onClick={picker.open} disabled={working}>
          {source
            ? t('video_tools_change_video', 'Change video')
            : t('video_tools_pick_video', 'Choose a video')}
        </Button>
        {source && (
          <span className="text-[13px] text-textColor truncate max-w-[320px]">
            {source.name || t('video_tools_selected_video', 'Selected video')}
          </span>
        )}
        <Button onClick={start} disabled={!source || working} loading={working}>
          {working
            ? t('silence_cut_working', 'Removing silent parts…')
            : t('silence_cut_start', 'Remove silent parts')}
        </Button>
      </div>

      {job?.status === 'failed' && (
        <p className="text-[13px] text-dangerText">
          {t('silence_cut_failed', 'It did not work.')} {job.error}
        </p>
      )}

      {job?.status === 'completed' && job.result?.urls?.[0] && (
        <div className="flex flex-col gap-[8px] max-w-[480px]">
          <VideoPlayer src={job.result.urls[0]} />
          <a
            href={job.result.urls[0]}
            download
            className="text-[13px] text-btnPrimary hover:underline"
          >
            {t('download', 'Download')}
          </a>
        </div>
      )}
      {picker.element}
    </div>
  );
};

/** /media/video-tools — the optional video section (only for workspaces that turned it on). */
export const VideoToolsPage = () => {
  const t = useT();
  const { data, isLoading } = useVideoToolsEnabled();

  if (isLoading) return null;

  return (
    <div className="flex flex-col gap-[20px] p-[20px] text-textColor">
      <div className="flex flex-col gap-[4px]">
        <h1 className="text-[20px] font-[600]">{t('video_tools_title', 'Video tools')}</h1>
        <p className="text-[13px] text-newTableText">
          {t('video_tools_subtitle', 'Quick edits for your videos before you post them.')}
        </p>
      </div>
      {data?.enabled ? (
        <SilenceCutCard />
      ) : (
        <div className="rounded-[8px] border border-newTableBorder p-[20px] text-[13px] flex flex-col gap-[8px]">
          <span>{t('video_tools_off_body', 'Video tools are turned off for this workspace.')}</span>
          <Link href="/settings/video-tools" className="text-btnPrimary hover:underline">
            {t('video_tools_turn_on_link', 'Turn them on in Settings')}
          </Link>
        </div>
      )}
    </div>
  );
};
