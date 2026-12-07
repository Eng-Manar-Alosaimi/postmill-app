'use client';

import { FC, useMemo, useState } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { useIntegrationList } from '@postmill-ai/frontend/components/launches/helpers/use.integration.list';
import { Integrations } from '@postmill-ai/frontend/components/launches/calendar.context';
import { PageHeader } from '@postmill-ai/frontend/components/ui/page-header';
import { OverflowTabs } from '@postmill-ai/frontend/components/ui/overflow-tabs';
import { useChannelDetail } from '../hooks/useChannelDetail';
import { usePosts } from '../hooks/usePosts';
import {
  ChannelAction,
  ChannelFinding,
  ChannelSummaryResponse,
  useChannelSummary,
} from '../hooks/useChannelSummary';
import { DAY_LABELS, HOUR_LABELS } from '../hooks/useBestTime';
import { StatTile } from '../kit/stat-tile';
import { EmptyState, ErrorState, TabSkeleton } from '../kit/states';
import { LineChart } from '../charts/line.chart';
import { XTrendsCard } from './x.trends';
import { SeriesPoint, formatCompactNumber } from '../utils';

const RANGES = [7, 30, 90] as const;

// X's canonical interaction metrics (analytics.metrics.ts) — the engagement
// series is their per-day sum, matching the backend summary's total.
const X_ENGAGEMENT_METRICS = ['likes', 'replies', 'retweets', 'quotes', 'bookmarks'];

