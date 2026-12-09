import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { InstagramActionsService } from '@postmill-ai/nestjs-libraries/analytics/instagram-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Deletes a comment from the user's Instagram post, permanently. The user confirms first. */
@Injectable()
export class InstagramDeleteCommentTool implements AgentToolInterface {
  constructor(private _ig: InstagramActionsService) {}
  name = 'instagramDeleteComment';

  run() {
    return createTool({
      id: 'instagramDeleteComment',
      description:
        'Deletes one comment from the user\'s Instagram post, permanently. ' +
        'Destructive: call it only after the user explicitly confirmed which comment. Prefer instagramHideComment for spam or rude comments. ' +
        'Take the comment id from commentsInbox.',
      mcp: {
        annotations: {
          title: 'Delete an Instagram Comment',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The Instagram channel id (from integrationList)'),
        commentId: z.string().describe('The comment id from commentsInbox (its id field, not platformCommentId)'),
      }),
      outputSchema: z.object({
        deleted: z.boolean(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._ig.deleteComment(org.id, inputData.integrationId, inputData.commentId);
      },
    });
  }
}
