import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { TiktokActionsService } from '@postmill-ai/nestjs-libraries/analytics/tiktok-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Writes a short TikTok caption with hashtags. Text only. */
@Injectable()
export class TiktokCaptionTool implements AgentToolInterface {
  constructor(private _tt: TiktokActionsService) {}
  name = 'tiktokCaption';

  run() {
    return createTool({
      id: 'tiktokCaption',
      description:
        'Writes a short TikTok caption (under 150 characters, with a hook or question) and 3-6 hashtags for a video. ' +
        'Nothing is posted: show it to the user; to publish, use schedulePostTool with the video.',
      mcp: {
        annotations: {
          title: 'Write a TikTok Caption',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The TikTok channel id (from integrationList)'),
        about: z.string().describe('What the video is about'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the topic language'),
      }),
      outputSchema: z.object({
        caption: z.string(),
        hashtags: z.array(z.string()),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._tt.writeCaption(org.id, inputData.integrationId, inputData.about, inputData.lang);
      },
    });
  }
}
