import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { VideoToolsService } from '@postmill-ai/nestjs-libraries/media/video-tools/video-tools.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, parseUser, requireWrite } from './tool.helpers';

/**
 * Long video → shorts, step 2: cut the chosen moments into vertical clips.
 * Each clip is a queued render job (one video export each); poll with
 * mediaJobStatus. The clips land in the media library — nothing is posted.
 */
@Injectable()
export class VideoShortClipsTool implements AgentToolInterface {
  constructor(private _videoTools: VideoToolsService) {}
  name = 'videoShortClips';

  run() {
    return createTool({
      id: 'videoShortClips',
      description:
        'Cuts chosen moments of a video into vertical short clips (9:16) saved to the media library. ' +
        'Use after videoHighlights once the user picked the moments. Each clip is a render job: poll it with mediaJobStatus. Nothing is posted.',
      mcp: {
        annotations: {
          title: 'Cut Short Clips from a Video',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        fileId: z.string().describe('The source video file id (from filesSearch)'),
        clips: z
          .array(
            z.object({
              startSec: z.number().describe('Clip start in seconds'),
              endSec: z.number().describe('Clip end in seconds (1-90 seconds after start)'),
            })
          )
          .min(1)
          .max(6)
          .describe('The moments to cut (at most 6)'),
      }),
      outputSchema: z.object({
        jobs: z.array(z.object({ startSec: z.number(), endSec: z.number(), jobId: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        const user = parseUser(context as any);
        await this._videoTools.assertEnabled(org.id);
        return await this._videoTools.shortClips(org.id, user.id, inputData.fileId, inputData.clips);
      },
    });
  }
}
