import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { TiktokActionsService } from '@postmill-ai/nestjs-libraries/analytics/tiktok-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Suggests TikTok video ideas with a hook and a short script. Text only. */
@Injectable()
export class TiktokIdeasTool implements AgentToolInterface {
  constructor(private _tt: TiktokActionsService) {}
  name = 'tiktokIdeas';

  run() {
    return createTool({
      id: 'tiktokIdeas',
      description:
        'Suggests TikTok video ideas for a topic or goal: title, the hook for the first 2 seconds, a short script in beats, ' +
        'on-screen text and a sound idea. Suggestions only; nothing is posted.',
      mcp: {
        annotations: {
          title: 'TikTok Video Ideas',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The TikTok channel id (from integrationList)'),
        about: z.string().describe('The topic, product or goal'),
        count: z.number().int().min(1).max(10).default(3).describe('How many ideas (1-10)'),
        seconds: z.number().int().min(10).max(180).default(30).describe('Target video length in seconds'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the topic language'),
      }),
      outputSchema: z.object({
        ideas: z.array(z.object({ title: z.string(), hook: z.string(), script: z.array(z.string()), onScreenText: z.string(), sound: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._tt.ideas(org.id, inputData.integrationId, inputData.about, inputData.count ?? 3, inputData.seconds ?? 30, inputData.lang);
      },
    });
  }
}
