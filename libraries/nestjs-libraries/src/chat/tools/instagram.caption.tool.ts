import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { InstagramActionsService } from '@postmill-ai/nestjs-libraries/analytics/instagram-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Writes an Instagram caption with hashtags. Text only: posting goes through schedulePostTool. */
@Injectable()
export class InstagramCaptionTool implements AgentToolInterface {
  constructor(private _ig: InstagramActionsService) {}
  name = 'instagramCaption';

  run() {
    return createTool({
      id: 'instagramCaption',
      description:
        'Writes an Instagram caption (hook first line, short paragraphs, call to action) and 8-15 hashtags for a post, reel, carousel or story. ' +
        'Nothing is posted: show it to the user; to publish, use schedulePostTool with the media.',
      mcp: {
        annotations: {
          title: 'Write an Instagram Caption',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The Instagram channel id (from integrationList)'),
        about: z.string().describe('What the post is about, or the draft to improve'),
        format: z.enum(['post', 'reel', 'carousel', 'story']).default('post').describe('The kind of Instagram post'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the description language'),
      }),
      outputSchema: z.object({
        caption: z.string(),
        hashtags: z.array(z.string()),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._ig.writeCaption(org.id, inputData.integrationId, inputData.about, inputData.format ?? 'post', inputData.lang);
      },
    });
  }
}
