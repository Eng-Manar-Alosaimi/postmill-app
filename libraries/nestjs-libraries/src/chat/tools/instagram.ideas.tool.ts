import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { InstagramActionsService } from '@postmill-ai/nestjs-libraries/analytics/instagram-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Suggests Instagram reel, carousel and post ideas. Text only. */
@Injectable()
export class InstagramIdeasTool implements AgentToolInterface {
  constructor(private _ig: InstagramActionsService) {}
  name = 'instagramIdeas';

  run() {
    return createTool({
      id: 'instagramIdeas',
      description:
        'Suggests Instagram content ideas (reels, carousels, posts or stories) for a topic or goal: title, format, hook, what to show and caption angle for each. ' +
        'Suggestions only; nothing is posted.',
      mcp: {
        annotations: {
          title: 'Instagram Content Ideas',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The Instagram channel id (from integrationList)'),
        about: z.string().describe('The topic, product or goal'),
        format: z.enum(['any', 'reel', 'carousel', 'post', 'story']).default('any').describe('Only ideas of this kind, or any'),
        count: z.number().int().min(1).max(10).default(5).describe('How many ideas (1-10)'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the description language'),
      }),
      outputSchema: z.object({
        ideas: z.array(z.object({ title: z.string(), format: z.string(), hook: z.string(), show: z.string(), caption: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._ig.contentIdeas(org.id, inputData.integrationId, inputData.about, inputData.format ?? 'any', inputData.count ?? 5, inputData.lang);
      },
    });
  }
}
