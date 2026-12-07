import { IsIn, IsOptional, IsString, Min, Max, IsNumber, IsBoolean, Length, Matches } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { METRIC_REGISTRY } from '@postmill-ai/nestjs-libraries/integrations/social/analytics.metrics';

const KNOWN_METRICS = Object.keys(METRIC_REGISTRY);
const VALID_SORT_FIELDS = [...KNOWN_METRICS, 'publishedAt'];
const VALID_DIRECTIONS = ['asc', 'desc'] as const;

export class AnalyticsDateRangeDto {
  @IsString()
  from: string;

  @IsString()
  to: string;

  @IsOptional()
  @IsString()
  integrations?: string;

  @IsOptional()
  @IsString()
  compare?: string;

  // Comma-separated campaign uuid list (1.2). Each id is validated in the
  // controller's parseCampaigns helper. Inherited by AnalyticsPostsQueryDto and
  // AnalyticsExportQueryDto.
  @IsOptional()
  @IsString()
  campaigns?: string;
}

// Single-channel summary. `tz` and `lang` reach the AI prompt, so both are
// pattern-restricted rather than free strings.
export class ChannelSummaryQueryDto extends AnalyticsDateRangeDto {
  @IsOptional()
  @Matches(/^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/, { message: 'tz must be an IANA timezone' })
  tz?: string;

  @IsOptional()
  @Matches(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/, { message: 'lang must be a locale code' })
  lang?: string;
}

// X trends agent: tweet suggestions for one trend. Both fields reach the AI
// prompt; the trend is bounded and fenced as untrusted text in the prompt.
export class XTrendSuggestionsDto {
  @IsString()
  @Length(1, 200)
  trend!: string;

  @IsOptional()
  @Matches(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/, { message: 'lang must be a locale code' })
  lang?: string;
}

export class DiscordTopMembersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsIn([7, 30])
  days?: 7 | 30;
}

export class AnalyticsPostsQueryDto extends AnalyticsDateRangeDto {
  @IsOptional()
  @IsString()
  @IsIn(VALID_SORT_FIELDS, {
    message: `sort must be one of: ${VALID_SORT_FIELDS.join(', ')}`,
  })
  sort?: string;

  @IsOptional()
  @IsString()
  @IsIn(VALID_DIRECTIONS, {
    message: 'dir must be asc or desc',
  })
  dir?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AnalyticsExportQueryDto extends AnalyticsDateRangeDto {
  @IsOptional()
  @IsString()
  @IsIn(['csv', 'json'], {
    message: 'format must be csv or json',
  })
  format?: string;
}

export class UpdateWatchlistDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
