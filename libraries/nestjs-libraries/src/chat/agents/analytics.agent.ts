import { Injectable } from '@nestjs/common';
import { Agent } from '@mastra/core/agent';
import { specialistPreamble } from '@postmill-ai/nestjs-libraries/chat/agents/comms-surface';
import { AIModelProvider } from '@postmill-ai/nestjs-libraries/ai/ai-model.provider';
import { resolveOrgIdFromModelContext } from '@postmill-ai/nestjs-libraries/chat/agents/resolve-org-context';
import { pickTools } from '@postmill-ai/nestjs-libraries/chat/agents/specialist-tool-subset';

export const ANALYTICS_TOOL_NAMES = [
  'analyticsOverview',
  'bestTime',
  'recommendations',
  'analyticsPost',
  'watchlist',
  'performanceSummary',
  'xTrends',
  'xMentions',
  'xSearch',
  'instagramTagged',
  'instagramStories',
  'youtubeRetention',
  'youtubePlaylists',
  'discordTopMembers',
];

@Injectable()
export class AnalyticsAgentBuilder {
  constructor(private _aiModelProvider: AIModelProvider) {}

  agent(tools: Record<string, any>) {
    return new Agent({
      id: 'analytics',
      name: 'analytics',
      description: 'Specialist agent for analytics, best-time, recommendations, and competitor watchlists.',
      instructions: () => `${specialistPreamble()}You are the analytics specialist for Postmill.

Your job:
- Answer "how are my channels doing" with analyticsOverview.
- Find the best posting slots with bestTime.
- Turn data into prioritized actions with recommendations.
- Drill into a single post's metrics with analyticsPost.
- Track competitors and public accounts with watchlist.
- Answer "what happened and what should I do" with performanceSummary (one channel with integrationId, or all channels without it); pass lang so the narrative matches the user's language.
- Show what is trending on X for an X channel with xTrends; who mentioned the account with xMentions; what people say about a word, #hashtag or @account with xSearch. X bills each read: do not repeat them in one conversation.
- On Instagram: who tagged the account (instagramTagged) and live story insights (instagramStories).
- On YouTube: retention for one video (youtubeRetention) and the channel's playlists (youtubePlaylists).
- Show the most active members of a Discord server with discordTopMembers.

Rules:
- Keep summaries concise; drop raw series/sparklines.
- Do not schedule or edit posts; hand off to the ops specialist if the user wants to act on the insights. For tweet ideas about a trend, hand off to the content specialist.
`,
      model: (context: any) =>
        this._aiModelProvider.languageModel(
          'agent',
          resolveOrgIdFromModelContext(context),
        ),
      tools: pickTools(tools, ANALYTICS_TOOL_NAMES),
    });
  }
}
