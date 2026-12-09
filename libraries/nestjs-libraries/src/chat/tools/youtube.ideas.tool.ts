import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { YoutubeActionsService } from '@postmill-ai/nestjs-libraries/analytics/youtube-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Suggests YouTube video and Shorts ideas. Text only. */
@Injectable()
export class YoutubeIdeasTool implements AgentToolInterface {
  constructor(private _yt: YoutubeActionsService) {}
  name = 'youtubeIdeas';

  run() {
    return createTool({
      id: 'youtubeIdeas',
      description:
        'Suggests YouTube video or Shorts ideas for a topic or goal: working title, format, the hook for the first 5 seconds, an outline and why people would click. ' +
        'Suggestions only; nothing is published.',
      mcp: {
        annotations: {
          title: 'YouTube Video Ideas',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The YouTube channel id (from integrationList)'),
        about: z.string().describe('The topic, product or goal'),
        format: z.enum(['any', 'video', 'short']).default('any').describe('Long videos, Shorts, or any'),
        count: z.number().int().min(1).max(10).default(5).describe('How many ideas (1-10)'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the description language'),
      }),
      outputSchema: z.object({
        ideas: z.array(z.object({ title: z.string(), format: z.string(), hook: z.string(), outline: z.array(z.string()), why: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._yt.ideas(org.id, inputData.integrationId, inputData.about, inputData.format ?? 'any', inputData.count ?? 5, inputData.lang);
      },
    });
  }
}
