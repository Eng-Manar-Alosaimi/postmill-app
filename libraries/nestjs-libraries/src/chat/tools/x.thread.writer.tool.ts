import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { XActionsService } from '@postmill-ai/nestjs-libraries/analytics/x-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Writes an X thread about a topic. Only text comes back: posting goes through schedulePostTool and its confirmation. */
@Injectable()
export class XThreadWriterTool implements AgentToolInterface {
  constructor(private _x: XActionsService) {}
  name = 'xThreadWriter';

  run() {
    return createTool({
      id: 'xThreadWriter',
      description:
        'Writes an X thread (2-10 tweets, each under 280 characters) about a topic, idea or pasted text for the user\'s X channel. ' +
        'Nothing is posted: show it to the user. To publish it, use schedulePostTool with the first tweet as the post ' +
        'and the rest as its comments.',
      mcp: {
        annotations: {
          title: 'Write an X Thread',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
        topic: z.string().describe('What the thread is about: an idea, a summary or pasted text'),
        tweets: z.number().int().min(2).max(10).default(5).describe('How many tweets (2-10)'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the topic language'),
      }),
      outputSchema: z.object({
        thread: z.array(z.string()),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._x.writeThread(org.id, inputData.integrationId, inputData.topic, inputData.tweets ?? 5, inputData.lang);
      },
    });
  }
}
