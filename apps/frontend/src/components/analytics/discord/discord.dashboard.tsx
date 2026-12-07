'use client';

import { FC, useMemo, useState } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { useToaster } from '@postmill-ai/react/toaster/toaster';
import { Button } from '@postmill-ai/react/form/button';
import { areYouSure } from '@postmill-ai/frontend/components/layout/new-modal';
import { useIntegrationList } from '@postmill-ai/frontend/components/launches/helpers/use.integration.list';
import { Integrations } from '@postmill-ai/frontend/components/launches/calendar.context';
import { PageHeader } from '@postmill-ai/frontend/components/ui/page-header';
import { OverflowTabs } from '@postmill-ai/frontend/components/ui/overflow-tabs';
import { useChannelDetail } from '../hooks/useChannelDetail';
import { DiscordMember, DiscordRole, useDiscordServer } from '../hooks/useDiscordServer';
import { StatTile } from '../kit/stat-tile';
import { EmptyState, ErrorState, TabSkeleton } from '../kit/states';
import { LineChart } from '../charts/line.chart';
import { SeriesPoint, formatCompactNumber } from '../utils';

const RANGES = [7, 30, 90] as const;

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
            {t('discord_dash_no_series', 'No data for this period yet. It fills in after the daily sync.')}
          </p>
        )}
      </div>
    </div>
  );
};

// One member row: message count, role give/remove, kick. Kick asks first.
const MemberRow: FC<{
  member: DiscordMember;
  roles: DiscordRole[];
  onKick: (m: DiscordMember) => Promise<void>;
  onRole: (m: DiscordMember, roleId: string, add: boolean) => Promise<void>;
}> = ({ member, roles, onKick, onRole }) => {
  const t = useT();
  const [roleId, setRoleId] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-[10px] flex items-center justify-between gap-[12px] mobile:flex-col mobile:items-start">
      <div className="flex items-center gap-[10px] min-w-0">
        {member.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={member.avatar} alt="" className="w-[28px] h-[28px] rounded-full shrink-0" />
        ) : (
          <div className="w-[28px] h-[28px] rounded-full bg-newTableHeader shrink-0" />
        )}
        <div className="min-w-0">
          <p dir="auto" className="text-[14px] truncate">{member.name}</p>
          <p className="text-[12px] text-newTableText">
            {t('discord_dash_member_messages', '{{count}} messages', { count: member.messages })}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-[8px] flex-wrap">
        <select
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          aria-label={t('discord_dash_role', 'Role')}
          className="px-[8px] py-[6px] bg-newBgColor border border-newTableBorder rounded-[8px] text-[13px] outline-hidden focus-visible:ring-2 focus-visible:ring-designerAccent/60"
        >
          <option value="">{t('discord_dash_pick_role', 'Pick a role')}</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <Button
          secondary
          className="h-[32px]! px-[10px]! text-[13px]"
          disabled={!roleId || busy}
          onClick={() => run(() => onRole(member, roleId, true))}
        >
          {t('discord_dash_give_role', 'Give role')}
        </Button>
        <Button
          secondary
          className="h-[32px]! px-[10px]! text-[13px]"
          disabled={!roleId || busy}
          onClick={() => run(() => onRole(member, roleId, false))}
        >
          {t('discord_dash_remove_role', 'Remove role')}
        </Button>
        <Button
          danger
          className="h-[32px]! px-[10px]! text-[13px]"
          disabled={busy}
          onClick={() => run(() => onKick(member))}
        >
          {t('discord_dash_kick', 'Kick')}
        </Button>
      </div>
    </li>
  );
};

