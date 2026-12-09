import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { XActionsService } from '@postmill-ai/nestjs-libraries/analytics/x-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Recent posts that mention the user's X account. Read-only; X bills each read, so the service caches it 15 minutes. */
@Injectable()
export class XMentionsTool implements AgentToolInterface {
  constructor(private _x: XActionsService) {}
  name = 'xMentions';

  run() {
    return createTool({
      id: 'xMentions',
      description:
        'Returns the latest posts on X that mention the user\'s X account (up to 20), with author, link and likes/replies/reposts. ' +
        'Use it for "who mentioned me" or "what are people saying to me". ' +
        'Each call costs X API credit: do not call it again in the same conversation.',
      mcp: {
        annotations: {
          title: 'X Mentions',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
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
        return await this._x.mentions(org.id, inputData.integrationId);
      },
    });
  }
}
