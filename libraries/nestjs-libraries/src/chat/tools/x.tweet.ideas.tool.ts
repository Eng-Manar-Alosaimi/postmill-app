import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { XTrendsService } from '@postmill-ai/nestjs-libraries/analytics/x-trends.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/**
 * Three AI-written tweet ideas for one trend. Only text comes back: nothing is
 * posted or scheduled — publishing goes through schedulePostTool and its
 * confirmation.
 */
@Injectable()
export class XTweetIdeasTool implements AgentToolInterface {
  constructor(private _xTrendsService: XTrendsService) {}
  name = 'xTweetIdeas';

  run() {
    return createTool({
      id: 'xTweetIdeas',
      description:
        'Writes 3 tweet ideas (each under 280 characters) about one trending topic for a connected X channel. ' +
        'Use after xTrends, or when the user asks for a tweet about a trend or hashtag. Nothing is posted.',
      mcp: {
        annotations: {
          title: 'Tweet Ideas for a Trend',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
        trend: z.string().describe('The trend name or hashtag to write about'),
        lang: z
          .string()
          .optional()
          .describe('Optional locale code for the tweets, e.g. "ar" or "en". Defaults to the trend language'),
      }),
      outputSchema: z.object({
        suggestions: z.array(z.string()),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any) as unknown as Organization;
        return await this._xTrendsService.suggestTweets(
          org,
          inputData.integrationId,
          inputData.trend,
          inputData.lang
        );
      },
    });
  }
}
