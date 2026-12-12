import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { InstagramActionsService } from '@postmill-ai/nestjs-libraries/analytics/instagram-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** The account's live Instagram stories with reach, views, replies and shares. Read-only. */
@Injectable()
export class InstagramStoriesTool implements AgentToolInterface {
  constructor(private _ig: InstagramActionsService) {}
  name = 'instagramStories';

  run() {
    return createTool({
      id: 'instagramStories',
      description:
        'Returns the user\'s Instagram stories from the last 24 hours with their insights (reach, views, replies, shares, total interactions). ' +
        'Instagram only keeps story insights while the story is live, so older stories are not available. ' +
        'A story seen by very few people may have no numbers.',
      mcp: {
        annotations: {
          title: 'Instagram Story Insights',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The Instagram channel id (from integrationList)'),
      }),
      outputSchema: z.object({
        stories: z.array(z.object({ id: z.string(), mediaType: z.string().optional(), url: z.string().optional(), createdAt: z.string().optional(), metrics: z.record(z.string(), z.number()) })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._ig.stories(org.id, inputData.integrationId);
      },
    });
  }
}
