import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { XActionsService } from '@postmill-ai/nestjs-libraries/analytics/x-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Publishes a quote post on X right away. Outward: the user confirms the exact text first. */
@Injectable()
export class XQuoteTool implements AgentToolInterface {
  constructor(private _x: XActionsService) {}
  name = 'xQuote';

  run() {
    return createTool({
      id: 'xQuote',
      description:
        'Publishes a quote post on X right away: the user\'s text with another X post quoted under it. ' +
        'Outward action: show the exact text and get explicit confirmation first. ' +
        'To publish it later instead, use schedulePostTool.',
      mcp: {
        annotations: {
          title: 'Quote a Post on X',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
        tweetId: z.string().describe('The X post id, or its link (x.com/<user>/status/<id>)'),
        text: z.string().max(280).describe('The quote text (plain text, under 280 characters)'),
      }),
      outputSchema: z.object({
        id: z.string(),
        url: z.string(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._x.quote(org.id, inputData.integrationId, inputData.tweetId, inputData.text);
      },
    });
  }
}