export const DiscordDashboard: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const { data: integrationsData, isLoading: integrationsLoading } = useIntegrationList();
  const servers = useMemo(
    () =>
      (Array.isArray(integrationsData) ? (integrationsData as Integrations[]) : []).filter(
        (i) => i.identifier === 'discord' && !i.disabled
      ),
    [integrationsData]
  );
  const [selectedId, setSelectedId] = useState('');
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const server = servers.find((s) => s.id === selectedId) ?? servers[0];
  const integrationId = server?.id ?? '';

  const to = dayjs().format('YYYY-MM-DD');
  const from = dayjs().subtract(days, 'day').format('YYYY-MM-DD');
  const detail = useChannelDetail({ integrationId, from, to, compare: true });
  const discord = useDiscordServer(integrationId, days === 7 ? 7 : 30);

  if (integrationsLoading) return <TabSkeleton variant="cards" />;

  if (!server) {
    return (
      <EmptyState
        title={t('discord_dash_empty_title', 'No Discord server connected')}
        description={t('discord_dash_empty_desc', 'Connect your Discord server to see members, messages and your most active members.')}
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

  const kpi = (metric: string) => detail.data?.kpis.find((k) => k.metric === metric);
  const tile = (metric: string, label: string, accent: string) =>
    kpi(metric) ? <StatTile kpi={kpi(metric)} accent={accent} /> : <StatTile label={label} value="—" />;

  const onKick = async (m: DiscordMember) => {
    const ok = await areYouSure({
      title: t('discord_dash_kick_title', 'Kick {{name}}?', { name: m.name }),
      description: t('discord_dash_kick_desc', 'They will be removed from the server. They can rejoin with a new invite.'),
      approveLabel: t('discord_dash_kick', 'Kick'),
      cancelLabel: t('cancel', 'Cancel'),
    });
    if (!ok) return;
    try {
      await discord.kick(m.id);
      toaster.show(t('discord_dash_kicked', '{{name}} was removed from the server', { name: m.name }), 'success');
      discord.members.mutate();
    } catch (e) {
      toaster.show((e as Error).message, 'warning');
    }
  };

  const onRole = async (m: DiscordMember, roleId: string, add: boolean) => {
    try {
      await discord.setRole(m.id, roleId, add);
      toaster.show(
        add
          ? t('discord_dash_role_given', 'Role given to {{name}}', { name: m.name })
          : t('discord_dash_role_removed', 'Role removed from {{name}}', { name: m.name }),
        'success'
      );
    } catch (e) {
      toaster.show((e as Error).message, 'warning');
    }
  };

  return (
    <div className="p-[24px] mobile:p-[16px] flex flex-col gap-[16px]">
      <PageHeader
        title={t('discord_dash_title', 'Discord analytics')}
        description={server.name}
        action={
          servers.length > 1 && (
            <select
              value={server.id}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label={t('discord_dash_server', 'Discord server')}
              className="px-[10px] py-[7px] bg-newBgColor border border-newTableBorder rounded-[8px] text-[13px] outline-hidden focus-visible:ring-2 focus-visible:ring-designerAccent/60"
            >
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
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
        <ErrorState message={t('discord_dash_error', 'Could not load Discord analytics.')} onRetry={() => detail.mutate()} />
      ) : !detail.data ? (
        <TabSkeleton variant="cards" />
      ) : (
        <>
          <div className="grid grid-cols-4 tablet:grid-cols-2 xs:grid-cols-1 gap-[12px]">
            {tile('followers', t('discord_dash_members', 'Members'), 'var(--chart-1)')}
            {tile('online_members', t('discord_dash_online', 'Online now'), 'var(--chart-2)')}
            {tile('messages', t('discord_dash_messages', 'Messages'), 'var(--chart-3)')}
            {tile('active_members', t('discord_dash_active', 'Active members'), 'var(--chart-4)')}
          </div>

          <div className="grid grid-cols-3 tablet:grid-cols-1 gap-[12px]">
            <ChartCard
              title={t('discord_dash_members', 'Members')}
              note={t('discord_dash_members_note', 'Tracking starts from your first daily sync.')}
              series={detail.data.series?.followers ?? []}
              color="var(--chart-1)"
            />
            <ChartCard
              title={t('discord_dash_messages_per_day', 'Messages per day')}
              note={t('discord_dash_human_note', 'Bots are not counted.')}
              series={detail.data.series?.messages ?? []}
              color="var(--chart-3)"
            />
            <ChartCard
              title={t('discord_dash_active_per_day', 'Active members per day')}
              note={t('discord_dash_active_note', 'Members who sent at least one message that day.')}
              series={detail.data.series?.active_members ?? []}
              color="var(--chart-4)"
            />
          </div>
        </>
      )}

      <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px]">
        <h2 className="text-[16px] font-semibold">
          {t('discord_dash_top_members', 'Most active members (last {{count}} days)', { count: days === 7 ? 7 : 30 })}
        </h2>
        <p className="text-[12px] text-newTableText mt-[2px] mb-[12px]">
          {t('discord_dash_moderation_note', 'Give or remove roles, or kick a member. The bot needs the Kick Members and Manage Roles permissions.')}
        </p>
        {discord.members.error ? (
          <ErrorState
            message={t('discord_dash_members_error', 'Could not read the server. Check that the bot can read message history.')}
            onRetry={() => discord.members.mutate()}
          />
        ) : !discord.members.data ? (
          <TabSkeleton variant="list" />
        ) : discord.members.data.members.length === 0 ? (
          <p className="text-[13px] text-newTableText">
            {t('discord_dash_no_members', 'No messages from members in this period.')}
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-newTableBorder">
            {discord.members.data.members.map((m) => (
              <MemberRow
                key={m.id}
                member={m}
                roles={discord.roles.data?.roles ?? []}
                onKick={onKick}
                onRole={onRole}
              />
            ))}
          </ol>
        )}
        {discord.members.data && (
          <p className="text-[12px] text-newTableText mt-[8px]">
            {t('discord_dash_messages_counted', '{{value}} messages counted', {
              value: formatCompactNumber(discord.members.data.members.reduce((n, m) => n + m.messages, 0)),
            })}
          </p>
        )}
      </div>
    </div>
  );
};
