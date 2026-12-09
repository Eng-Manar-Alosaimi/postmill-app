import { IntegrationValidationTool } from '@postmill-ai/nestjs-libraries/chat/tools/integration.validation.tool';
import { IntegrationTriggerTool } from '@postmill-ai/nestjs-libraries/chat/tools/integration.trigger.tool';
import { IntegrationSchedulePostTool } from './integration.schedule.post';
import { GenerateVideoTool } from '@postmill-ai/nestjs-libraries/chat/tools/generate.video.tool';
import { GenerateImageTool } from '@postmill-ai/nestjs-libraries/chat/tools/generate.image.tool';
import { IntegrationListTool } from '@postmill-ai/nestjs-libraries/chat/tools/integration.list.tool';
import { UploadFromUrlTool } from '@postmill-ai/nestjs-libraries/chat/tools/upload.from.url.tool';
import { DesignerDesignTool } from '@postmill-ai/nestjs-libraries/chat/tools/designer.design.tool';

// Phase 1 capability tools
import { AnalyticsOverviewTool } from '@postmill-ai/nestjs-libraries/chat/tools/analytics.overview.tool';
import { AnalyticsBestTimeTool } from '@postmill-ai/nestjs-libraries/chat/tools/analytics.best-time.tool';
import { AnalyticsRecommendationsTool } from '@postmill-ai/nestjs-libraries/chat/tools/analytics.recommendations.tool';
import { AnalyticsPostTool } from '@postmill-ai/nestjs-libraries/chat/tools/analytics.post.tool';
import { AnalyticsWatchlistTool } from '@postmill-ai/nestjs-libraries/chat/tools/analytics.watchlist.tool';
import { ListMediaProvidersTool } from '@postmill-ai/nestjs-libraries/chat/tools/media.providers.tool';
import { ListMediaModelsTool } from '@postmill-ai/nestjs-libraries/chat/tools/media.models.tool';
import { MediaStudioGenerateTool } from '@postmill-ai/nestjs-libraries/chat/tools/media.studio.generate.tool';
import { MediaJobStatusTool } from '@postmill-ai/nestjs-libraries/chat/tools/media.job.status.tool';
import { CampaignCreateTool } from '@postmill-ai/nestjs-libraries/chat/tools/campaign.create.tool';
import { CampaignUpdateTool } from '@postmill-ai/nestjs-libraries/chat/tools/campaign.update.tool';
import { CampaignDashboardTool } from '@postmill-ai/nestjs-libraries/chat/tools/campaign.dashboard.tool';
import { CampaignTagTool } from '@postmill-ai/nestjs-libraries/chat/tools/campaign.tag.tool';
import { CommentsInboxTool } from '@postmill-ai/nestjs-libraries/chat/tools/comments.inbox.tool';
import { CommentReplyTool } from '@postmill-ai/nestjs-libraries/chat/tools/comments.reply.tool';
import { GenerateContentTool } from '@postmill-ai/nestjs-libraries/chat/tools/generate.content.tool';
import { RunGeneratorTool } from '@postmill-ai/nestjs-libraries/chat/tools/run.generator.tool';
import { RunContentPipelineTool } from '@postmill-ai/nestjs-libraries/chat/tools/run.content.pipeline.tool';
import { PostsListTool } from '@postmill-ai/nestjs-libraries/chat/tools/posts.list.tool';
import { PostsGetTool } from '@postmill-ai/nestjs-libraries/chat/tools/posts.get.tool';
import { PostsRescheduleTool } from '@postmill-ai/nestjs-libraries/chat/tools/posts.reschedule.tool';
import { PostsDeleteTool } from '@postmill-ai/nestjs-libraries/chat/tools/posts.delete.tool';
import { PostsApproveTool } from '@postmill-ai/nestjs-libraries/chat/tools/posts.approve.tool';
import { FilesSearchTool } from '@postmill-ai/nestjs-libraries/chat/tools/files.search.tool';
import { StockSearchTool } from '@postmill-ai/nestjs-libraries/chat/tools/stock.search.tool';
import { RagSearchTool } from '@postmill-ai/nestjs-libraries/chat/tools/rag.search.tool';
import { BrandMemorySearchTool } from '@postmill-ai/nestjs-libraries/chat/tools/brand.memory.search.tool';
import { BrandProfileTool } from '@postmill-ai/nestjs-libraries/chat/tools/brand.profile.tool';
import { BrandMemoryReindexTool } from '@postmill-ai/nestjs-libraries/chat/tools/brand.memory.reindex.tool';

