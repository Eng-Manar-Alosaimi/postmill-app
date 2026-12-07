'use client';

import React, { FC, ReactNode, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { Button } from '@postmill-ai/react/form/button';
import { useToaster } from '@postmill-ai/react/toaster/toaster';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { useMediaPicker } from '@postmill-ai/frontend/components/media-tools/use-media-picker';
import { VideoPlayer } from '@postmill-ai/frontend/components/media-tools/replicate/players/video-player';

export interface PickedVideo {
  fileId: string;
  name?: string;
}

/** A tool card: title, one-line explanation, body. */
export const ToolCard: FC<{ title: string; body: string; badge?: string; children: ReactNode }> = ({
  title,
  body,
  badge,
  children,
}) => (
  <section className="flex flex-col gap-[14px] rounded-[8px] border border-newTableBorder p-[20px]">
    <div className="flex flex-col gap-[4px]">
      <div className="flex items-center gap-[8px]">
        <h2 className="text-[16px] font-[600] text-textColor">{title}</h2>
        {badge && (
          <span className="text-[11px] rounded-[4px] px-[6px] py-[2px] bg-newColColor text-newTableText">
            {badge}
          </span>
        )}
      </div>
      <p className="text-[13px] text-newTableText">{body}</p>
    </div>
    {children}
  </section>
);

/** Pick one media-library video; renders the button + chosen name + picker. */
export const useVideoSource = (onChange?: () => void) => {
  const t = useT();
  const toaster = useToaster();
  const [source, setSource] = useState<PickedVideo | null>(null);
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
      onChange?.();
    },
  });
  const control = (disabled?: boolean) => (
    <div className="flex flex-wrap items-center gap-[12px]">
      <Button secondary onClick={picker.open} disabled={disabled}>
        {source
          ? t('video_tools_change_video', 'Change video')
          : t('video_tools_pick_video', 'Choose a video')}
      </Button>
      {source && (
        <span className="text-[13px] text-textColor truncate max-w-[320px]">
          {source.name || t('video_tools_selected_video', 'Selected video')}
        </span>
      )}
      {picker.element}
    </div>
  );
  return { source, control };
};

type JobData = { status: string; result: { urls: string[] } | null; error: string | null };

const isDone = (s?: string) => s === 'completed' || s === 'failed';

/** Poll one render job and show its state, then the finished video. */
export const JobResult: FC<{ jobId: string; label?: string }> = ({ jobId, label }) => {
  const t = useT();
  const fetch = useFetch();
  const { data } = useSWR<JobData>(
    `video-tool-job-${jobId}`,
    async () => (await fetch(`/media/replicate/jobs/${jobId}`)).json(),
    { refreshInterval: (d) => (d && isDone(d.status) ? 0 : 4000) }
  );
  const url = data?.result?.urls?.[0];
  return (
    <div className="flex flex-col gap-[6px] min-w-[200px] max-w-[320px]">
      {label && <div className="text-[13px] font-[600] text-textColor">{label}</div>}
      {!isDone(data?.status) && (
        <div className="text-[13px] text-newTableText">{t('video_tools_working', 'Working on it…')}</div>
      )}
      {data?.status === 'failed' && (
        <div className="text-[13px] text-dangerText">
          {t('video_tools_failed', 'It did not work.')} {data.error}
        </div>
      )}
      {data?.status === 'completed' && url && (
        <>
          <VideoPlayer src={url} />
          <div className="flex items-center gap-[10px] text-[12px]">
            <span className="text-newTableText">{t('video_tools_saved', 'Saved to your media library')}</span>
            <a href={url} download className="text-btnPrimary hover:underline">
              {t('download', 'Download')}
            </a>
          </div>
        </>
      )}
    </div>
  );
};

/** POST JSON to a video-tools route; returns parsed body or throws with its message. */
export const usePostTool = () => {
  const fetch = useFetch();
  return async <T,>(path: string, body: unknown): Promise<T> => {
    const res = await fetch(`/media/video-tools${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || String(res.status));
    return data as T;
  };
};

export const fmtTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};
