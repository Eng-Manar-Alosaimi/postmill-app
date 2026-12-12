import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/integrations/integration-token.utils', () => ({
  decryptIntegrationTokens: vi.fn((i: any) => i),
}));

const redis = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('@postmill-ai/nestjs-libraries/redis/redis.service', () => ({ ioRedis: redis }));
vi.mock('@postmill-ai/nestjs-libraries/ai/ai-model.provider', () => ({ AIModelProvider: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/integrations/integration.manager', () => ({ IntegrationManager: class {} }));
vi.mock('@postmill-ai/nestjs-libraries/database/prisma/analytics/analytics.repository', () => ({
  AnalyticsRepository: class {},
}));

import { NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { BudgetExceeded } from '@postmill-ai/nestjs-libraries/ai/governance/errors';
import { XTrendsService, X_TRENDS_CACHE_SECONDS } from './x-trends.service';

const org = { id: 'org1' } as any;
const xIntegration = {
  id: 'int1',
  name: 'My X',
  organizationId: 'org1',
  providerIdentifier: 'x',
  providerVersion: 'v1',
  providerConfigId: null,
  token: 'tok:sec',
};

describe('XTrendsService', () => {
  let repo: any;
  let manager: any;
  let ai: any;
  let provider: any;
  let service: XTrendsService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.get.mockResolvedValue(null);
    provider = { trends: vi.fn().mockResolvedValue({ source: 'personalized', trends: [{ name: '#a' }] }) };
    repo = { getIntegrations: vi.fn().mockResolvedValue([xIntegration]) };
    manager = {
      getSocialIntegrationUnchecked: vi.fn().mockReturnValue(provider),
      requireClientInformation: vi.fn().mockResolvedValue({ client_id: 'k', client_secret: 's' }),
    };
    ai = { generateObject: vi.fn() };
    service = new XTrendsService(repo, manager, ai);
  });

  describe('getTrends', () => {
    it('fetches from X with the org credentials and caches the result', async () => {
      const result = await service.getTrends(org, 'int1');

      expect(repo.getIntegrations).toHaveBeenCalledWith('org1', ['int1']);
      expect(provider.trends).toHaveBeenCalledWith('tok:sec', { client_id: 'k', client_secret: 's' });
      expect(result).toMatchObject({ source: 'personalized', trends: [{ name: '#a' }] });
      expect(typeof result.fetchedAt).toBe('string');
      expect(redis.set).toHaveBeenCalledWith('x-trends:int1', JSON.stringify(result), 'EX', X_TRENDS_CACHE_SECONDS);
    });

    it('serves the cache without calling X (each read is billed)', async () => {
      const cached = { source: 'location', trends: [], fetchedAt: '2026-12-07T00:00:00.000Z' };
      redis.get.mockResolvedValue(JSON.stringify(cached));

      expect(await service.getTrends(org, 'int1')).toEqual(cached);
      expect(provider.trends).not.toHaveBeenCalled();
    });

    it('rejects channels outside the org or not on X', async () => {
      repo.getIntegrations.mockResolvedValueOnce([]);
      await expect(service.getTrends(org, 'other')).rejects.toThrow(NotFoundException);

      repo.getIntegrations.mockResolvedValueOnce([{ ...xIntegration, providerIdentifier: 'linkedin' }]);
      await expect(service.getTrends(org, 'int1')).rejects.toThrow(NotFoundException);
      expect(provider.trends).not.toHaveBeenCalled();
    });

    it('maps an X failure to 503 and caches nothing', async () => {
      provider.trends.mockRejectedValue(new Error('429'));
      await expect(service.getTrends(org, 'int1')).rejects.toThrow(ServiceUnavailableException);
      expect(redis.set).not.toHaveBeenCalled();
    });
  });

  describe('suggestTweets', () => {
    it('returns up to three trimmed suggestions and fences the trend as untrusted', async () => {
      ai.generateObject.mockResolvedValue({ suggestions: [' one ', '', 2, 'two', 'three', 'four'] });

      const result = await service.suggestTweets(org, 'int1', ' #Riyadh ', 'ar');

      expect(result).toEqual({ suggestions: ['one', 'two', 'three'] });
      const [scope, prompt, , options] = ai.generateObject.mock.calls[0];
      expect(scope).toBe('utility');
      expect(prompt).toContain('Trending topic on X: #Riyadh');
      expect(options).toMatchObject({ orgId: 'org1', platform: 'x' });
      expect(options.system).toContain('untrusted');
      expect(options.system).toContain('"ar"');
    });

    it('fails clearly when the AI returns nothing usable', async () => {
      ai.generateObject.mockResolvedValue({ suggestions: 'nope' });
      await expect(service.suggestTweets(org, 'int1', '#a')).rejects.toThrow(UnprocessableEntityException);
    });

    it('reports an exhausted AI budget', async () => {
      ai.generateObject.mockRejectedValue(new BudgetExceeded('over', 'utility', 'org1'));
      await expect(service.suggestTweets(org, 'int1', '#a')).rejects.toThrow('Your AI budget is used up');
    });

    it('rejects an empty trend without calling the AI', async () => {
      await expect(service.suggestTweets(org, 'int1', '   ')).rejects.toThrow('Trend is required');
      expect(ai.generateObject).not.toHaveBeenCalled();
    });
  });
});
