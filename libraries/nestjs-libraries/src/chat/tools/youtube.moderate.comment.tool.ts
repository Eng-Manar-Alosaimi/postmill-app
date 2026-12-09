import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { YoutubeActionsService } from '@postmill-ai/nestjs-libraries/analytics/youtube-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Holds a YouTube comment for review, hides it, or publishes it again. Outward: the user confirms first. */
@Injectable()
export class YoutubeModerateCommentTool implements AgentToolInterface {
  constructor(private _yt: YoutubeActionsService) {}
  name = 'youtubeModerateComment';

  run() {
    return createTool({
      id: 'youtubeModerateComment',
      description:
        'Moderates one comment on the user\'s YouTube video: heldForReview (moves it to Held for review), rejected (hides it from the video) ' +
        'or published (shows it again). Use rejected for spam or abuse. Outward action: call it only after the user confirmed. ' +
        'Take the comment id from commentsInbox. (YouTube does not let apps like comments.)',
      mcp: {
        annotations: {
          title: 'Moderate a YouTube Comment',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The YouTube channel id (from integrationList)'),
        commentId: z.string().describe('The comment id from commentsInbox (its id field, not platformCommentId)'),
        status: z.enum(['heldForReview', 'rejected', 'published']).describe('heldForReview, rejected (hide) or published'),
      }),
      outputSchema: z.object({
        status: z.string(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._yt.moderateComment(org.id, inputData.integrationId, inputData.commentId, inputData.status);
      },
    });
  }
}
