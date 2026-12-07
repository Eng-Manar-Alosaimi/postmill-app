import { IsBoolean } from 'class-validator';

export class VideoToolsPreferenceDto {
  @IsBoolean()
  enabled: boolean;
}
