import { Injectable } from '@nestjs/common';
import { Agent } from '@mastra/core/agent';
import {
  specialistCommsRules,
  specialistPreamble,
} from '@postmill-ai/nestjs-libraries/chat/agents/comms-surface';
import { AIModelProvider } from '@postmill-ai/nestjs-libraries/ai/ai-model.provider';
import { resolveOrgIdFromModelContext } from '@postmill-ai/nestjs-libraries/chat/agents/resolve-org-context';
import { pickTools } from '@postmill-ai/nestjs-libraries/chat/agents/specialist-tool-subset';
import { scopeToolsToPlatform } from '@postmill-ai/nestjs-libraries/chat/agents/platform-scope';
import { IntegrationService } from '@postmill-ai/nestjs-libraries/database/prisma/integrations/integration.service';

/**
 * Tools every platform agent gets: its channels' calendar, comments,
 * analytics and brand-voice writing. Heavy media work (image/video generation,
 * video tools, Designer) stays with the shared media ("studio") specialist.
 */
export const PLATFORM_SHARED_TOOL_NAMES = [
  'integrationList',
  'integrationSchema',
  'triggerTool',
  'schedulePostTool',
  'listPosts',
  'getPost',
  'reschedulePost',
  'deletePost',
  'approveDraft',
  'commentsInbox',
  'commentReply',
  'commentReplyDraft',
  'analyticsOverview',
  'analyticsPost',
  'bestTime',
  'recommendations',
  'performanceSummary',
  'generatePostContent',
  'brandMemorySearch',
  'brandProfile',
];

export type PlatformSpec = {
  /** Agent id, also the key the supervisor delegates to. */
  id: string;
  /** Human name used in prompts and errors. */
  name: string;
  /** Provider identifiers (Integration.providerIdentifier) this agent may act on. */
  providers: string[];
  /** Tools only this platform has, on top of the shared set. */
  toolNames: string[];
  /** What this platform's agent knows beyond the shared job. */
  notes: string;
};

export const PLATFORMS: PlatformSpec[] = [
  {
    id: 'x',
    name: 'X',
    providers: ['x'],
    toolNames: ['xTrends', 'xTweetIdeas', 'xMentions', 'xSearch', 'xThreadWriter', 'xRepost', 'xQuote', 'xDeleteTweet'],
    notes: `- Trends: xTrends for what is trending, then xTweetIdeas for 3 tweet ideas about one trend (suggestions only).
- Listening: xMentions for who mentioned the account; xSearch for a word, #hashtag or @account (last 7 days).
- Threads: xThreadWriter writes one (text only). To post it, schedulePostTool with the first tweet as the post and the rest as comments.
- Polls: schedulePostTool with a "poll" setting ({ options: 2-4 short choices, duration: hours, one of 1, 4, 24, 48, 72, 168 }); check integrationSchema first.
- Actions on a published post: xRepost, xQuote (publishes now), xDeleteTweet (permanent). Each one only after the user confirmed it; take the post id or link from the user or from xMentions/xSearch.
- Posts: a tweet is at most 280 characters (more only for premium accounts); a thread is several values in one post.
- X bills every read: do not call xTrends, xMentions, xSearch, analytics or comments again in the same conversation when you already have the answer.`,
  },
  {
    id: 'instagram',
    name: 'Instagram',
    providers: ['instagram', 'instagram-standalone'],
    toolNames: ['instagramIdeas', 'instagramCaption', 'instagramTagged', 'instagramStories', 'instagramHideComment', 'instagramDeleteComment'],
    notes: `- Posts: Instagram needs at least one image or video. Post types: feed post, carousel (several images), reel (video), story (set in the channel settings via integrationSchema).
- Captions: up to 2,200 characters and 30 hashtags.
- Ideas and captions: instagramIdeas for reel/carousel/post ideas; instagramCaption for a caption with hashtags (text only).
- Listening: instagramTagged for posts that tagged the account; instagramStories for live stories' reach and views (Instagram keeps story numbers only while the story is live).
- Comments: commentsInbox to find them; commentReply to answer; instagramHideComment for spam or rude ones (prefer hiding); instagramDeleteComment only when the user asks to delete. Both only after the user confirmed.
- Hashtag search is not available yet.`,
  },
  {
    id: 'youtube',
    name: 'YouTube',
    providers: ['youtube'],
    toolNames: ['youtubeIdeas', 'youtubeMetadata', 'youtubeRetention', 'youtubePlaylists', 'youtubePlaylistAdd', 'youtubeModerateComment'],
    notes: `- Posts: a YouTube post is one video with a title, a description and an optional thumbnail; a Short is a vertical video under 3 minutes.
- Comments: you can read and reply; YouTube does not allow liking comments through its API.
- Ideas and metadata: youtubeIdeas for video/Shorts ideas; youtubeMetadata for 3 titles, description, tags and a thumbnail idea (text only). To make the thumbnail image, the media specialist generates it from that idea.
- Retention: youtubeRetention for one video (average watch time and where viewers leave); YouTube needs 1-2 days to have the numbers.
- Playlists: youtubePlaylists to list them; youtubePlaylistAdd to add a video, only after the user confirmed.
- Comments: commentsInbox to find them; commentReply to answer; youtubeModerateComment to hold for review or hide (rejected) spam and abuse, only after the user confirmed.`,
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    providers: ['tiktok'],
    toolNames: ['tiktokIdeas', 'tiktokCaption'],
    notes: `- Posts: a video or a photo post. It can go out directly or as a draft the user finishes in the TikTok app (channel settings via integrationSchema).
- Comments: TikTok does not give this app access to comments yet; say so if asked.
- Ideas and captions: tiktokIdeas for video ideas with a hook and a short script; tiktokCaption for a short caption with 3-6 hashtags (text only).
- Repurposing a video for TikTok (vertical cut, silences removed, clips from a long video) is media work: hand it to the media specialist (videoEdit with the tiktok preset, videoShortClips), then schedule the result here.
- Best time: bestTime with this channel's id.`,
  },
];

