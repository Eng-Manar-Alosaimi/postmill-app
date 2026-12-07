'use client';

import React, { FC, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { Button } from '@postmill-ai/react/form/button';
import { Input } from '@postmill-ai/react/form/input';
import { useToaster } from '@postmill-ai/react/toaster/toaster';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { useBrands } from '@postmill-ai/frontend/components/settings/brand/use-brands';
import {
  fmtTime,
  JobResult,
  ToolCard,
  usePostTool,
  useVideoSource,
} from './video-tools.shared';

const errorText = (t: ReturnType<typeof useT>, err: unknown) => {
  const msg = (err as Error)?.message || '';
  if (msg.includes('ai_not_configured'))
    return t('video_tools_needs_ai', 'This tool needs an AI provider. Add one in Settings › AI.');
  if (msg.includes('budget_exceeded'))
    return t('video_tools_budget', 'Your AI budget for this period is used up.');
  return `${t('video_tools_failed', 'It did not work.')} ${msg}`;
};

/** One-click render tools (silence cut, audio cleanup): pick → run → result. */
export const SingleRenderCard: FC<{
  path: string;
  title: string;
  body: string;
  action: string;
}> = ({ path, title, body, action }) => {
  const t = useT();
  const toaster = useToaster();
  const post = usePostTool();
  const [jobId, setJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { source, control } = useVideoSource(() => setJobId(null));

  const run = async () => {
    if (!source) return;
    setBusy(true);
    try {
      const r = await post<{ jobId: string }>(path, { fileId: source.fileId });
      setJobId(r.jobId);
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard title={title} body={body}>
      <div className="flex flex-wrap items-center gap-[12px]">
        {control(busy)}
        <Button onClick={run} disabled={!source || busy} loading={busy}>
          {action}
        </Button>
      </div>
      {jobId && <JobResult key={jobId} jobId={jobId} />}
    </ToolCard>
  );
};

const PLATFORMS = [
  { id: 'tiktok', labelKey: 'video_tools_fmt_tiktok', label: 'TikTok (vertical, up to 10 min)' },
  { id: 'reels', labelKey: 'video_tools_fmt_reels', label: 'Instagram Reels (vertical, up to 3 min)' },
  { id: 'shorts', labelKey: 'video_tools_fmt_shorts', label: 'YouTube Shorts (vertical, up to 3 min)' },
  { id: 'square', labelKey: 'video_tools_fmt_square', label: 'Square feed (1:1)' },
  { id: 'landscape', labelKey: 'video_tools_fmt_landscape', label: 'YouTube / landscape (16:9)' },
];

export const PlatformVersionsCard = () => {
  const t = useT();
  const toaster = useToaster();
  const post = usePostTool();
  const [selected, setSelected] = useState<string[]>(['tiktok', 'reels', 'shorts']);
  const [jobs, setJobs] = useState<{ presetId: string; jobId: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const { source, control } = useVideoSource(() => setJobs([]));

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const run = async () => {
    if (!source || !selected.length) return;
    setBusy(true);
    try {
      const r = await post<{ jobs: { presetId: string; jobId: string }[] }>('/platform-versions', {
        fileId: source.fileId,
        presetIds: selected,
      });
      setJobs(r.jobs);
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setBusy(false);
    }
  };

  const labelOf = (id: string) => {
    const p = PLATFORMS.find((x) => x.id === id)!;
    return t(p.labelKey, p.label);
  };

  return (
    <ToolCard
      title={t('platform_versions_title', 'A version for every platform')}
      body={t(
        'platform_versions_body',
        'One click makes a copy of your video in each platform’s size and length limit. The picture is cropped from the centre.'
      )}
    >
      {control(busy)}
      <div className="flex flex-wrap gap-[10px]">
        {PLATFORMS.map((p) => (
          <label
            key={p.id}
            className="flex items-center gap-[6px] text-[13px] text-textColor cursor-pointer rounded-[6px] border border-newTableBorder px-[10px] py-[6px]"
          >
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              onChange={() => toggle(p.id)}
              disabled={busy}
            />
            {t(p.labelKey, p.label)}
          </label>
        ))}
      </div>
      <div>
        <Button onClick={run} disabled={!source || !selected.length || busy} loading={busy}>
          {t('platform_versions_start', 'Make the versions')}
        </Button>
      </div>
      {jobs.length > 0 && (
        <div className="flex flex-wrap gap-[16px]">
          {jobs.map((j) => (
            <JobResult key={j.jobId} jobId={j.jobId} label={labelOf(j.presetId)} />
          ))}
        </div>
      )}
    </ToolCard>
  );
};

export const CoversCard = () => {
  const t = useT();
  const toaster = useToaster();
  const post = usePostTool();
  const [frames, setFrames] = useState<{ timeSec: number; dataUrl: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const { source, control } = useVideoSource(() => setFrames([]));

  const load = async () => {
    if (!source) return;
    setBusy(true);
    try {
      const r = await post<{ frames: { timeSec: number; dataUrl: string }[] }>('/covers', {
        fileId: source.fileId,
      });
      setFrames(r.frames);
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setBusy(false);
    }
  };

  const save = async (timeSec: number) => {
    if (!source) return;
    setSaving(timeSec);
    try {
      await post('/covers/save', { fileId: source.fileId, timeSec });
      toaster.show(t('covers_saved', 'Cover saved to your media library'), 'success');
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setSaving(null);
    }
  };

  return (
    <ToolCard
      title={t('covers_title', 'Cover pictures')}
      body={t(
        'covers_body',
        'Shows several moments from your video. Pick the one you like and it is saved as a full-size picture.'
      )}
    >
      <div className="flex flex-wrap items-center gap-[12px]">
        {control(busy)}
        <Button onClick={load} disabled={!source || busy} loading={busy}>
          {t('covers_start', 'Show moments')}
        </Button>
      </div>
      {frames.length > 0 && (
        <div className="grid grid-cols-4 mobile:grid-cols-2 gap-[10px]">
          {frames.map((f) => (
            <button
              key={f.timeSec}
              type="button"
              onClick={() => save(f.timeSec)}
              disabled={saving !== null}
              className="group relative rounded-[6px] overflow-hidden border border-newTableBorder hover:border-btnPrimary"
              title={t('covers_use', 'Use as cover')}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.dataUrl} alt={fmtTime(f.timeSec)} className="w-full block" />
              <span className="absolute bottom-0 inset-x-0 text-[11px] bg-black/60 text-white px-[6px] py-[2px] flex justify-between">
                <span>{fmtTime(f.timeSec)}</span>
                <span className="opacity-0 group-hover:opacity-100">
                  {saving === f.timeSec ? '…' : t('covers_use', 'Use as cover')}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </ToolCard>
  );
};

type Highlight = { startSec: number; endSec: number; title: string; reason: string };

export const ShortClipsCard = () => {
  const t = useT();
  const toaster = useToaster();
  const post = usePostTool();
  const [clips, setClips] = useState<Highlight[] | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [jobs, setJobs] = useState<{ startSec: number; endSec: number; jobId: string }[]>([]);
  const [busy, setBusy] = useState<'find' | 'cut' | null>(null);
  const { source, control } = useVideoSource(() => {
    setClips(null);
    setJobs([]);
  });

  const find = async () => {
    if (!source) return;
    setBusy('find');
    setJobs([]);
    try {
      const r = await post<{ clips: Highlight[] }>('/highlights', { fileId: source.fileId });
      setClips(r.clips);
      setChosen(r.clips.map((_, i) => i));
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setBusy(null);
    }
  };

  const cut = async () => {
    if (!source || !clips) return;
    setBusy('cut');
    try {
      const r = await post<{ jobs: { startSec: number; endSec: number; jobId: string }[] }>(
        '/short-clips',
        {
          fileId: source.fileId,
          clips: chosen.map((i) => ({ startSec: clips[i].startSec, endSec: clips[i].endSec })),
        }
      );
      setJobs(r.jobs);
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ToolCard
      title={t('short_clips_title', 'Long video to short clips')}
      badge={t('video_tools_uses_ai', 'Uses AI')}
      body={t(
        'short_clips_body',
        'AI listens to your video and suggests the best moments. You choose which ones to keep, and each becomes a vertical clip for TikTok, Reels and Shorts.'
      )}
    >
      <div className="flex flex-wrap items-center gap-[12px]">
        {control(!!busy)}
        <Button onClick={find} disabled={!source || !!busy} loading={busy === 'find'}>
          {busy === 'find'
            ? t('short_clips_finding', 'Listening to the video…')
            : t('short_clips_find', 'Find the best moments')}
        </Button>
      </div>
      {clips && clips.length === 0 && (
        <div className="text-[13px] text-newTableText">
          {t('short_clips_none', 'No good standalone moments were found in this video.')}
        </div>
      )}
      {clips && clips.length > 0 && (
        <div className="flex flex-col gap-[8px]">
          {clips.map((c, i) => (
            <label
              key={`${c.startSec}-${c.endSec}`}
              className="flex items-start gap-[10px] rounded-[6px] border border-newTableBorder p-[10px] cursor-pointer"
            >
              <input
                type="checkbox"
                className="mt-[3px]"
                aria-label={c.title}
                checked={chosen.includes(i)}
                onChange={() =>
                  setChosen((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))
                }
              />
              <span className="flex flex-col gap-[2px]">
                <span className="text-[13px] font-[600] text-textColor">
                  {c.title} · {fmtTime(c.startSec)}–{fmtTime(c.endSec)}
                </span>
                <span className="text-[12px] text-newTableText">{c.reason}</span>
              </span>
            </label>
          ))}
          <div>
            <Button onClick={cut} disabled={!chosen.length || !!busy} loading={busy === 'cut'}>
              {t('short_clips_cut', 'Make the clips')}
            </Button>
          </div>
        </div>
      )}
      {jobs.length > 0 && (
        <div className="flex flex-wrap gap-[16px]">
          {jobs.map((j) => (
            <JobResult
              key={j.jobId}
              jobId={j.jobId}
              label={`${fmtTime(j.startSec)}–${fmtTime(j.endSec)}`}
            />
          ))}
        </div>
      )}
    </ToolCard>
  );
};

export const BrandBannersCard = () => {
  const t = useT();
  const toaster = useToaster();
  const post = usePostTool();
  const { data: brands } = useBrands();
  const [brandId, setBrandId] = useState('');
  const [tagline, setTagline] = useState('');
  const [busy, setBusy] = useState(false);
  const [designId, setDesignId] = useState<string | null>(null);
  const selected = brandId || brands?.find((b) => b.isDefault)?.id || brands?.[0]?.id || '';

  const run = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const r = await post<{ designId: string }>('/brand-banners', {
        brandId: selected,
        ...(tagline.trim() ? { tagline: tagline.trim() } : {}),
      });
      setDesignId(r.designId);
    } catch (err) {
      toaster.show(errorText(t, err), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard
      title={t('brand_banners_title', 'Channel banners from your brand kit')}
      body={t(
        'brand_banners_body',
        'Uses your brand’s colours, font, logo and name to make banners for YouTube, X, LinkedIn and Facebook, each in the right size with the text kept where every device shows it. You can edit them in the Designer.'
      )}
    >
      {brands && brands.length === 0 ? (
        <div className="text-[13px] text-newTableText">
          {t('brand_banners_no_brand', 'You have no brand kit yet.')}{' '}
          <Link href="/brands" className="text-btnPrimary hover:underline">
            {t('brand_banners_create_brand', 'Create one')}
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-[12px]">
          <label className="flex flex-col gap-[4px] text-[12px] text-newTableText">
            {t('brand_banners_brand', 'Brand kit')}
            <select
              value={selected}
              onChange={(e) => {
                setBrandId(e.target.value);
                setDesignId(null);
              }}
              className="h-[40px] min-w-[200px] rounded-[6px] border border-newTableBorder bg-newBgColorInner px-[10px] text-[13px] text-textColor"
            >
              {brands?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <div className="min-w-[240px]">
            <Input
              name="tagline"
              label={t('brand_banners_tagline', 'Short line under the name (optional)')}
              disableForm
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={80}
            />
          </div>
          <Button onClick={run} disabled={!selected || busy} loading={busy}>
            {t('brand_banners_start', 'Make the banners')}
          </Button>
        </div>
      )}
      {designId && (
        <Link
          href={`/media/designer?designId=${designId}`}
          className="text-[13px] text-btnPrimary hover:underline"
        >
          {t('brand_banners_open', 'Open the banners in the Designer')}
        </Link>
      )}
    </ToolCard>
  );
};

type PerfRow = {
  postId: string;
  publishDate: string;
  releaseURL: string | null;
  channel: { name: string; picture: string | null; provider: string };
  metrics: Record<string, number>;
};

const PERF_METRICS = [
  { key: 'views', labelKey: 'views', label: 'Views' },
  { key: 'likes', labelKey: 'likes', label: 'Likes' },
  { key: 'comments', labelKey: 'comments', label: 'Comments' },
  { key: 'shares', labelKey: 'shares', label: 'Shares' },
];

export const PerformanceCard = () => {
  const t = useT();
  const fetch = useFetch();
  const { source, control } = useVideoSource();
  const { data, isLoading } = useSWR<{ posts: PerfRow[] }>(
    source ? `video-tools-perf-${source.fileId}` : null,
    async () =>
      (await fetch(`/media/video-tools/performance?fileId=${encodeURIComponent(source!.fileId)}`)).json()
  );
  const value = (r: PerfRow, key: string) =>
    r.metrics[key] ??
    (key === 'views' ? r.metrics.video_views ?? r.metrics.impressions : undefined);

  return (
    <ToolCard
      title={t('clip_performance_title', 'How the same clip did everywhere')}
      body={t(
        'clip_performance_body',
        'Pick a video you posted on more than one platform to compare its views and engagement side by side.'
      )}
    >
      {control()}
      {source && isLoading && (
        <div className="text-[13px] text-newTableText">{t('loading', 'Loading…')}</div>
      )}
      {source && data && data.posts.length === 0 && (
        <div className="text-[13px] text-newTableText">
          {t('clip_performance_none', 'This video has not been published from the platform yet.')}
        </div>
      )}
      {data && data.posts.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-textColor">
            <thead>
              <tr className="text-newTableText text-start">
                <th className="text-start py-[6px] pe-[12px]">{t('channel', 'Channel')}</th>
                <th className="text-start py-[6px] pe-[12px]">{t('date', 'Date')}</th>
                {PERF_METRICS.map((m) => (
                  <th key={m.key} className="text-start py-[6px] pe-[12px]">
                    {t(m.labelKey, m.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.posts.map((r) => (
                <tr key={r.postId} className="border-t border-newTableBorder">
                  <td className="py-[6px] pe-[12px]">
                    {r.releaseURL ? (
                      <a href={r.releaseURL} target="_blank" rel="noreferrer" className="hover:underline">
                        {r.channel.name}
                      </a>
                    ) : (
                      r.channel.name
                    )}
                    <span className="text-newTableText"> · {r.channel.provider}</span>
                  </td>
                  <td className="py-[6px] pe-[12px]">{new Date(r.publishDate).toLocaleDateString()}</td>
                  {PERF_METRICS.map((m) => {
                    const v = value(r, m.key);
                    return (
                      <td key={m.key} className="py-[6px] pe-[12px]">
                        {v === undefined ? '—' : v.toLocaleString()}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ToolCard>
  );
};
