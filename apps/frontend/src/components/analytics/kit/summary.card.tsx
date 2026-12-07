'use client';

// "What happened / what to do" card shared by the X dashboard (one account)
// and the analytics overview (all accounts). Rule-based findings are rendered
// through i18n; the AI narrative replaces them when the org has a provider.

import { FC } from 'react';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { ChannelAction, ChannelFinding, ChannelSummaryResponse } from '../hooks/useChannelSummary';
import { DAY_LABELS, HOUR_LABELS } from '../hooks/useBestTime';
import { ErrorState, TabSkeleton } from './states';
import { formatCompactNumber } from '../utils';

type T = ReturnType<typeof useT>;

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}%`;

const slotLabel = (t: T, day: number, hour: number) =>
  `${t(DAY_LABELS[day].key, DAY_LABELS[day].fallback)} ${t(HOUR_LABELS[hour].key, HOUR_LABELS[hour].fallback)}`;

const metricName = (t: T, metric: string) =>
  metric === 'followers'
    ? t('x_dash_followers', 'Followers')
    : metric === 'impressions'
      ? t('x_dash_impressions', 'Impressions')
      : metric === 'views'
        ? t('summary_metric_views', 'Views')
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
    case 'channel_up':
      return t('summary_channel_up', '{{name}} grew the most: {{metric}} {{change}}', {
        name: f.name,
        metric: metricName(t, f.metric),
        change: signed(f.percentageChange),
      });
    case 'channel_down':
      return t('summary_channel_down', '{{name}} dropped the most: {{metric}} {{change}}', {
        name: f.name,
        metric: metricName(t, f.metric),
        change: signed(f.percentageChange),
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
    case 'check_channel':
      return t('summary_action_check_channel', 'Look at what changed on {{name}} and post there more regularly.', {
        name: a.name,
      });
  }
}

export const SummaryCard: FC<{
  data?: ChannelSummaryResponse;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  title?: string;
}> = ({ data, loading, error, onRetry, title }) => {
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
        <h2 className="text-[16px] font-semibold">{title ?? t('x_summary_title', 'Summary')}</h2>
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
