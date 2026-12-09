import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { YoutubeActionsService } from '@postmill-ai/nestjs-libraries/analytics/youtube-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireRead } from './tool.helpers';

/** Lists the playlists of the user's YouTube channel. Read-only. */
@Injectable()
export class YoutubePlaylistsTool implements AgentToolInterface {
  constructor(private _yt: YoutubeActionsService) {}
  name = 'youtubePlaylists';

  run() {
    return createTool({
      id: 'youtubePlaylists',
      description:
        'Lists the playlists on the user\'s YouTube channel with their id, title, number of videos, privacy and link.',
      mcp: {
        annotations: {
          title: 'YouTube Playlists',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The YouTube channel id (from integrationList)'),
      }),
      outputSchema: z.object({
        playlists: z.array(z.object({ id: z.string(), title: z.string(), videos: z.number(), privacy: z.string().optional(), url: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireRead(context as any);
        const org = parseOrg(context as any);
        return await this._yt.playlists(org.id, inputData.integrationId);
      },
    });
  }
}
