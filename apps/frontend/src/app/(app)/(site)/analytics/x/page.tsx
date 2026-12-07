export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { XDashboard } from '@postmill-ai/frontend/components/analytics/x/x.dashboard';

export const metadata: Metadata = {
  title: `X analytics`,
  description: '',
};

export default function XAnalyticsPage() {
  return <XDashboard />;
}
