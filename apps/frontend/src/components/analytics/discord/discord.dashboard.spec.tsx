import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DiscordDashboard } from './discord.dashboard';

const integrations = vi.fn();
const channelDetail = vi.fn();
const server = vi.fn();
const areYouSure = vi.fn();
const show = vi.fn();

vi.mock('@postmill-ai/frontend/components/launches/helpers/use.integration.list', () => ({
  useIntegrationList: () => integrations(),
}));
vi.mock('../hooks/useChannelDetail', () => ({
  useChannelDetail: (p: unknown) => channelDetail(p),
}));
vi.mock('../hooks/useDiscordServer', () => ({
  useDiscordServer: (id: string, days: number) => server(id, days),
}));
vi.mock('@postmill-ai/frontend/components/layout/new-modal', () => ({
  areYouSure: (o: unknown) => areYouSure(o),
}));
vi.mock('@postmill-ai/react/toaster/toaster', () => ({
  useToaster: () => ({ show }),
}));
// Chart.js needs a real canvas; the chart itself is covered by its own spec.
vi.mock('../charts/line.chart', () => ({
  LineChart: () => <div data-testid="line-chart" />,
}));

const guild = { id: 'd1', name: 'My server', identifier: 'discord', picture: '', disabled: false };
const member = { id: '123456789', name: 'Sara', messages: 42 };
let kick: ReturnType<typeof vi.fn>;
let setRole: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  kick = vi.fn().mockResolvedValue(undefined);
  setRole = vi.fn().mockResolvedValue(undefined);
  integrations.mockReturnValue({ data: [guild], isLoading: false });
  channelDetail.mockReturnValue({ data: { kpis: [], series: {}, topPosts: [] }, mutate: vi.fn() });
  server.mockReturnValue({
    members: { data: { members: [member], fetchedAt: 'now' }, mutate: vi.fn() },
    roles: { data: { roles: [{ id: '555555', name: 'VIP' }] } },
    kick,
    setRole,
  });
});

describe('DiscordDashboard', () => {
  it('asks to connect Discord when no server is connected', () => {
    integrations.mockReturnValue({ data: [{ ...guild, identifier: 'x' }], isLoading: false });
    render(<DiscordDashboard />);
    expect(screen.getByText('No Discord server connected')).toBeTruthy();
    expect(server).toHaveBeenCalledWith('', 30);
  });

  it('scopes queries to the first enabled server and lists active members', () => {
    integrations.mockReturnValue({ data: [{ ...guild, id: 'old', disabled: true }, guild], isLoading: false });
    render(<DiscordDashboard />);
    expect(channelDetail).toHaveBeenCalledWith(expect.objectContaining({ integrationId: 'd1' }));
    expect(server).toHaveBeenCalledWith('d1', 30);
    expect(screen.getByText('Sara')).toBeTruthy();
    expect(screen.getByText('42 messages')).toBeTruthy();
  });

  it('kicks only after the person confirms', async () => {
    areYouSure.mockResolvedValueOnce(false);
    render(<DiscordDashboard />);
    fireEvent.click(screen.getByText('Kick'));
    await waitFor(() => expect(areYouSure).toHaveBeenCalled());
    expect(kick).not.toHaveBeenCalled();

    areYouSure.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByText('Kick'));
    await waitFor(() => expect(kick).toHaveBeenCalledWith('123456789'));
    expect(show).toHaveBeenCalledWith('Sara was removed from the server', 'success');
  });

  it('gives the picked role', async () => {
    render(<DiscordDashboard />);
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: '555555' } });
    fireEvent.click(screen.getByText('Give role'));
    await waitFor(() => expect(setRole).toHaveBeenCalledWith('123456789', '555555', true));
  });
});
