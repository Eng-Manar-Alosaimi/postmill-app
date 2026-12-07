import { Module } from '@nestjs/common';
import { VideoToolsService } from './video-tools.service';

// Dependencies (organizations, files, storage, media jobs, analytics, video
// render, AI) come from the @Global() DatabaseModule and AiModule.
@Module({
  providers: [VideoToolsService],
  exports: [VideoToolsService],
})
export class VideoToolsModule {}
