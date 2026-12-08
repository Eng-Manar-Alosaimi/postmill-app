import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { SocialCommentsService } from '@postmill-ai/nestjs-libraries/database/prisma/social-comments/social.comments.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/**
 * Writes an AI reply draft for a synced comment and saves it as `pending` in
 * the comments inbox. Nothing is sent: the person approves, edits or rejects
 * the draft in the inbox, which is the only path that sends it.
 */
@Injectable()
export class CommentReplyDraftTool implements AgentToolInterface {
  constructor(private _socialCommentsService: SocialCommentsService) {}
  name = 'commentReplyDraft';

  run() {
    return createTool({
      id: 'commentReplyDraft',
      description:
        'Writes an AI reply draft for one synced comment and saves it in the comments inbox as waiting for approval. ' +
        'Nothing is sent: the user approves or edits it in the inbox. ' +
        'Use this when the user asks to "draft replies" or "prepare answers" to comments; get postId and commentId from commentsInbox.',
      mcp: {
        annotations: {
          title: 'Draft a Reply to a Comment',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        postId: z.string().describe('The post id the comment belongs to'),
        commentId: z.string().describe('The comment id to draft a reply for'),
      }),
      outputSchema: z.object({
        aiDraft: z.string(),
        aiDraftStatus: z.string(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._socialCommentsService.suggestReplyDraft(
          org.id,
          inputData.postId,
          inputData.commentId
        );
      },
    });
  }
}
