import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { XActionsService } from '@postmill-ai/nestjs-libraries/analytics/x-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Reposts (retweets) an X post from the user's X account. Outward: the user confirms first. */
@Injectable()
export class XRepostTool implements AgentToolInterface {
  constructor(private _x: XActionsService) {}
  name = 'xRepost';

  run() {
    return createTool({
      id: 'xRepost',
      description:
        'Reposts (retweets) one X post from the user\'s X account right away. ' +
        'Outward action: call it only after the user explicitly confirmed.',
      mcp: {
        annotations: {
          title: 'Repost on X',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
        tweetId: z.string().describe('The X post id, or its link (x.com/<user>/status/<id>)'),
      }),
      outputSchema: z.object({
        reposted: z.boolean(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._x.repost(org.id, inputData.integrationId, inputData.tweetId);
      },
    });
  }
}
