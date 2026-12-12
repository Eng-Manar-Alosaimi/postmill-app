import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { YoutubeActionsService } from '@postmill-ai/nestjs-libraries/analytics/youtube-actions.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, requireWrite } from './tool.helpers';

/** Adds a video to one of the user's YouTube playlists. Outward: the user confirms first. */
@Injectable()
export class YoutubePlaylistAddTool implements AgentToolInterface {
  constructor(private _yt: YoutubeActionsService) {}
  name = 'youtubePlaylistAdd';

  run() {
    return createTool({
      id: 'youtubePlaylistAdd',
      description:
        'Adds one video to one of the user\'s YouTube playlists right away. ' +
        'Outward action: call it only after the user confirmed. Take the playlist id from youtubePlaylists.',
      mcp: {
        annotations: {
          title: 'Add a Video to a YouTube Playlist',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        integrationId: z.string().describe('The YouTube channel id (from integrationList)'),
        playlistId: z.string().describe('The playlist id (from youtubePlaylists) or its link'),
        video: z.string().describe('The YouTube video id or its link (watch, youtu.be or shorts link)'),
      }),
      outputSchema: z.object({
        added: z.boolean(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        return await this._yt.addToPlaylist(org.id, inputData.integrationId, inputData.playlistId, inputData.video);
      },
    });
  }
}
