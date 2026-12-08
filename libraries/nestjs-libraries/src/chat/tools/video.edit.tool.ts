import { AgentToolInterface } from '@postmill-ai/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { VideoToolsService } from '@postmill-ai/nestjs-libraries/media/video-tools/video-tools.service';
import { checkAuth } from '@postmill-ai/nestjs-libraries/chat/auth.context';
import { parseOrg, parseUser, requireWrite } from './tool.helpers';

/**
 * Quick video edits from the Video tools section: cut silences, clean up the
 * audio, or make per-platform versions. Each output is a queued render job
 * (poll with mediaJobStatus) saved to the media library.
 */
@Injectable()
export class VideoEditTool implements AgentToolInterface {
  constructor(private _videoTools: VideoToolsService) {}
  name = 'videoEdit';

  run() {
    return createTool({
      id: 'videoEdit',
      description:
        'Edits a video from the media library: "silenceCut" removes silent parts, "audioCleanup" cleans the sound, ' +
        '"platformVersions" makes a version per platform format (presetIds: tiktok, reels, shorts, square, landscape). ' +
        'Each output is a render job: poll it with mediaJobStatus. Results are saved to the media library; nothing is posted.',
      mcp: {
        annotations: {
          title: 'Edit a Video',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        fileId: z.string().describe('The video file id (from filesSearch)'),
        operation: z.enum(['silenceCut', 'audioCleanup', 'platformVersions']),
        presetIds: z
          .array(z.enum(['tiktok', 'reels', 'shorts', 'square', 'landscape']))
          .optional()
          .describe('Required for platformVersions: the formats to make'),
      }),
      outputSchema: z.object({
        jobs: z.array(z.object({ jobId: z.string(), presetId: z.string().optional() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        requireWrite(context as any);
        const org = parseOrg(context as any);
        const user = parseUser(context as any);
        await this._videoTools.assertEnabled(org.id);
        const { fileId, operation } = inputData;
        if (operation === 'platformVersions') {
          return await this._videoTools.platformVersions(org.id, user.id, fileId, inputData.presetIds ?? []);
        }
        const job =
          operation === 'silenceCut'
            ? await this._videoTools.silenceCut(org.id, user.id, fileId)
            : await this._videoTools.audioCleanup(org.id, user.id, fileId);
        return { jobs: [{ jobId: job.jobId }] };
      },
    });
  }
}
