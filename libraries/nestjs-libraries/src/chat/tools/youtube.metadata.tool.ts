import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { YoutubeActionsService } from '@postmill-ai/nestjs-libraries/analytics/youtube-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Writes YouTube titles, a description, tags and a thumbnail idea. Text only. */
@Injectable()
export class YoutubeMetadataTool implements AgentToolInterface {
  constructor(private _yt: YoutubeActionsService) {}
  name = 'youtubeMetadata';

  run() {
    return createTool({
      id: 'youtubeMetadata',
      description:
        'Writes YouTube metadata for a video or Short: 3 title options, a description, 10-15 tags and a thumbnail idea (scene + overlay text). ' +
        'Nothing is published: show it to the user. To make the thumbnail image, hand the thumbnail idea to the media specialist; ' +
        'to publish, use schedulePostTool with the video.',
      mcp: {
        annotations: {
          title: 'Write YouTube Title, Description and Tags',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The YouTube channel id (from integrationList)'),
        about: z.string().describe('What the video is about, a script or a summary'),
        format: z.enum(['video', 'short']).default('video').describe('A long video or a Short'),
        lang: z.string().optional().describe('Optional locale code such as ar or en. Defaults to the description language'),
      }),
      outputSchema: z.object({
        titles: z.array(z.string()),
        description: z.string(),
        tags: z.array(z.string()),
        thumbnail: z.object({ scene: z.string(), text: z.string() }),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._yt.writeMetadata(org.id, inputData.integrationId, inputData.about, inputData.format ?? 'video', inputData.lang);
      },
    });
  }
}
