import { Global, Module } from '@nestjs/common';
import { LoadToolsService } from '@postmill-ai/nestjs-libraries/chat/load.tools.service';
import { MastraService } from '@postmill-ai/nestjs-libraries/chat/mastra.service';
import { toolList } from '@postmill-ai/nestjs-libraries/chat/tools/tool.list';
import { ContentAgentBuilder } from '@postmill-ai/nestjs-libraries/chat/agents/content.agent';
import { MediaAgentBuilder } from '@postmill-ai/nestjs-libraries/chat/agents/media.agent';
import { AnalyticsAgentBuilder } from '@postmill-ai/nestjs-libraries/chat/agents/analytics.agent';
import { OpsAgentBuilder } from '@postmill-ai/nestjs-libraries/chat/agents/ops.agent';
import { PlatformAgentBuilder } from '@postmill-ai/nestjs-libraries/chat/agents/platform.agents';
import { ContentPipelineModule } from '@postmill-ai/nestjs-libraries/chat/content-pipeline/content-pipeline.module';
import { VideoToolsModule } from '@postmill-ai/nestjs-libraries/media/video-tools/video-tools.module';
import { CommsConfirmationGate } from '@postmill-ai/nestjs-libraries/chat/tools/comms-confirmation.gate';

@Global()
@Module({
  imports: [ContentPipelineModule, VideoToolsModule],
  providers: [
    MastraService,
    LoadToolsService,
    ContentAgentBuilder,
    MediaAgentBuilder,
    AnalyticsAgentBuilder,
    OpsAgentBuilder,
    PlatformAgentBuilder,
    CommsConfirmationGate,
    ...toolList,
  ],
  get exports() {
    return this.providers;
  },
})
export class ChatModule {}
