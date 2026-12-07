'use client';

import { FC, useState } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { Button } from '@postmill-ai/react/form/button';
import { useXTrends } from '../hooks/useXTrends';
import { ErrorState, TabSkeleton } from '../kit/states';
import { formatCompactNumber } from '../utils';

// Trends agent: what is trending for the account, and AI tweet suggestions
// for a chosen trend. "Use this tweet" only opens the composer pre-filled;
// the person edits, schedules and approves it there. Nothing posts from here.
export const XTrendsCard: FC<{ integrationId: string }> = ({ integrationId }) => {
  const t = useT();
  const router = useRouter();
  const trends = useXTrends(integrationId);
  const [selected, setSelected] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const pick = async (trend: string) => {
    setSelected(trend);
    setSuggestions([]);
    setFailed(false);
    setLoading(true);
    try {
      setSuggestions(await trends.suggest(trend));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const openInComposer = (text: string) => {
    const params = new URLSearchParams();
    params.set('channel', integrationId);
    params.set('content', encodeURIComponent(text));
    router.push(`/posts/post?${params.toString()}`);
  };

  return (
    <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px] flex flex-col gap-[16px]">
      <div>
        <h2 className="text-[16px] font-semibold">{t('x_trends_title', 'Trending now')}</h2>
        {trends.data && (
          <p className="text-[12px] text-newTableText mt-[2px]">
            {trends.data.source === 'personalized'
              ? t('x_trends_source_personalized', 'Trends picked for your account')
              : t('x_trends_source_location', 'Trends in Saudi Arabia')}
            {' · '}
            {t('x_trends_updated', 'Updated {{time}}', { time: dayjs(trends.data.fetchedAt).format('h:mm A') })}
          </p>
        )}
      </div>

      {trends.error ? (
        <ErrorState message={t('x_trends_error', 'Could not load trends from X.')} onRetry={() => trends.mutate()} />
      ) : !trends.data ? (
        <TabSkeleton variant="list" />
      ) : trends.data.trends.length === 0 ? (
        <p className="text-[13px] text-newTableText">{t('x_trends_empty', 'X returned no trends right now.')}</p>
      ) : (
        <>
          <p className="text-[13px] text-newTableText">
            {t('x_trends_hint', 'Pick a trend and the AI will suggest tweets about it.')}
          </p>
          <div className="flex flex-wrap gap-[8px]">
            {trends.data.trends.map((trend) => (
              <button
                key={trend.name}
                type="button"
                onClick={() => pick(trend.name)}
                aria-pressed={selected === trend.name}
                className={`text-[13px] px-[10px] py-[4px] rounded-[8px] border transition-colors ${
                  selected === trend.name
                    ? 'border-btnPrimary bg-btnPrimary/15'
                    : 'border-newTableBorder hover:bg-boxHover'
                }`}
              >
                <span dir="auto">{trend.name}</span>
                {trend.volume && (
                  <span className="text-newTableText ms-[6px] tabular-nums">
                    {/^\d+$/.test(trend.volume) ? formatCompactNumber(Number(trend.volume)) : trend.volume}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {selected && (
        <div className="flex flex-col gap-[10px]">
          <h3 className="text-[13px] font-medium text-newTableText uppercase tracking-wide">
            {t('x_trends_suggestions_for', 'Suggested tweets about {{trend}}', { trend: selected })}
          </h3>
          {loading ? (
            <TabSkeleton variant="list" />
          ) : failed ? (
            <ErrorState
              message={t(
                'x_trends_suggest_error',
                'Could not write suggestions. Check that AI is set up in Settings, then try again.'
              )}
              onRetry={() => pick(selected)}
            />
          ) : (
            <ul className="flex flex-col gap-[8px]">
              {suggestions.map((text, i) => (
                <li
                  key={i}
                  className="border border-newTableBorder rounded-[10px] p-[12px] flex items-start justify-between gap-[12px] mobile:flex-col"
                >
                  <p dir="auto" className="text-[14px] leading-[22px] whitespace-pre-wrap">{text}</p>
                  <Button className="shrink-0 h-[32px]! px-[12px]! text-[13px]" onClick={() => openInComposer(text)}>
                    {t('x_trends_use_tweet', 'Use this tweet')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[12px] text-newTableText">
            {t(
              'x_trends_approval_note',
              'Nothing is posted automatically. The tweet opens in the editor, where you can change it and schedule it.'
            )}
          </p>
        </div>
      )}
    </div>
  );
};
