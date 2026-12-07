import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** One media-library video to work on. */
export class VideoToolSourceDto {
  @IsString()
  fileId!: string;

  @IsOptional()
  @IsString()
  folderId?: string | null;
}

export class PlatformVersionsDto extends VideoToolSourceDto {
  /** PLATFORM_VERSION_PRESETS ids: tiktok, reels, shorts, square, landscape. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  presetIds!: string[];
}

export class SaveCoverDto extends VideoToolSourceDto {
  @IsNumber()
  @Min(0)
  timeSec!: number;
}

export class ShortClipRangeDto {
  @IsNumber()
  @Min(0)
  startSec!: number;

  @IsNumber()
  @Min(0)
  endSec!: number;
}

export class ShortClipsDto extends VideoToolSourceDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => ShortClipRangeDto)
  clips!: ShortClipRangeDto[];
}

export class BrandBannersDto {
  @IsString()
  brandId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tagline?: string;
}
