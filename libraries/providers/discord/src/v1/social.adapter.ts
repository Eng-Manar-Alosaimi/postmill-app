import {
  AnalyticsData,
  AuthTokenDetails,
  ChannelSetupDescriptor,
  ClientInformation,
  PostDetails,
  PostResponse,
  SocialCommentDTO,
  SocialProvider,
} from '@postmill-ai/provider-kernel';
import { makeId, makeOauthState } from '@postmill-ai/provider-kernel';
import { SocialAbstract } from '@postmill-ai/provider-kernel';
import dayjs from 'dayjs';
import { Integration } from '@prisma/client';
import { DiscordDto } from '@postmill-ai/provider-kernel';
import { Tool } from '@postmill-ai/provider-kernel';
import { getOrgCredential } from '@postmill-ai/provider-kernel';
import { safeFetch } from '@postmill-ai/provider-kernel';
import { Logger } from '@nestjs/common';

import { metadata as providerMetadata } from './metadata';

export const DISCORD_MENTION_MARKER_REGEX = /\[\[\[(@[^\[\]]*)]]]/g;

export class DiscordProvider extends SocialAbstract implements SocialProvider {
  private readonly logger = new Logger(DiscordProvider.name);
  override maxConcurrentJob = 5; // Discord has generous rate limits for webhook posting
  identifier = 'discord';
  name = 'Discord';
  isBetweenSteps = false;
  editor = 'markdown' as const;
  scopes = ['identify', 'guilds'];
  maxLength() {
    return 1980;
  }
  dto = DiscordDto;

  // Beginner-friendly setup metadata for the per-tenant "Add channel" form.
  // The default callback URL is computed by the catalog
  // (IntegrationManager.getSocialProviderCatalog) — do NOT hardcode it here.
  // Note: posting itself runs on the bot token (org credential `discord.token`);
  // this descriptor covers the OAuth2 app credentials the connect flow needs.
  override setupDescriptor: ChannelSetupDescriptor = {
    authType: 'oauth2',
    credentialFields: [
      {
        key: 'clientId',
        label: 'Client ID',
        placeholder: 'e.g. 1234567890123456789',
        help: 'Discord Developer Portal → your application → OAuth2 → Client Information',
      },
      {
        key: 'clientSecret',
        label: 'Client Secret',
        secret: true,
        help: 'Discord Developer Portal → your application → OAuth2 → Client Information (click "Reset Secret" to generate one)',
      },
    ],
    portalUrl: 'https://discord.com/developers/applications',
    portalLabel: 'Discord Developer Portal',
    callbackInstructions:
      'In the Discord Developer Portal → your application → OAuth2 → General, add this URL under Redirects and save your changes.',
    setupSteps: [
      'Open the Discord Developer Portal and create a new application (or pick an existing one).',
      'Under Bot, add a bot to the application — connecting a server installs this bot, and posting uses it.',
      'Under OAuth2 → General, add the Redirect URL shown below and save.',
      'Copy the Client ID and Client Secret from OAuth2 → Client Information into the fields below.',
    ],
  };

