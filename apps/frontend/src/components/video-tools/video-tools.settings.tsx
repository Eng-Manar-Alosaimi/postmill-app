'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { Slider } from '@postmill-ai/react/form/slider';
import { useToaster } from '@postmill-ai/react/toaster/toaster';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { usePermissions } from '@postmill-ai/frontend/components/layout/use-permissions';
import { useVideoToolsEnabled, VIDEO_TOOLS_HREF } from './use-video-tools';

/** Settings › Video tools: the opt-in switch for the optional video section. */
export const VideoToolsSettings = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const permissions = usePermissions();
  const { data, mutate } = useVideoToolsEnabled();
  const [saving, setSaving] = useState(false);
  const enabled = data?.enabled ?? false;
  const canEdit = !permissions.isLoaded || permissions.hasPermission('organization', 'update');

  const toggle = useCallback(
    async (value: 'on' | 'off') => {
      if (saving || !canEdit) return;
      setSaving(true);
      try {
        const res = await fetch('/settings/video-tools', {
          method: 'POST',
          body: JSON.stringify({ enabled: value === 'on' }),
        });
        if (!res.ok) throw new Error();
        await mutate(await res.json(), { revalidate: false });
        toaster.show(
          value === 'on'
            ? t('video_tools_turned_on', 'Video tools are on')
            : t('video_tools_turned_off', 'Video tools are off'),
          'success'
        );
      } catch {
        toaster.show(t('video_tools_save_failed', 'Could not save. Please try again.'), 'warning');
      } finally {
        setSaving(false);
      }
    },
    [saving, canEdit, fetch, mutate, toaster, t]
  );

  return (
    <div className="flex flex-col gap-[16px] max-w-[640px]">
      <div className="flex items-start justify-between gap-[16px] rounded-[8px] border border-newTableBorder p-[16px]">
        <div className="flex flex-col gap-[6px]">
          <div className="text-[15px] font-[600] text-textColor">
            {t('video_tools_toggle_title', 'Turn on video tools')}
          </div>
          <div className="text-[13px] text-newTableText">
            {t(
              'video_tools_toggle_body',
              'Adds a Video tools section to Media. Start with removing the silent parts from a talking video. Off by default, so it only shows for teams that want it.'
            )}
          </div>
          {!canEdit && (
            <div className="text-[12px] text-newTableText">
              {t('video_tools_admin_only', 'Only workspace admins can change this.')}
            </div>
          )}
        </div>
        <div className={saving || !canEdit ? 'opacity-50 pointer-events-none' : ''}>
          <Slider value={enabled ? 'on' : 'off'} fill onChange={toggle} />
        </div>
      </div>
      {enabled && (
        <Link href={VIDEO_TOOLS_HREF} className="text-[13px] text-btnPrimary hover:underline">
          {t('video_tools_open', 'Open video tools')}
        </Link>
      )}
    </div>
  );
};
