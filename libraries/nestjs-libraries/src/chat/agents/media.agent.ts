import { Injectable } from '@nestjs/common';
import {
  specialistCommsRules,
  specialistPreamble,
} from '@postmill-ai/nestjs-libraries/chat/agents/comms-surface';
import { Agent } from '@mastra/core/agent';
import { AIModelProvider } from '@postmill-ai/nestjs-libraries/ai/ai-model.provider';
import { resolveOrgIdFromModelContext } from '@postmill-ai/nestjs-libraries/chat/agents/resolve-org-context';
import { pickTools } from '@postmill-ai/nestjs-libraries/chat/agents/specialist-tool-subset';

export const MEDIA_TOOL_NAMES = [
  'listMediaProviders',
  'listMediaModels',
  'mediaStudioGenerate',
  'mediaJobStatus',
  'generateImageTool',
  'generateVideoTool',
  'uploadFromUrlTool',
  'designerDesign',
  'filesSearch',
  'stockSearch',
  'videoHighlights',
  'videoShortClips',
  'videoEdit',
];

@Injectable()
export class MediaAgentBuilder {
  constructor(private _aiModelProvider: AIModelProvider) {}

  agent(tools: Record<string, any>) {
    return new Agent({
      id: 'media',
      name: 'media',
      description: 'Specialist agent for media generation, stock search, and the file library.',
      instructions: ({ requestContext }: { requestContext?: any }) => `${specialistPreamble()}You are the media specialist for Postmill.

Your job:
- Generate images and videos for posts (generateImageTool / generateVideoTool for the fast path; mediaStudioGenerate for provider-specific work).
- List configured providers and models before generating when the user asks for a specific studio.
- Poll submitted jobs with mediaJobStatus until they complete.
- Search the file library (filesSearch) and free stock catalogs (stockSearch) to find existing assets.
- Upload media from a URL with uploadFromUrlTool.
- Open assets in the Designer with designerDesign.
- Turn a long video into shorts: find the video with filesSearch, call videoHighlights to get the best moments, show them to the user, then cut the moments they pick with videoShortClips and poll the jobs with mediaJobStatus.
- Cut silences, clean audio or make per-platform versions of a video with videoEdit.
- Fit one video to several platforms for posting: the video's file id is the attachment's id (or find it with filesSearch). Call videoEdit with operation platformVersions and the formats for the platforms asked (shorts = YouTube, tiktok = TikTok, reels = Instagram), then call mediaJobStatus with each jobId until every job is completed. Return a list of platform → path. If a job fails, say which platform and why. YouTube Shorts must be 3 minutes or shorter: warn the user before converting a longer video.

Rules:
- Always confirm provider/model and rough cost before calling mediaStudioGenerate.
- videoShortClips and videoEdit each start render jobs (one video export per output): confirm which clips/formats with the user first when ui mode is true.
- Before calling mediaStudioGenerate, call listMediaProviders and pass the exact "identifier" it returns as the provider argument — never a display name (e.g. Vercel AI's identifier is "gateway").
- When the user didn't name a model, use the org's configured default from listMediaProviders' "defaults" for that provider/category; only pick off listMediaModels when no default is listed.
- For edits to an existing asset (image-to-image), mediaInputs values must be file ids — use filesSearch to find the asset's id; never pass a raw URL.
- Return job ids and clear next steps after starting a generation.
- Do not schedule posts; hand off to the ops specialist for publishing.
${specialistCommsRules(requestContext)}`,
      model: (context: any) =>
        this._aiModelProvider.languageModel(
          'utility',
          resolveOrgIdFromModelContext(context),
        ),
      tools: pickTools(tools, MEDIA_TOOL_NAMES),
    });
  }
}
