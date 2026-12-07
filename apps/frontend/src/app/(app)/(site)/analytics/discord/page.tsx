export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { DiscordDashboard } from '@postmill-ai/frontend/components/analytics/discord/discord.dashboard';

export const metadata: Metadata = {
  title: `Discord analytics`,
  description: '',
};

export default function DiscordAnalyticsPage() {
  return <DiscordDashboard />;
}
