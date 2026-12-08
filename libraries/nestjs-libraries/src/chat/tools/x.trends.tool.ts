import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { XTrendsService } from '@postmill-ai/nestjs-libraries/analytics/x-trends.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/**
 * What is trending for a connected X account (the X dashboard's trends agent).
 * Read-only: X bills each trends read, so the service caches it for 3 hours.
 */
@Injectable()
export class XTrendsTool implements AgentToolInterface {
  constructor(private _xTrendsService: XTrendsService) {}
  name = 'xTrends';

  run() {
    return createTool({
      id: 'xTrends',
      description:
        'Returns what is trending on X for a connected X channel (personalized when possible, otherwise Saudi Arabia). ' +
        'Use this when the user asks "what is trending", "trends on X" or wants ideas from trends. ' +
        'Needs the X channel id from integrationList.',
      mcp: {
        annotations: {
          title: 'X Trends',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The X channel id (from integrationList)'),
      }),
      outputSchema: z.object({
        source: z.enum(['personalized', 'location']),
        trends: z.array(
          z.object({
            name: z.string(),
            volume: z.string().optional(),
            category: z.string().optional(),
          })
        ),
        fetchedAt: z.string(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any) as unknown as Organization;
        return await this._xTrendsService.getTrends(org, inputData.integrationId);
      },
    });
  }
}