  async refreshToken(refreshToken: string, clientInformation?: ClientInformation): Promise<AuthTokenDetails> {
    const clientId = clientInformation?.client_id || '';
    const clientSecret = clientInformation?.client_secret || '';
    const { access_token, expires_in, refresh_token } = await (
      await this.fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${Buffer.from(
            clientId + ':' + clientSecret
          ).toString('base64')}`,
        },
      })
    ).json();

    const { application } = await (
      await this.fetch('https://discord.com/api/oauth2/@me', {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      })
    ).json();

    return {
      refreshToken: refresh_token,
      expiresIn: expires_in,
      accessToken: access_token,
      id: '',
      name: application.name,
      picture: '',
      username: '',
    };
  }
  async generateAuthUrl(clientInformation?: ClientInformation) {
    const state = makeOauthState();
    return {
      url: `https://discord.com/oauth2/authorize?client_id=${
        clientInformation?.client_id || ''
      }&permissions=377957124096&response_type=code&redirect_uri=${encodeURIComponent(
        `${process.env.FRONTEND_URL}/integrations/social/discord`
      )}&integration_type=0&scope=bot+identify+guilds&state=${state}`,
      codeVerifier: makeId(10),
      state,
    };
  }

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh?: string;
  }, clientInformation?: ClientInformation) {
    const clientId = clientInformation?.client_id || '';
    const clientSecret = clientInformation?.client_secret || '';
    const tokenResponse = await (
      await this.fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({
          code: params.code,
          grant_type: 'authorization_code',
          redirect_uri: `${process.env.FRONTEND_URL}/integrations/social/discord`,
        }),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${Buffer.from(
            clientId + ':' + clientSecret
          ).toString('base64')}`,
        },
      })
    ).json();

    // Fail with the provider's real reason instead of a downstream TypeError
    // (undefined scope.split / guild.id) that logs nothing actionable.
    if (!tokenResponse.access_token) {
      throw new Error(
        `Discord token exchange failed: ${
          tokenResponse.error_description || tokenResponse.error || 'unknown'
        }`
      );
    }
    const { access_token, expires_in, refresh_token, scope, guild } = tokenResponse;

    this.checkScopes(this.scopes, scope.split(' '));

    if (!guild?.id) {
      // `guild` is only present when the bot-scope grant added the bot to a
      // server during THIS authorization. Authorizing without picking a server
      // (or with the bot already in it) leaves the channel without a target.
      throw new Error(
        'No Discord server was selected — authorize again and choose the server the bot should join'
      );
    }

    const { application } = await (
      await this.fetch('https://discord.com/api/oauth2/@me', {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      })
    ).json();

    return {
      id: guild.id,
      name: application.name,
      accessToken: access_token,
      refreshToken: refresh_token,
      expiresIn: expires_in,
      picture: `https://cdn.discordapp.com/avatars/${application?.bot?.id}/${application?.bot?.avatar}.png`,
      username: application?.bot?.username,
    };
  }

  @Tool({ description: 'Channels', dataSchema: [] })
  async channels(accessToken: string, params: any, id: string, integration?: Integration) {
    const botToken = integration
      ? getOrgCredential(integration.organizationId, 'discord', 'token') || ''
      : '';
    const list = await (
      await this.fetch(`https://discord.com/api/guilds/${id}/channels`, {
        headers: {
          Authorization: `Bot ${botToken}`,
        },
      })
    ).json();

    return list
      .filter((p: any) => p.type === 0 || p.type === 5 || p.type === 15)
      .map((p: any) => ({
        id: String(p.id),
        name: p.name,
      }));
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails[],
    integration?: Integration,
    clientInformation?: ClientInformation
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    const channel = firstPost.settings.channel;
    const botToken = clientInformation?.token || '';

    const form = new FormData();
    form.append(
      'payload_json',
      JSON.stringify({
        content: firstPost.message.replace(DISCORD_MENTION_MARKER_REGEX, (match, p1) => {
          return `<${p1}>`;
        }),
        attachments: firstPost.media?.map((p, index) => ({
          id: index,
          description: `Picture ${index}`,
          filename: p.path.split('/').pop(),
        })),
      })
    );

    let index = 0;
    for (const media of firstPost.media || []) {
      const loadMedia = await safeFetch(media.path);

      form.append(
        `files[${index}]`,
        await loadMedia.blob(),
        media.path.split('/').pop()
      );
      index++;
    }

    const data = await (
      await this.fetch(`https://discord.com/api/channels/${channel}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${botToken}`,
        },
        body: form,
      })
    ).json();

    return [
      {
        id: firstPost.id,
        releaseURL: `https://discord.com/channels/${id}/${channel}/${data.id}`,
        postId: data.id,
        status: 'success',
      },
    ];
  }

  async comment(
    id: string,
    postId: string,
    lastCommentId: string | undefined,
    accessToken: string,
    postDetails: PostDetails[],
    integration: Integration,
    clientInformation?: ClientInformation
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    const channel = firstPost.settings.channel;
    const botToken = clientInformation?.token || '';

    // For Discord, we create a thread from the original message for comments
    // If we don't have a thread yet, create one
    let threadChannel = channel;

    // Create thread if this is the first comment
    if (!lastCommentId) {
      const { id: threadId } = await (
        await this.fetch(
          `https://discord.com/api/channels/${channel}/messages/${postId}/threads`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bot ${botToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              name: 'Thread',
              auto_archive_duration: 1440,
            }),
          }
        )
      ).json();
      threadChannel = threadId;
    }

    const form = new FormData();
    form.append(
      'payload_json',
      JSON.stringify({
        content: firstPost.message.replace(DISCORD_MENTION_MARKER_REGEX, (match, p1) => {
            return `<${p1}>`;
        }),
        attachments: firstPost.media?.map((p, index) => ({
          id: index,
          description: `Picture ${index}`,
          filename: p.path.split('/').pop(),
        })),
      })
    );

    let index = 0;
    for (const media of firstPost.media || []) {
      const loadMedia = await safeFetch(media.path);

      form.append(
        `files[${index}]`,
        await loadMedia.blob(),
        media.path.split('/').pop()
      );
      index++;
    }

    const data = await (
      await this.fetch(
        `https://discord.com/api/channels/${threadChannel}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bot ${botToken}`,
          },
          body: form,
        }
      )
    ).json();

    return [
      {
        id: firstPost.id,
        releaseURL: `https://discord.com/channels/${id}/${threadChannel}/${data.id}`,
        postId: data.id,
        status: 'success',
      },
    ];
  }

  async changeNickname(id: string, accessToken: string, name: string, integration?: Integration) {
    const botToken = integration
      ? getOrgCredential(integration.organizationId, 'discord', 'token') || ''
      : '';
    await (
      await this.fetch(`https://discord.com/api/guilds/${id}/members/@me`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nick: name,
        }),
      })
    ).json();

    return {
      name,
    };
  }

  override async mention(
    token: string,
    data: { query: string },
    id: string,
    integration: Integration
  ) {
    const botToken = getOrgCredential(integration.organizationId, 'discord', 'token') || '';
    const allRoles = await (
      await this.fetch(`https://discord.com/api/guilds/${id}/roles`, {
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json',
        },
      })
    ).json();

    const matching = allRoles
      .filter((role: any) =>
        role.name.toLowerCase().includes(data.query.toLowerCase())
      )
      .filter((f: any) => f.name !== '@everyone' && f.name !== '@here');

    const list = await (
      await this.fetch(
        `https://discord.com/api/guilds/${id}/members/search?query=${data.query}`,
        {
          headers: {
            Authorization: `Bot ${botToken}`,
            'Content-Type': 'application/json',
          },
        }
      )
    ).json();

    return [
      ...[
        {
          id: String('here'),
          label: 'here',
          image: '',
          doNotCache: true,
        },
        {
          id: String('everyone'),
          label: 'everyone',
          image: '',
          doNotCache: true,
        },
      ].filter((role: any) => {
        return role.label.toLowerCase().includes(data.query.toLowerCase());
      }),
      ...matching.map((p: any) => ({
        id: String('&' + p.id),
        label: p.name.split('@')[1],
        image: '',
        doNotCache: true,
      })),
      ...list.map((p: any) => ({
        id: String(p.user.id),
        label: p.user.global_name || p.user.username,
        image: `https://cdn.discordapp.com/avatars/${p.user.id}/${p.user.avatar}.png`,
      })),
    ];
  }

  mentionFormat(idOrHandle: string, name: string) {
    if (name === '@here' || name === '@everyone') {
      return name;
    }
    return `[[[@${idOrHandle.replace('@', '')}]]]`;
  }

  override get commentsCapabilities() {
    return { read: true, reply: true, like: true };
  }

  async fetchComments(
    id: string,
    accessToken: string,
    postId: string,
    cursor: string | undefined,
    integration: Integration,
    clientInformation?: ClientInformation
  ): Promise<{ comments: SocialCommentDTO[]; nextCursor?: string }> {
    try {
      const botToken = clientInformation?.token || '';
      let url = `https://discord.com/api/channels/${id}/messages?limit=100`;
      if (cursor) {
        url += `&before=${cursor}`;
      }

      const response = await this.fetch(url, {
        headers: {
          Authorization: `Bot ${botToken}`,
        },
      });
      const messages = await response.json() as any[];

      const comments: SocialCommentDTO[] = (messages || []).map((msg: any) => ({
        platformCommentId: msg.id,
        author: {
          id: msg.author?.id || '',
          name: msg.author?.global_name || msg.author?.username || '',
          username: msg.author?.username,
          picture: msg.author?.avatar
            ? `https://cdn.discordapp.com/avatars/${msg.author.id}/${msg.author.avatar}.png`
            : undefined,
        },
        content: msg.content || '',
        createdAt: msg.timestamp,
        likeCount: msg.reactions?.reduce((sum: number, r: any) => sum + (r.count || 0), 0) || 0,
        raw: msg,
      }));

      const nextCursor = messages?.length > 0 ? messages[messages.length - 1].id : undefined;
      return { comments, nextCursor };
    } catch (err) {
      throw err;
    }
  }

  async replyToComment(
    id: string,
    accessToken: string,
    postId: string,
    parentCommentId: string,
    message: string,
    integration: Integration,
    clientInformation?: ClientInformation
  ): Promise<SocialCommentDTO> {
    const botToken = clientInformation?.token || '';
    const channel = id;
    const response = await this.fetch(
      `https://discord.com/api/channels/${channel}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: message,
          message_reference: { message_id: parentCommentId },
        }),
      }
    );
    const data = await response.json() as any;

    return {
      platformCommentId: data.id,
      parentPlatformCommentId: parentCommentId,
      author: {
        id: integration.internalId,
        name: integration.name,
        username: integration.profile,
        picture: integration.picture,
      },
      content: message,
      createdAt: new Date().toISOString(),
    };
  }

  async likeComment(
    id: string,
    accessToken: string,
    postId: string,
    commentId: string,
    like: boolean,
    integration: Integration
  ): Promise<{ liked: boolean; likeCount?: number }> {
    try {
      const channel = id;
      const emoji = '👍';
      if (like) {
        await this.fetch(
          `https://discord.com/api/channels/${channel}/messages/${commentId}/reactions/${encodeURIComponent(emoji)}/@me`,
          { method: 'PUT' }
        );
      } else {
        await this.fetch(
          `https://discord.com/api/channels/${channel}/messages/${commentId}/reactions/${encodeURIComponent(emoji)}/@me`,
          { method: 'DELETE' }
        );
      }
      return { liked: like };
    } catch (err) {
      return { liked: like };
    }
  }

  // Channel-level analytics via the bot token. `id` is the guild id
  // (internalId) and the bot token rides on clientInformation.token (same as
  // post()). Members and Online are stock metrics (one point, today). Messages
  // and Active Members (distinct human authors) are daily series read from the
  // text channels' history; bots are excluded. A channel the bot cannot read is
  // skipped. When a channel's history is cut by the page cap, days older than
  // what was fully read are not emitted, so no partial day is stored as real.
  // Discord messages carry no per-post view metric, so there is no
  // postAnalytics().
  async analytics(
    id: string,
    accessToken: string,
    date: number,
    clientInformation?: ClientInformation
  ): Promise<AnalyticsData[]> {
    try {
      const botToken = clientInformation?.token || '';
      const guild = (await (
        await this.fetch(
          `https://discord.com/api/guilds/${id}?with_counts=true`,
          {
            headers: {
              Authorization: `Bot ${botToken}`,
            },
          }
        )
      ).json()) as any;

      const today = dayjs().format('YYYY-MM-DD');
      const result: AnalyticsData[] = [];
      const push = (label: string, value: unknown) => {
        if (value !== undefined && value !== null) {
          result.push({ label, data: [{ total: String(value), date: today }] });
        }
      };

      push('Members', guild?.approximate_member_count);
      push('Online', guild?.approximate_presence_count);

      // Isolated: a failed history read keeps the member counts.
      const activity = await this.messageActivity(id, botToken, date).catch(() => undefined);
      if (activity) {
        result.push(
          { label: 'Messages', data: activity.messages },
          { label: 'Active Members', data: activity.activeMembers }
        );
      }

      return result;
    } catch (err) {
      this.logger.warn('Discord analytics failed');
      return [];
    }
  }

  private readonly maxHistoryPages = +(
    process.env.DISCORD_ANALYTICS_MAX_PAGES || '10'
  );

  // Daily message counts and distinct human authors for the last `days` days,
  // or undefined when no channel could be read.
  private async messageActivity(
    guildId: string,
    botToken: string,
    days: number
  ): Promise<
    | {
        messages: { total: string; date: string }[];
        activeMembers: { total: string; date: string }[];
      }
    | undefined
  > {
    const since = dayjs().subtract(Math.min(Math.max(days, 1), 90), 'day').startOf('day');
    let coveredFrom = since;
    const counts: Record<string, number> = {};
    const authors: Record<string, Set<string>> = {};
    let readAny = false;

    for (const channel of await this.textChannels(guildId, botToken)) {
      try {
        const { messages, capped } = await this.channelHistory(channel.id, botToken, since);
        readAny = true;
        for (const msg of messages) {
          if (msg.author?.bot) continue;
          const day = dayjs(msg.timestamp).format('YYYY-MM-DD');
          counts[day] = (counts[day] || 0) + 1;
          (authors[day] ||= new Set()).add(msg.author?.id);
        }
        if (capped && messages.length) {
          const fullyRead = dayjs(messages[messages.length - 1].timestamp)
            .add(1, 'day')
            .startOf('day');
          if (fullyRead.isAfter(coveredFrom)) coveredFrom = fullyRead;
        }
      } catch {
        // No access to this channel (or it failed): skip it.
      }
    }
    if (!readAny) return undefined;

    const messages: { total: string; date: string }[] = [];
    const activeMembers: { total: string; date: string }[] = [];
    for (
      let day = coveredFrom;
      !day.isAfter(dayjs(), 'day');
      day = day.add(1, 'day')
    ) {
      const key = day.format('YYYY-MM-DD');
      messages.push({ total: String(counts[key] || 0), date: key });
      activeMembers.push({ total: String(authors[key]?.size || 0), date: key });
    }
    return { messages, activeMembers };
  }

  private async textChannels(guildId: string, botToken: string): Promise<{ id: string }[]> {
    const list = (await (
      await this.fetch(`https://discord.com/api/guilds/${guildId}/channels`, {
        headers: { Authorization: `Bot ${botToken}` },
      })
    ).json()) as any[];
    // 0 = text, 5 = announcement.
    return (list || []).filter((c) => c.type === 0 || c.type === 5);
  }

  // Newest-first history back to `since`, at most maxHistoryPages pages of 100.
  private async channelHistory(
    channelId: string,
    botToken: string,
    since: dayjs.Dayjs
  ): Promise<{ messages: any[]; capped: boolean }> {
    const messages: any[] = [];
    let before: string | undefined;
    for (let page = 0; page < this.maxHistoryPages; page++) {
      const url =
        `https://discord.com/api/channels/${channelId}/messages?limit=100` +
        (before ? `&before=${before}` : '');
      const batch = (await (
        await this.fetch(url, { headers: { Authorization: `Bot ${botToken}` } })
      ).json()) as any[];
      if (!batch?.length) return { messages, capped: false };
      for (const msg of batch) {
        if (dayjs(msg.timestamp).isBefore(since)) return { messages, capped: false };
        messages.push(msg);
      }
      if (batch.length < 100) return { messages, capped: false };
      before = batch[batch.length - 1].id;
    }
    return { messages, capped: true };
  }

  // Most active human members over the last `days` days, by message count.
  async topMembers(
    guildId: string,
    botToken: string,
    days: number,
    limit = 10
  ): Promise<{ id: string; name: string; avatar?: string; messages: number }[]> {
    const since = dayjs().subtract(Math.min(Math.max(days, 1), 90), 'day').startOf('day');
    const byAuthor: Record<string, { id: string; name: string; avatar?: string; messages: number }> = {};
    for (const channel of await this.textChannels(guildId, botToken)) {
      try {
        const { messages } = await this.channelHistory(channel.id, botToken, since);
        for (const msg of messages) {
          const a = msg.author;
          if (!a?.id || a.bot) continue;
          const entry = (byAuthor[a.id] ||= {
            id: a.id,
            name: a.global_name || a.username || a.id,
            ...(a.avatar ? { avatar: `https://cdn.discordapp.com/avatars/${a.id}/${a.avatar}.png` } : {}),
            messages: 0,
          });
          entry.messages++;
        }
      } catch {
        // No access to this channel: skip it.
      }
    }
    return Object.values(byAuthor)
      .sort((a, b) => b.messages - a.messages)
      .slice(0, limit);
  }

  // Assignable roles: not @everyone and not managed by an integration/bot.
  async guildRoles(guildId: string, botToken: string): Promise<{ id: string; name: string }[]> {
    const roles = (await (
      await this.fetch(`https://discord.com/api/guilds/${guildId}/roles`, {
        headers: { Authorization: `Bot ${botToken}` },
      })
    ).json()) as any[];
    return (roles || [])
      .filter((r) => r.id !== guildId && !r.managed)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: String(r.id), name: r.name }));
  }

  // Moderation (bot needs Kick Members / Manage Roles in the server).
  async kickMember(guildId: string, botToken: string, userId: string): Promise<void> {
    await this.fetch(`https://discord.com/api/guilds/${guildId}/members/${userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bot ${botToken}` },
    });
  }

  async setMemberRole(
    guildId: string,
    botToken: string,
    userId: string,
    roleId: string,
    add: boolean
  ): Promise<void> {
    await this.fetch(
      `https://discord.com/api/guilds/${guildId}/members/${userId}/roles/${roleId}`,
      {
        method: add ? 'PUT' : 'DELETE',
        headers: { Authorization: `Bot ${botToken}` },
      }
    );
  }

  override handleErrors(
    body: string
  ):
    | { type: 'refresh-token' | 'bad-body' | 'retry'; value: string }
    | undefined {
    if (body.includes('50001')) {
      return {
        type: 'bad-body',
        value: "Bot doesn't have access to this channel",
      };
    }

    if (body.includes('50013')) {
      return {
        type: 'bad-body',
        value: 'Bot lacks permission to send messages in this channel',
      };
    }

    if (body.includes('10003')) {
      return {
        type: 'bad-body',
        value: 'Channel no longer exists',
      };
    }

    if (body.includes('40005')) {
      return {
        type: 'bad-body',
        value: "Attachment exceeds Discord's size limit",
      };
    }

    if (body.includes('20028')) {
      return {
        type: 'retry',
        value: 'Rate limited by Discord',
      };
    }

    return undefined;
  }
}

// ---- provider-kernel module (relocated step 7.5.1) ----
import {
  ProviderModule as __ProviderModule,
  SocialProviderKernelAdapter as __Bridge,
  PROVIDER_CAPABILITIES as __CAPS,
} from '@postmill-ai/provider-kernel';

const __adapter = new DiscordProvider();

export const discordSocialModule: __ProviderModule<any, any> = {
  metadata: providerMetadata,
  manifest: {
    domain: 'social',
    providerId: __adapter.identifier,
    version: 'v1',
    displayName: __adapter.name,
    status: 'active',
    credentialFields: [],
    capabilities: (__CAPS as any)[__adapter.identifier] || {},
  },
  create: (ctx) => new __Bridge(__adapter, ctx),
};
