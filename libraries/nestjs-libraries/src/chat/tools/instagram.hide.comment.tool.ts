import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { InstagramActionsService } from '@postmill-ai/nestjs-libraries/analytics/instagram-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Hides or unhides a comment on the user's Instagram post. Outward: the user confirms first. */
@Injectable()
export class InstagramHideCommentTool implements AgentToolInterface {
  constructor(private _ig: InstagramActionsService) {}
  name = 'instagramHideComment';

  run() {
    return createTool({
      id: 'instagramHideComment',
      description:
        'Hides (or unhides) one comment on the user\'s Instagram post: hidden comments stay visible only to their author. ' +
        'Outward action: call it only after the user explicitly confirmed. Take the comment id from commentsInbox.',
      mcp: {
        annotations: {
          title: 'Hide an Instagram Comment',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The Instagram channel id (from integrationList)'),
        commentId: z.string().describe('The comment id from commentsInbox (its id field, not platformCommentId)'),
        hide: z.boolean().default(true).describe('true to hide, false to show it again'),
      }),
      outputSchema: z.object({
        hidden: z.boolean(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._ig.hideComment(org.id, inputData.integrationId, inputData.commentId, inputData.hide ?? true);
      },
    });
  }
}
