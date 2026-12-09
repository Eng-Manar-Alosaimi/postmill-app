import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { VideoToolsService } from '@postmill-ai/nestjs-libraries/media/video-tools/video-tools.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, parseUser, requireWrite } from './tool.helpers';

/**
 * Long video → shorts, step 1: transcribe the video and let the AI pick the
 * best standalone moments. Nothing is cut yet — the user picks which moments
 * to cut with videoShortClips. Uses AI credits (speech-to-text + a model call),
 * so it is guarded as a write.
 */
@Injectable()
export class VideoHighlightsTool implements AgentToolInterface {
  constructor(private _videoTools: VideoToolsService) {}
  name = 'videoHighlights';

  run() {
    return createTool({
      id: 'videoHighlights',
      description:
        'Finds the best moments in a long video from the media library to turn into short clips (15-90 seconds each), with a title and reason for each. ' +
        'Use this when the user wants shorts/reels/clips from a long video. Get the fileId from filesSearch. Uses AI credits; nothing is cut yet.',
      mcp: {
        annotations: {
          title: 'Find Short-Clip Moments in a Video',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        fileId: z.string().describe('The video file id in the media library (from filesSearch)'),
      }),
      outputSchema: z.object({
        clips: z.array(
          z.object({
            startSec: z.number(),
            endSec: z.number(),
            title: z.string(),
            reason: z.string(),
          })
        ),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        const user = parseUser(context as any);
        await this._videoTools.assertEnabled(org.id);
        return await this._videoTools.findHighlights(org.id, user.id, inputData.fileId);
      },
    });
  }
}