// Fork tools: the platform's own AI features, exposed to the one assistant
import { XTrendsTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.trends.tool';
import { XTweetIdeasTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.tweet.ideas.tool';
import { XMentionsTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.mentions.tool';
import { XSearchTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.search.tool';
import { XThreadWriterTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.thread.writer.tool';
import { XRepostTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.repost.tool';
import { XQuoteTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.quote.tool';
import { XDeleteTweetTool } from '@postmill-ai/nestjs-libraries/chat/tools/x.delete.tool';
import { InstagramTaggedTool } from '@postmill-ai/nestjs-libraries/chat/tools/instagram.tagged.tool';
import { InstagramStoriesTool } from '@postmill-ai/nestjs-libraries/chat/tools/instagram.stories.tool';
import { InstagramCaptionTool } from '@postmill-ai/nestjs-libraries/chat/tools/instagram.caption.tool';
import { InstagramIdeasTool } from '@postmill-ai/nestjs-libraries/chat/tools/instagram.ideas.tool';
import { InstagramHideCommentTool } from '@postmill-ai/nestjs-libraries/chat/tools/instagram.hide.comment.tool';
import { InstagramDeleteCommentTool } from '@postmill-ai/nestjs-libraries/chat/tools/instagram.delete.comment.tool';
import { YoutubeIdeasTool } from '@postmill-ai/nestjs-libraries/chat/tools/youtube.ideas.tool';
import { YoutubeMetadataTool } from '@postmill-ai/nestjs-libraries/chat/tools/youtube.metadata.tool';
import { YoutubeRetentionTool } from '@postmill-ai/nestjs-libraries/chat/tools/youtube.retention.tool';
import { YoutubePlaylistsTool } from '@postmill-ai/nestjs-libraries/chat/tools/youtube.playlists.tool';
import { YoutubePlaylistAddTool } from '@postmill-ai/nestjs-libraries/chat/tools/youtube.playlist.add.tool';
import { YoutubeModerateCommentTool } from '@postmill-ai/nestjs-libraries/chat/tools/youtube.moderate.comment.tool';
import { TiktokIdeasTool } from '@postmill-ai/nestjs-libraries/chat/tools/tiktok.ideas.tool';
import { TiktokCaptionTool } from '@postmill-ai/nestjs-libraries/chat/tools/tiktok.caption.tool';
import { PerformanceSummaryTool } from '@postmill-ai/nestjs-libraries/chat/tools/performance.summary.tool';
import { DiscordTopMembersTool } from '@postmill-ai/nestjs-libraries/chat/tools/discord.top.members.tool';
import { CommentReplyDraftTool } from '@postmill-ai/nestjs-libraries/chat/tools/comments.reply.draft.tool';
import { VideoHighlightsTool } from '@postmill-ai/nestjs-libraries/chat/tools/video.highlights.tool';
import { VideoShortClipsTool } from '@postmill-ai/nestjs-libraries/chat/tools/video.short.clips.tool';
import { VideoEditTool } from '@postmill-ai/nestjs-libraries/chat/tools/video.edit.tool';

export const toolList = [
  // Existing tools
  IntegrationListTool,
  IntegrationValidationTool,
  IntegrationTriggerTool,
  IntegrationSchedulePostTool,
  GenerateVideoTool,
  GenerateImageTool,
  UploadFromUrlTool,
  DesignerDesignTool,

  // Phase 1: analytics
  AnalyticsOverviewTool,
  AnalyticsBestTimeTool,
  AnalyticsRecommendationsTool,
  AnalyticsPostTool,
  AnalyticsWatchlistTool,

  // Phase 1: media studios
  ListMediaProvidersTool,
  ListMediaModelsTool,
  MediaStudioGenerateTool,
  MediaJobStatusTool,

  // Phase 1: campaigns
  CampaignCreateTool,
  CampaignUpdateTool,
  CampaignDashboardTool,
  CampaignTagTool,

  // Phase 1: comments
  CommentsInboxTool,
  CommentReplyTool,

  // Phase 1: content
  GenerateContentTool,
  RunGeneratorTool,
  RunContentPipelineTool,

  // Phase 2: memory / brand / RAG
  RagSearchTool,
  BrandMemorySearchTool,
  BrandProfileTool,
  BrandMemoryReindexTool,

  // Phase 1: posts/calendar
  PostsListTool,
  PostsGetTool,
  PostsRescheduleTool,
  PostsDeleteTool,
  PostsApproveTool,

  // Phase 1: files & stock
  FilesSearchTool,
  StockSearchTool,

  // Fork: X trends and summaries and Discord and reply drafts and video tools
  XTrendsTool,
  XTweetIdeasTool,
  XMentionsTool,
  XSearchTool,
  XThreadWriterTool,
  XRepostTool,
  XQuoteTool,
  XDeleteTweetTool,
  InstagramTaggedTool,
  InstagramStoriesTool,
  InstagramCaptionTool,
  InstagramIdeasTool,
  InstagramHideCommentTool,
  InstagramDeleteCommentTool,
  YoutubeIdeasTool,
  YoutubeMetadataTool,
  YoutubeRetentionTool,
  YoutubePlaylistsTool,
  YoutubePlaylistAddTool,
  YoutubeModerateCommentTool,
  TiktokIdeasTool,
  TiktokCaptionTool,
  PerformanceSummaryTool,
  DiscordTopMembersTool,
  CommentReplyDraftTool,
  VideoHighlightsTool,
  VideoShortClipsTool,
  VideoEditTool,
];
