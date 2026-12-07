import { IsOptional, IsString } from 'class-validator';

export class SilenceCutDto {
  /** Media-library video to tighten. */
  @IsString()
  fileId!: string;

  @IsOptional()
  @IsString()
  folderId?: string | null;
}
