import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { XActionsService } from '@postmill-ai/nestjs-libraries/analytics/x-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Deletes one published post from the user's X account, permanently. The user confirms first. */
@Injectable()
export class XDeleteTweetTool implements AgentToolInterface {
  constructor(private _x: XActionsService) {}
  name = 'xDeleteTweet';

  run() {
    return createTool({
      id: 'xDeleteTweet',
      description:
        'Deletes one already-published post from the user\'s X account, permanently. ' +
        'Destructive: call it only after the user explicitly confirmed which post. ' +
        'For posts still in the calendar use deletePost instead.',
      mcp: {
        annotations: {
          title: 'Delete a Post on X',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
        tweetId: z.string().describe('The X post id, or its link (x.com/<user>/status/<id>)'),
      }),
      outputSchema: z.object({
        deleted: z.boolean(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._x.deleteTweet(org.id, inputData.integrationId, inputData.tweetId);
      },
    });
  }
}
