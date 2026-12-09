import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { DiscordInsightsService } from '@postmill-ai/nestjs-libraries/analytics/discord-insights.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** The most active members of a connected Discord server (read-only). */
@Injectable()
export class DiscordTopMembersTool implements AgentToolInterface {
  constructor(private _discordInsightsService: DiscordInsightsService) {}
  name = 'discordTopMembers';

  run() {
    return createTool({
      id: 'discordTopMembers',
      description:
        'Returns the most active members (by messages) of a connected Discord server over the last N days. ' +
        'Use this when the user asks who is most active on their Discord server. Needs the Discord channel id from integrationList.',
      mcp: {
        annotations: {
          title: 'Discord Top Members',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The Discord channel id (from integrationList)'),
        days: z.number().int().min(1).max(90).default(7).describe('How many days back to look (1-90)'),
      }),
      outputSchema: z.object({
        members: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            avatar: z.string().optional(),
            messages: z.number(),
          })
        ),
        fetchedAt: z.string(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any) as unknown as Organization;
        return await this._discordInsightsService.getTopMembers(
          org,
          inputData.integrationId,
          inputData.days ?? 7
        );
      },
    });
  }
}
