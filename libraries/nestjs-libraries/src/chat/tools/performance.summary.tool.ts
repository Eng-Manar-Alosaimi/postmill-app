import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { AnalyticsInsightsService } from '@postmill-ai/nestjs-libraries/analytics/analytics-insights.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/**
 * The dashboards' written "what happened / what to do" summary, for one
 * channel or across every connected account.
 */
@Injectable()
export class PerformanceSummaryTool implements AgentToolInterface {
  constructor(private _insightsService: AnalyticsInsightsService) {}
  name = 'performanceSummary';

  run() {
    return createTool({
      id: 'performanceSummary',
      description:
        'Returns a written summary of what happened and what to do next, for one channel or for all channels, over a date range. ' +
        'Includes findings (metric changes, top post, best time, best/worst channel), suggested actions and an AI narrative when AI is configured. ' +
        'Use this when the user asks "what happened on my account this week", "how did I do", or "what should I do next".',
      mcp: {
        annotations: {
          title: 'Performance Summary',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        from: z.string().describe('Start date (ISO 8601, e.g. 2024-01-01)'),
        to: z.string().describe('End date (ISO 8601, e.g. 2024-01-31)'),
        integrationId: z
          .string()
          .optional()
          .describe('One channel id for a single-channel summary; omit for all channels'),
        tz: z.string().optional().describe('Optional IANA time zone for best times, e.g. Asia/Riyadh'),
        lang: z.string().optional().describe('Optional locale code for the AI narrative, e.g. "ar"'),
      }),
      outputSchema: z.object({
        findings: z.array(z.any()),
        actions: z.array(z.any()),
        engagement: z.any(),
        ai: z.object({ status: z.string(), text: z.string().optional() }),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any) as unknown as Organization;
        const opts = { tz: inputData.tz, lang: inputData.lang };
        if (inputData.integrationId) {
          return await this._insightsService.getChannelSummary(
            org,
            inputData.integrationId,
            inputData.from,
            inputData.to,
            opts
          );
        }
        return await this._insightsService.getOrgSummary(org, inputData.from, inputData.to, [], opts);
      },
    });
  }
}
