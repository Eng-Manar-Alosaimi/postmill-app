import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { XActionsService } from '@postmill-ai/nestjs-libraries/analytics/x-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Recent posts on X matching a word, phrase or hashtag. Read-only; cached 15 minutes per query. */
@Injectable()
export class XSearchTool implements AgentToolInterface {
  constructor(private _x: XActionsService) {}
  name = 'xSearch';

  run() {
    return createTool({
      id: 'xSearch',
      description:
        'Searches recent posts on X (last 7 days) for a word, phrase, #hashtag or @account and returns up to 10, ' +
        'with author, link and likes/replies/reposts. ' +
        'Use it for "what are people saying about my brand / a competitor / #hashtag". Each call costs X API credit.',
      mcp: {
        annotations: {
          title: 'Search X',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
        query: z.string().describe('What to search: a word, a phrase in quotes, a #hashtag or an @account'),
      }),
      outputSchema: z.object({
        posts: z.array(z.object({
            id: z.string(),
            text: z.string(),
            createdAt: z.string().optional(),
            url: z.string(),
            author: z.object({ username: z.string(), name: z.string() }).optional(),
            likes: z.number().optional(),
            replies: z.number().optional(),
            reposts: z.number().optional(),
          })),
        fetchedAt: z.string(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._x.search(org.id, inputData.integrationId, inputData.query);
      },
    });
  }
}