type T = ReturnType<typeof useT>;

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}%`;

export function sumSeries(series: Record<string, SeriesPoint[]> | undefined, metrics: string[]) {
  const byDate = new Map<string, number>();
  for (const metric of metrics) {
    for (const p of series?.[metric] ?? []) {
      byDate.set(p.date, (byDate.get(p.date) ?? 0) + p.value);
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }));
}

const slotLabel = (t: T, day: number, hour: number) =>
  `${t(DAY_LABELS[day].key, DAY_LABELS[day].fallback)} ${t(HOUR_LABELS[hour].key, HOUR_LABELS[hour].fallback)}`;

const metricName = (t: T, metric: string) =>
  metric === 'followers'
    ? t('x_dash_followers', 'Followers')
    : metric === 'impressions'
      ? t('x_dash_impressions', 'Impressions')
      : t('x_dash_engagement', 'Engagement');

function findingText(t: T, f: ChannelFinding): string | null {
  switch (f.type) {
    case 'metric_change':
      return f.percentageChange === null
        ? t('x_summary_metric_total', '{{metric}}: {{total}}', {
            metric: metricName(t, f.metric),
            total: formatCompactNumber(f.total),
          })
        : t('x_summary_metric_change', '{{metric}}: {{total}} ({{change}} vs the previous period)', {
            metric: metricName(t, f.metric),
            total: formatCompactNumber(f.total),
            change: signed(f.percentageChange),
          });
    case 'top_post':
      return t('x_summary_top_post', 'Your top post reached {{impressions}} impressions: “{{excerpt}}”', {
        impressions: formatCompactNumber(f.impressions),
        excerpt: f.excerpt,
      });
    case 'no_data':
      return t('x_summary_no_data', 'No X activity was recorded in this period yet.');
    default:
      return null;
  }
}

function actionText(t: T, a: ChannelAction): string {
  switch (a.type) {
    case 'post_at_best_time':
      return t('x_action_best_time', 'Schedule your next posts around {{slot}}, your strongest time slot.', {
        slot: slotLabel(t, a.day, a.hour),
      });
    case 'collect_more_posts':
      return t(
        'x_action_collect_posts',
        'Post at a few different times this week so Postmill can learn your best posting times.'
      );
    case 'repeat_top_post':
      return t('x_action_repeat_top_post', 'Do more of what worked in your top post: the same topic or format.');
    case 'recover_reach':
      return t(
        'x_action_recover_reach',
        'Impressions dropped. Post more consistently and reply to comments to win back reach.'
      );
  }
}

const SummaryCard: FC<{ data?: ChannelSummaryResponse; loading: boolean; error: unknown; onRetry: () => void }> = ({
  data,
  loading,
  error,
  onRetry,
}) => {
  const t = useT();
  if (error) return <ErrorState message={t('x_summary_error', 'Could not load the summary.')} onRetry={onRetry} />;
  if (loading || !data) return <TabSkeleton variant="list" />;

  const happened = data.findings.map((f) => findingText(t, f)).filter(Boolean) as string[];
  const bestTimes = data.findings.filter(
    (f): f is Extract<ChannelFinding, { type: 'best_time' }> => f.type === 'best_time'
  );
  const aiUnavailable = data.ai.status === 'budget_exceeded' || data.ai.status === 'failed';

  return (
    <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px] flex flex-col gap-[16px]">
      <div className="flex items-center gap-[8px]">
        <h2 className="text-[16px] font-semibold">{t('x_summary_title', 'Summary')}</h2>
        {data.ai.status === 'ok' && (
          <span className="text-[11px] px-[8px] py-[2px] rounded-full bg-btnPrimary/15 text-btnPrimaryAccent">
            {t('x_summary_ai_badge', 'AI')}
          </span>
        )}
      </div>

      {data.ai.status === 'ok' ? (
        <div dir="auto" className="flex flex-col gap-[10px] text-[14px] leading-[22px]">
          {data.ai.text.split(/\n\s*\n/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[16px] text-[14px] leading-[22px]">
          <div>
            <h3 className="text-[13px] font-medium text-newTableText uppercase tracking-wide mb-[8px]">
              {t('x_summary_what_happened', 'What happened')}
            </h3>
            <ul className="list-disc ps-[18px] flex flex-col gap-[4px]">
              {happened.map((line, i) => (
                <li key={i} dir="auto">{line}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-[13px] font-medium text-newTableText uppercase tracking-wide mb-[8px]">
              {t('x_summary_what_to_do', 'What to do')}
            </h3>
            <ul className="list-disc ps-[18px] flex flex-col gap-[4px]">
              {data.actions.map((a, i) => (
                <li key={i}>{actionText(t, a)}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {bestTimes.length > 0 && (
        <div>
          <h3 className="text-[13px] font-medium text-newTableText uppercase tracking-wide mb-[8px]">
            {t('x_summary_best_times', 'Best times to post (your timezone)')}
          </h3>
          <div className="flex flex-wrap gap-[8px]">
            {bestTimes.map((s) => (
              <span
                key={`${s.day}-${s.hour}`}
                className="text-[13px] px-[10px] py-[4px] rounded-[8px] border border-newTableBorder"
              >
                {slotLabel(t, s.day, s.hour)}
              </span>
            ))}
          </div>
        </div>
      )}

      {aiUnavailable && (
        <p className="text-[12px] text-newTableText">
          {data.ai.status === 'budget_exceeded'
            ? t('x_summary_ai_budget', 'The AI budget is used up, so this is the automatic summary.')
            : t('x_summary_ai_failed', 'The AI summary is unavailable right now, so this is the automatic summary.')}
        </p>
      )}
    </div>
  );
};

const ChartCard: FC<{ title: string; note?: string; series: SeriesPoint[]; color: string }> = ({
  title,
  note,
  series,
  color,
}) => {
  const t = useT();
  return (
    <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[16px]">
      <h3 className="text-[14px] font-semibold">{title}</h3>
      {note && <p className="text-[12px] text-newTableText mt-[2px]">{note}</p>}
      <div className="mt-[12px]">
        {series.length ? (
          <LineChart series={series} color={color} height={220} />
        ) : (
          <p className="text-[13px] text-newTableText py-[40px] text-center">
            {t('x_dash_no_series', 'No data for this period yet.')}
          </p>
        )}
      </div>
    </div>
  );
};

export const XDashboard: FC = () => {
  const t = useT();
  const { data: integrationsData, isLoading: integrationsLoading } = useIntegrationList();
  const accounts = useMemo(
    () =>
      (Array.isArray(integrationsData) ? (integrationsData as Integrations[]) : []).filter(
        (i) => i.identifier === 'x' && !i.disabled
      ),
    [integrationsData]
  );
  const [selectedId, setSelectedId] = useState('');
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const account = accounts.find((a) => a.id === selectedId) ?? accounts[0];
  const integrationId = account?.id ?? '';

  const to = dayjs().format('YYYY-MM-DD');
  const from = dayjs().subtract(days, 'day').format('YYYY-MM-DD');

  const detail = useChannelDetail({ integrationId, from, to, compare: true });
  const summary = useChannelSummary({ integrationId, from, to });
  const posts = usePosts(
    integrationId
      ? { from, to, integrations: [integrationId], sort: 'impressions', dir: 'desc', page: 1, limit: 5 }
      : undefined
  );

  const kpi = (metric: string) => detail.data?.kpis.find((k) => k.metric === metric);
  const engagementSeries = useMemo(
    () => sumSeries(detail.data?.series, X_ENGAGEMENT_METRICS),
    [detail.data]
  );

  if (integrationsLoading) return <TabSkeleton variant="cards" />;

  if (!account) {
    return (
      <EmptyState
        title={t('x_dash_empty_title', 'No X account connected')}
        description={t('x_dash_empty_desc', 'Connect your X account to see followers, impressions and engagement over time.')}
        action={
          <Link
            href="/settings/channels"
            className="inline-flex items-center px-[16px] py-[8px] bg-btnPrimary text-white text-[13px] font-[500] rounded-[8px] hover:opacity-90 transition-opacity"
          >
            {t('analytics_connect_channels', 'Connect channels')}
          </Link>
        }
      />
    );
  }

  const engagement = summary.data?.engagement;

  return (
    <div className="p-[24px] mobile:p-[16px] flex flex-col gap-[16px]">
      <PageHeader
        title={t('x_dash_title', 'X analytics')}
        description={account.name}
        action={
          accounts.length > 1 && (
            <select
              value={account.id}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label={t('x_dash_account', 'X account')}
              className="px-[10px] py-[7px] bg-newBgColor border border-newTableBorder rounded-[8px] text-[13px] outline-hidden focus-visible:ring-2 focus-visible:ring-designerAccent/60"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )
        }
      />

      <OverflowTabs
        items={RANGES.map((r) => ({ key: String(r), label: t('x_dash_range_days', 'Last {{count}} days', { count: r }) }))}
        activeKey={String(days)}
        onSelect={(k) => setDays(Number(k) as (typeof RANGES)[number])}
        variant="pill"
        semantics="toolbar"
        ariaLabel={t('x_dash_range', 'Date range')}
      />

      {detail.error ? (
        <ErrorState message={t('x_dash_error', 'Could not load X analytics.')} onRetry={() => detail.mutate()} />
      ) : !detail.data ? (
        <TabSkeleton variant="cards" />
      ) : (
        <>
          <div className="grid grid-cols-4 tablet:grid-cols-2 xs:grid-cols-1 gap-[12px]">
            {kpi('followers') ? (
              <StatTile kpi={kpi('followers')} accent="var(--chart-1)" />
            ) : (
              <StatTile label={t('x_dash_followers', 'Followers')} value="—" />
            )}
            {kpi('impressions') ? (
              <StatTile kpi={kpi('impressions')} accent="var(--chart-2)" />
            ) : (
              <StatTile label={t('x_dash_impressions', 'Impressions')} value="—" />
            )}
            <StatTile
              label={t('x_dash_engagement', 'Engagement')}
              value={engagement ? formatCompactNumber(engagement.total) : '—'}
              accent="var(--chart-3)"
            />
            <StatTile
              label={t('x_dash_engagement_rate', 'Engagement rate')}
              value={engagement?.rate != null ? `${(engagement.rate * 100).toFixed(1)}%` : '—'}
              accent="var(--chart-4)"
            />
          </div>

          <div className="grid grid-cols-3 tablet:grid-cols-1 gap-[12px]">
            <ChartCard
              title={t('x_dash_followers', 'Followers')}
              note={t('x_dash_followers_note', 'X does not share follower history; tracking starts from your first daily sync.')}
              series={detail.data.series?.followers ?? []}
              color="var(--chart-1)"
            />
            <ChartCard
              title={t('x_dash_impressions', 'Impressions')}
              note={t('x_dash_by_publish_day', 'By the day each post was published.')}
              series={detail.data.series?.impressions ?? []}
              color="var(--chart-2)"
            />
            <ChartCard
              title={t('x_dash_engagement', 'Engagement')}
              note={t('x_dash_engagement_note', 'Likes, replies, reposts, quotes and bookmarks.')}
              series={engagementSeries}
              color="var(--chart-3)"
            />
          </div>
        </>
      )}

      <SummaryCard
        data={summary.data}
        loading={summary.isLoading}
        error={summary.error}
        onRetry={() => summary.mutate()}
      />

      <XTrendsCard integrationId={integrationId} />

      <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px]">
        <h2 className="text-[16px] font-semibold mb-[12px]">{t('x_dash_top_posts', 'Top posts')}</h2>
        {posts.error ? (
          <ErrorState onRetry={() => posts.mutate()} />
        ) : !posts.data ? (
          <TabSkeleton variant="list" />
        ) : posts.data.posts.length === 0 ? (
          <p className="text-[13px] text-newTableText">
            {t('x_dash_no_posts', 'No posts published from Postmill in this period.')}
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-newTableBorder">
            {posts.data.posts.map((p) => (
              <li key={p.postId} className="py-[10px] flex items-start justify-between gap-[16px]">
                <div className="min-w-0">
                  <p dir="auto" className="text-[14px] line-clamp-2">{p.content}</p>
                  <p className="text-[12px] text-newTableText mt-[2px]">
                    {dayjs(p.publishedAt).format('MMM D, YYYY')}
                  </p>
                </div>
                <div className="shrink-0 text-end text-[13px] tabular-nums">
                  <div>
                    {t('x_dash_post_impressions', '{{value}} impressions', {
                      value: formatCompactNumber(p.metrics.impressions ?? 0),
                    })}
                  </div>
                  <div className="text-newTableText">
                    {t('x_dash_post_likes', '{{value}} likes', {
                      value: formatCompactNumber(p.metrics.likes ?? 0),
                    })}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
