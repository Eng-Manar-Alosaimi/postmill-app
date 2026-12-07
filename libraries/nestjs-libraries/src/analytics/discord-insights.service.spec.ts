import { describe, it, expect, vi, beforeEach } from 'vitest';

const redis = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('@postmill-ai/nestjs-libraries/redis/redis.service', () => ({ ioRedis: redis }));
vi.mock('@postmill-ai/nestjs-libraries/integrations/integration.manager', () => ({ IntegrationManager: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/analytics/analytics.repository', () => ({
  AnalyticsRepository: class {},
}));

import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DiscordInsightsService, DISCORD_TOP_MEMBERS_CACHE_SECONDS } from './discord-insights.service';

const org = { id: 'org1' } as any;
const discord = {
  id: 'int1',
  organizationId: 'org1',
  internalId: 'guild1',
  providerIdentifier: 'discord',
  providerVersion: 'v1',
  providerConfigId: 'cfg1',
};

describe('DiscordInsightsService', () => {
  let repo: any;
  let manager: any;
  let tools: any;
  let service: DiscordInsightsService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.get.mockResolvedValue(null);
    tools = {
      topMembers: vi.fn().mockResolvedValue([{ id: '1', name: 'a', messages: 3 }]),
      guildRoles: vi.fn().mockResolvedValue([{ id: '9', name: 'VIP' }]),
      kickMember: vi.fn().mockResolvedValue(undefined),
      setMemberRole: vi.fn().mockResolvedValue(undefined),
    };
    repo = { getIntegrations: vi.fn().mockResolvedValue([discord]) };
    manager = {
      getSocialIntegrationUnchecked: vi.fn().mockReturnValue(tools),
      requireClientInformation: vi.fn().mockResolvedValue({ token: 'bot-token' }),
    };
    service = new DiscordInsightsService(repo, manager);
  });

  it('ranks top members with the org bot token and caches the result', async () => {
    const result = await service.getTopMembers(org, 'int1', 30);

    expect(manager.requireClientInformation).toHaveBeenCalledWith('discord', 'org1', 'cfg1');
    expect(tools.topMembers).toHaveBeenCalledWith('guild1', 'bot-token', 30);
    expect(result.members).toEqual([{ id: '1', name: 'a', messages: 3 }]);
    expect(redis.set).toHaveBeenCalledWith(
      'discord-top-members:int1:30',
      JSON.stringify(result),
      'EX',
      DISCORD_TOP_MEMBERS_CACHE_SECONDS,
    );
  });

  it('serves top members from the cache', async () => {
    redis.get.mockResolvedValue(JSON.stringify({ members: [], fetchedAt: 'x' }));
    expect(await service.getTopMembers(org, 'int1', 7)).toEqual({ members: [], fetchedAt: 'x' });
    expect(tools.topMembers).not.toHaveBeenCalled();
  });

  it('rejects channels outside the org or not on Discord', async () => {
    repo.getIntegrations.mockResolvedValueOnce([]);
    await expect(service.getRoles(org, 'nope')).rejects.toThrow(NotFoundException);
    repo.getIntegrations.mockResolvedValueOnce([{ ...discord, providerIdentifier: 'x' }]);
    await expect(service.getRoles(org, 'int1')).rejects.toThrow(NotFoundException);
  });

  it('asks for the bot token when it is missing', async () => {
    manager.requireClientInformation.mockResolvedValue({});
    await expect(service.getRoles(org, 'int1')).rejects.toThrow(/bot token/);
  });

  it('kicks and changes roles only for valid Discord ids', async () => {
    await service.kickMember(org, 'int1', '123456789');
    expect(tools.kickMember).toHaveBeenCalledWith('guild1', 'bot-token', '123456789');

    await service.setMemberRole(org, 'int1', '123456789', '555555', false);
    expect(tools.setMemberRole).toHaveBeenCalledWith('guild1', 'bot-token', '123456789', '555555', false);

    await expect(service.kickMember(org, 'int1', '../roles')).rejects.toThrow(BadRequestException);
    await expect(service.setMemberRole(org, 'int1', '123456789', 'abc', true)).rejects.toThrow(BadRequestException);
    expect(tools.kickMember).toHaveBeenCalledTimes(1);
  });

  it('turns a Discord refusal into a clear 503 without leaking the token', async () => {
    tools.kickMember.mockRejectedValue(new Error('50013 Missing Permissions bot-token'));
    const warn = vi.spyOn((service as any)._logger, 'warn').mockImplementation(() => undefined);

    await expect(service.kickMember(org, 'int1', '123456789')).rejects.toThrow(ServiceUnavailableException);
    expect(warn.mock.calls[0][0]).not.toContain('bot-token');
  });
});
