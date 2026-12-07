// Discord server page: most active members, roles, and moderation (kick,
// add/remove role) through the org's bot. Daily members/online/messages
// series come from the regular analytics sweep (DiscordProvider.analytics).

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Organization } from '@prisma/client';
import { AnalyticsRepository } from '@postmill-ai/nestjs-libraries/database/prisma/analytics/analytics.repository';
import { IntegrationManager } from '@postmill-ai/nestjs-libraries/integrations/integration.manager';
import { ioRedis } from '@postmill-ai/nestjs-libraries/redis/redis.service';

// Reading channel history is many Discord calls, so the ranking is cached.
export const DISCORD_TOP_MEMBERS_CACHE_SECONDS = 60 * 60;

// Discord ids are numeric snowflakes; checked before they go into a URL path.
const SNOWFLAKE = /^\d{5,25}$/;
const assertSnowflake = (value: string, what: string) => {
  if (!SNOWFLAKE.test(value)) throw new BadRequestException(`Invalid ${what}`);
};

export interface DiscordMember {
  id: string;
  name: string;
  avatar?: string;
  messages: number;
}

// The Discord adapter's server methods (not part of the generic social contract).
interface DiscordServerTools {
  topMembers(guildId: string, botToken: string, days: number): Promise<DiscordMember[]>;
  guildRoles(guildId: string, botToken: string): Promise<{ id: string; name: string }[]>;
  kickMember(guildId: string, botToken: string, userId: string): Promise<void>;
  setMemberRole(guildId: string, botToken: string, userId: string, roleId: string, add: boolean): Promise<void>;
}

@Injectable()
export class DiscordInsightsService {
  private readonly _logger = new Logger(DiscordInsightsService.name);

  constructor(
    private _analyticsRepository: AnalyticsRepository,
    private _integrationManager: IntegrationManager,
  ) {}

  async getTopMembers(org: Organization, integrationId: string, days: number) {
    const { guildId, botToken, tools, integration } = await this._resolve(org.id, integrationId);
    const cacheKey = `discord-top-members:${integration.id}:${days}`;
    const cached = await ioRedis.get(cacheKey);
    if (cached) return JSON.parse(cached) as { members: DiscordMember[]; fetchedAt: string };

    const members = await this._call(integration.id, 'top members', () => tools.topMembers(guildId, botToken, days));
    const response = { members, fetchedAt: new Date().toISOString() };
    await ioRedis.set(cacheKey, JSON.stringify(response), 'EX', DISCORD_TOP_MEMBERS_CACHE_SECONDS);
    return response;
  }

  async getRoles(org: Organization, integrationId: string) {
    const { guildId, botToken, tools, integration } = await this._resolve(org.id, integrationId);
    return { roles: await this._call(integration.id, 'roles', () => tools.guildRoles(guildId, botToken)) };
  }

  async kickMember(org: Organization, integrationId: string, userId: string) {
    assertSnowflake(userId, 'member id');
    const { guildId, botToken, tools, integration } = await this._resolve(org.id, integrationId);
    await this._call(integration.id, 'kick', () => tools.kickMember(guildId, botToken, userId));
    return { ok: true };
  }

  async setMemberRole(org: Organization, integrationId: string, userId: string, roleId: string, add: boolean) {
    assertSnowflake(userId, 'member id');
    assertSnowflake(roleId, 'role id');
    const { guildId, botToken, tools, integration } = await this._resolve(org.id, integrationId);
    await this._call(integration.id, add ? 'add role' : 'remove role', () =>
      tools.setMemberRole(guildId, botToken, userId, roleId, add),
    );
    return { ok: true };
  }

  private async _resolve(orgId: string, integrationId: string) {
    const [integration] = await this._analyticsRepository.getIntegrations(orgId, [integrationId]);
    if (!integration || integration.providerIdentifier !== 'discord') {
      throw new NotFoundException('Discord server not found');
    }
    const tools = this._integrationManager.getSocialIntegrationUnchecked(
      integration.providerIdentifier,
      integration.providerVersion ?? undefined,
    ) as unknown as Partial<DiscordServerTools> | undefined;
    if (!tools?.topMembers || !tools.guildRoles || !tools.kickMember || !tools.setMemberRole) {
      throw new BadRequestException('Server tools are not available for this channel');
    }
    const clientInformation = await this._integrationManager
      .requireClientInformation(integration.providerIdentifier, integration.organizationId, integration.providerConfigId)
      .catch(() => undefined);
    const botToken = clientInformation?.token;
    if (!botToken) {
      throw new BadRequestException('Add your Discord bot token in Settings to use server tools');
    }
    return { integration, guildId: integration.internalId, botToken, tools: tools as DiscordServerTools };
  }

  // Discord failures (missing permission, rate limit) become a clear 503
  // without leaking the bot token or response body into logs.
  private async _call<T>(integrationId: string, what: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err: unknown) {
      this._logger.warn(`Discord ${what} failed for integration ${integrationId}`);
      throw new ServiceUnavailableException(
        `Discord refused the request. Check that the bot has the right permissions in your server.`,
      );
    }
  }
}
