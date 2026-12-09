import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { InstagramActionsService } from '@postmill-ai/nestjs-libraries/analytics/instagram-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Posts in which other accounts tagged the user's Instagram account. Read-only. */
@Injectable()
export class InstagramTaggedTool implements AgentToolInterface {
  constructor(private _ig: InstagramActionsService) {}
  name = 'instagramTagged';

  run() {
    return createTool({
      id: 'instagramTagged',
      description:
        'Returns recent Instagram posts in which other accounts tagged the user\'s Instagram account (up to 20), ' +
        'with the author, caption, link, likes and comments. Use it for "who tagged me" or "mentions on Instagram". ' +
        'Works on Instagram channels connected through Facebook.',
      mcp: {
        annotations: {
          title: 'Instagram Tagged Posts',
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
        posts: z.array(z.object({ id: z.string(), caption: z.string(), mediaType: z.string().optional(), url: z.string().optional(), createdAt: z.string().optional(), username: z.string().optional(), likes: z.number().optional(), comments: z.number().optional() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._ig.tagged(org.id, inputData.integrationId);
      },
    });
  }
}
