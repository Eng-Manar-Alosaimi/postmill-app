import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { YoutubeActionsService } from '@postmill-ai/nestjs-libraries/analytics/youtube-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** How long viewers watch one YouTube video and where they leave. Read-only. */
@Injectable()
export class YoutubeRetentionTool implements AgentToolInterface {
  constructor(private _yt: YoutubeActionsService) {}
  name = 'youtubeRetention';

  run() {
    return createTool({
      id: 'youtubeRetention',
      description:
        'Returns a retention report for one video on the user\'s YouTube channel: views, average view duration and percentage, ' +
        'and a short curve of the percent of viewers still watching at each point of the video. ' +
        'Use it for "where do people stop watching" or "how good is my retention". YouTube takes 1-2 days to have the numbers.',
      mcp: {
        annotations: {
          title: 'YouTube Retention Report',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The YouTube channel id (from integrationList)'),
        video: z.string().describe('The YouTube video id or its link (watch, youtu.be or shorts link)'),
        days: z.number().int().min(1).max(365).default(28).describe('Look-back window in days'),
      }),
      outputSchema: z.object({
        videoId: z.string(),
        days: z.number(),
        title: z.string().optional(),
        duration: z.string().optional(),
        views: z.number(),
        averageViewSeconds: z.number(),
        averageViewPercent: z.number(),
        curve: z.array(z.object({ atPercent: z.number(), stillWatchingPercent: z.number() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._yt.retention(org.id, inputData.integrationId, inputData.video, inputData.days ?? 28);
      },
    });
  }
}
