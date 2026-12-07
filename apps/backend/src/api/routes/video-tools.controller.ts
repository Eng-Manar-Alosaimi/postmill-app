import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { Organization, User } from '@prisma/client';
import { CheckPolicies } from '@postmill-ai/backend/services/auth/permissions/permissions.ability';
import { AuthorizationActions, Sections } from '@postmill-ai/backend/services/auth/permissions/permission.exception.class';
import { RequirePermission } from '@postmill-ai/backend/services/auth/rbac/require-permission.decorator';
import { GetOrgFromRequest } from '@postmill-ai/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@postmill-ai/nestjs-libraries/user/user.from.request';
import { VideoToolsService } from '@postmill-ai/nestjs-libraries/media/video-tools/video-tools.service';
import {
  BrandBannersDto,
  PlatformVersionsDto,
  SaveCoverDto,
  ShortClipsDto,
  VideoToolSourceDto,
} from '@postmill-ai/nestjs-libraries/dtos/video-tools/video-tools.dto';

/**
 * Opt-in Video tools section. Every route 403s unless the workspace turned the
 * section on (Settings › Video tools). Renders are queued jobs polled through
 * GET /media/replicate/jobs/:id; each finished render charges one video export.
 */
@ApiTags('Video Tools')
@Controller('/media/video-tools')
export class VideoToolsController {
  constructor(private readonly _tools: VideoToolsService) {}

  @Post('/silence-cut')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.MEDIA],
    [AuthorizationActions.Create, Sections.VIDEO_EXPORTS]
  )
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async silenceCut(
    @Body() body: VideoToolSourceDto,
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
  ) {
    await this._tools.assertEnabled(org.id);
    return this._tools.silenceCut(org.id, user.id, body.fileId, body.folderId);
  }

  @Post('/audio-cleanup')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.MEDIA],
    [AuthorizationActions.Create, Sections.VIDEO_EXPORTS]
  )
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async audioCleanup(
    @Body() body: VideoToolSourceDto,
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
  ) {
    await this._tools.assertEnabled(org.id);
    return this._tools.audioCleanup(org.id, user.id, body.fileId, body.folderId);
  }

  @Post('/platform-versions')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.MEDIA],
    [AuthorizationActions.Create, Sections.VIDEO_EXPORTS]
  )
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async platformVersions(
    @Body() body: PlatformVersionsDto,
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
  ) {
    await this._tools.assertEnabled(org.id);
    return this._tools.platformVersions(org.id, user.id, body.fileId, body.presetIds, body.folderId);
  }

  @Post('/covers')
  @CheckPolicies([AuthorizationActions.Read, Sections.MEDIA])
  @RequirePermission('media', 'read')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async covers(@Body() body: VideoToolSourceDto, @GetOrgFromRequest() org: Organization) {
    await this._tools.assertEnabled(org.id);
    return this._tools.coverCandidates(org.id, body.fileId);
  }

  @Post('/covers/save')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.MEDIA],
    [AuthorizationActions.Create, Sections.STORAGE]
  )
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async saveCover(@Body() body: SaveCoverDto, @GetOrgFromRequest() org: Organization) {
    await this._tools.assertEnabled(org.id);
    return this._tools.saveCover(org.id, body.fileId, body.timeSec, body.folderId);
  }

  @Post('/highlights')
  @CheckPolicies([AuthorizationActions.Create, Sections.MEDIA])
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async highlights(
    @Body() body: VideoToolSourceDto,
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
  ) {
    await this._tools.assertEnabled(org.id);
    return this._tools.findHighlights(org.id, user.id, body.fileId);
  }

  @Post('/short-clips')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.MEDIA],
    [AuthorizationActions.Create, Sections.VIDEO_EXPORTS]
  )
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async shortClips(
    @Body() body: ShortClipsDto,
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
  ) {
    await this._tools.assertEnabled(org.id);
    return this._tools.shortClips(org.id, user.id, body.fileId, body.clips, body.folderId);
  }

  @Get('/performance')
  @RequirePermission('analytics', 'read')
  async performance(@Query('fileId') fileId: string, @GetOrgFromRequest() org: Organization) {
    await this._tools.assertEnabled(org.id);
    return this._tools.performance(org.id, fileId);
  }

  @Post('/brand-banners')
  @CheckPolicies([AuthorizationActions.Create, Sections.MEDIA])
  @RequirePermission('media', 'create')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async brandBanners(
    @Body() body: BrandBannersDto,
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
  ) {
    await this._tools.assertEnabled(org.id);
    return this._tools.brandBanners(org.id, user.id, body.brandId, body.tagline);
  }
}
