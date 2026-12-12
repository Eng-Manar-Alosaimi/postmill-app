import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/integrations/integration-token.utils', () => ({
  decryptIntegrationTokens: vi.fn((i: any) => i),
}));

vi.mock('@postmill-ai/nestjs-libraries/ai/ai-model.provider', () => ({ AIModelProvider: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/analytics/analytics.repository', () => ({
  AnalyticsRepository: class {},
}));

import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { TiktokActionsService } from './tiktok-actions.service';

const tt = { id: 'int1', name: 'Mann', providerIdentifier: 'tiktok' };

describe('TiktokActionsService', () => {
  let repo: any;
  let ai: any;
  let service: TiktokActionsService;

  beforeEach(() => {
    repo = { getIntegrations: vi.fn().mockResolvedValue([tt]) };
    ai = { generateObject: vi.fn() };
    service = new TiktokActionsService(repo, ai);
  });

  it('returns ideas with a hook and script, dropping ideas without a hook', async () => {
    ai.generateObject.mockResolvedValue({
      ideas: [
        { title: 'A', hook: 'Stop!', script: ['one', ''], onScreenText: 'x', sound: 'upbeat' },
        { title: 'B', hook: '' },
      ],
    });
    const { ideas } = await service.ideas('org1', 'int1', 'coffee', 3, 45, 'ar');
    expect(ideas).toEqual([{ title: 'A', hook: 'Stop!', script: ['one'], onScreenText: 'x', sound: 'upbeat' }]);
    const opts = ai.generateObject.mock.calls[0][3];
    expect(opts.system).toContain('about 45 seconds');
    expect(opts.platform).toBe('tiktok');
  });

  it('writes a caption with at most 6 hashtags', async () => {
    ai.generateObject.mockResolvedValue({ caption: ' Try this ', hashtags: ['a', '#b', 'c', 'd', 'e', 'f', 'g'] });
    await expect(service.writeCaption('org1', 'int1', 'coffee')).resolves.toEqual({
      caption: 'Try this',
      hashtags: ['#a', '#b', '#c', '#d', '#e', '#f'],
    });
    ai.generateObject.mockResolvedValue({});
    await expect(service.writeCaption('org1', 'int1', 'coffee')).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('refuses a non-TikTok channel and an empty topic', async () => {
    await expect(service.writeCaption('org1', 'int1', '  ')).rejects.toBeInstanceOf(BadRequestException);
    repo.getIntegrations.mockResolvedValue([{ ...tt, providerIdentifier: 'youtube' }]);
    await expect(service.ideas('org1', 'int1', 'x', 3, 30)).rejects.toBeInstanceOf(NotFoundException);
  });
});