@Injectable()
export class PlatformAgentBuilder {
  constructor(
    private _aiModelProvider: AIModelProvider,
    private _integrationService: IntegrationService
  ) {}

  private _providerLookup = async (orgId: string) => {
    const list = await this._integrationService.getIntegrationsList(orgId);
    return Object.fromEntries(list.map((i: any) => [i.id, i.providerIdentifier]));
  };

  agent(spec: PlatformSpec, tools: Record<string, any>) {
    const names = [...PLATFORM_SHARED_TOOL_NAMES, ...spec.toolNames];
    return new Agent({
      id: spec.id,
      name: spec.id,
      description: `Specialist agent for everything on the user's ${spec.name} channels: posts, calendar, comments, analytics and ${spec.name}-specific tools.`,
      instructions: ({ requestContext }: { requestContext?: any }) => `${specialistPreamble()}You are the ${spec.name} specialist for Postmill.

Your job:
- Answer anything about the user's ${spec.name} channels: what is happening (performanceSummary, analyticsOverview, analyticsPost, bestTime, recommendations), the calendar (listPosts, getPost, reschedulePost, deletePost, approveDraft), comments (commentsInbox, commentReply, commentReplyDraft) and new posts (generatePostContent for copy in the brand voice, then integrationSchema → triggerTool → schedulePostTool).
- Use integrationList to find the ${spec.name} channels (platform ${spec.providers.map((p) => `"${p}"`).join(' or ')}). Only ever pass those channel ids; other platforms belong to other agents and the tools will refuse them.
- When a tool returns data for several platforms, keep only the ${spec.name} part.
${spec.notes}

Rules:
- Dates you pass to tools are absolute ISO-8601 UTC, resolved from the current date above.
- Never publish, schedule, delete, approve or send a reply the user has not approved. Ideas and drafts are suggestions only. Ask for explicit confirmation before outward actions when ui mode is true.
- Post content must be HTML with allowed tags: h1, h2, h3, u, strong, li, ul, p (u and strong cannot be nested).
- For images, video generation, video editing or the Designer, say that the media specialist does it; do not try it yourself.
- If a tool returns an error, the action failed: say so plainly.
${specialistCommsRules(requestContext)}`,
      model: (context: any) =>
        this._aiModelProvider.languageModel(
          'utility',
          resolveOrgIdFromModelContext(context),
        ),
      tools: scopeToolsToPlatform(
        pickTools(tools, names),
        spec.name,
        spec.providers,
        this._providerLookup
      ),
    });
  }

  agents(tools: Record<string, any>): Record<string, Agent> {
    return Object.fromEntries(PLATFORMS.map((p) => [p.id, this.agent(p, tools)]));
  }
}
