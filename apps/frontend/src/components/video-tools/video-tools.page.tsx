'use client';

import React from 'react';
import Link from 'next/link';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { useVideoToolsEnabled } from './use-video-tools';
import {
  BrandBannersCard,
  CoversCard,
  PerformanceCard,
  PlatformVersionsCard,
  ShortClipsCard,
  SingleRenderCard,
} from './video-tools.cards';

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
        <div className="flex flex-col gap-[16px]">
          <PlatformVersionsCard />
          <SingleRenderCard
            path="/silence-cut"
            title={t('silence_cut_title', 'Remove silent parts')}
            body={t(
              'silence_cut_body',
              'Cuts the silent gaps out of a talking video so it feels tighter. The original stays as it is, and the new version is saved to your media library.'
            )}
            action={t('silence_cut_start', 'Remove silent parts')}
          />
          <SingleRenderCard
            path="/audio-cleanup"
            title={t('audio_cleanup_title', 'Clean up the sound')}
            body={t(
              'audio_cleanup_body',
              'Reduces background noise and evens out the volume so your voice is clear on every phone. The picture is not touched.'
            )}
            action={t('audio_cleanup_start', 'Clean up the sound')}
          />
          <CoversCard />
          <ShortClipsCard />
          <BrandBannersCard />
          <PerformanceCard />
        </div>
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
