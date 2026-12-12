import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('@postmill-ai/nestjs-libraries/integrations/refresh.integration.service', () => ({ RefreshIntegrationService: class {} }));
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

import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { decryptIntegrationTokens } from '@postmill-ai/nestjs-libraries/database/prisma/integrations/integration-token.utils';
import { XActionsService, X_MENTIONS_MAX, X_READ_CACHE_SECONDS, X_SEARCH_MAX } from './x-actions.service';

const xIntegration = {
  id: 'int1',
  internalId: '42',
  name: 'My X',
  organizationId: 'org1',
  providerIdentifier: 'x',
  providerVersion: 'v1',
  providerConfigId: null,
  token: 'tok:sec',
};
const post = { id: '1', text: 'hi', url: 'https://x.com/a/status/1' };

describe('XActionsService', () => {
  let repo: any;
  let ai: any;
  let provider: any;
  let service: XActionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    redis.get.mockResolvedValue(null);
    provider = {
      mentions: vi.fn().mockResolvedValue([post]),
      search: vi.fn().mockResolvedValue([post]),
      repost: vi.fn().mockResolvedValue({ reposted: true }),
      quote: vi.fn().mockResolvedValue({ id: '9', url: 'https://x.com/i/web/status/9' }),
      deleteTweet: vi.fn().mockResolvedValue({ deleted: true }),
    };
    repo = { getIntegrations: vi.fn().mockResolvedValue([xIntegration]) };
    const manager = {
      getSocialIntegrationUnchecked: vi.fn().mockReturnValue(provider),
      requireClientInformation: vi.fn().mockResolvedValue({ client_id: 'k', client_secret: 's' }),
    };
    ai = { generateObject: vi.fn() };
    service = new XActionsService(repo, manager as any, ai, { refresh: vi.fn() } as any);
  });

  it('reads mentions once, then serves them from the cache', async () => {
    const first = await service.mentions('org1', 'int1');
    expect(first.posts).toEqual([post]);
    expect(provider.mentions).toHaveBeenCalledWith('42', 'tok:sec', X_MENTIONS_MAX, { client_id: 'k', client_secret: 's' });
    expect(redis.set).toHaveBeenCalledWith('x-mentions:int1', expect.any(String), 'EX', X_READ_CACHE_SECONDS);

    redis.get.mockResolvedValue(JSON.stringify(first));
    await service.mentions('org1', 'int1');
    expect(provider.mentions).toHaveBeenCalledTimes(1);
  });

  it('calls X with the decrypted channel token, not the stored ciphertext', async () => {
    vi.mocked(decryptIntegrationTokens).mockImplementationOnce((i: any) => ({ ...i, token: 'oauth2:plain' }));
    await service.mentions('org1', 'int1');
    expect(provider.mentions).toHaveBeenCalledWith('42', 'oauth2:plain', X_MENTIONS_MAX, expect.anything());
  });

  it('says plainly when the X developer account is out of API credits', async () => {
    provider.mentions.mockRejectedValue(Object.assign(new Error('Request failed with code 402'), { code: 402 }));
    await expect(service.mentions('org1', 'int1')).rejects.toThrow(/no API credits left/);
  });

  it('searches with a capped count and a per-query cache key', async () => {
    await service.search('org1', 'int1', '  #Launch ');
    expect(provider.search).toHaveBeenCalledWith('tok:sec', '#Launch', X_SEARCH_MAX, expect.anything());
    expect(redis.set.mock.calls[0][0]).toMatch(/^x-search:int1:[0-9a-f]{32}$/);
    await expect(service.search('org1', 'int1', '   ')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a channel that is not an X channel of this org', async () => {
    repo.getIntegrations.mockResolvedValue([{ ...xIntegration, providerIdentifier: 'linkedin' }]);
    await expect(service.mentions('org1', 'int1')).rejects.toBeInstanceOf(NotFoundException);
    repo.getIntegrations.mockResolvedValue([]);
    await expect(service.repost('org1', 'int1', '1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('takes a post link or id and rejects anything else', async () => {
    await service.repost('org1', 'int1', 'https://x.com/someone/status/1234567890?s=20');
    expect(provider.repost).toHaveBeenCalledWith('42', 'tok:sec', '1234567890', expect.anything());
    await service.deleteTweet('org1', 'int1', '555');
    expect(provider.deleteTweet).toHaveBeenCalledWith('tok:sec', '555', expect.anything());
    await expect(service.deleteTweet('org1', 'int1', 'abc')).rejects.toBeInstanceOf(BadRequestException);
    expect(provider.deleteTweet).toHaveBeenCalledTimes(1);
  });

  it('quotes with trimmed text and refuses an empty quote', async () => {
    await expect(service.quote('org1', 'int1', '7', ' nice ')).resolves.toEqual({
      id: '9',
      url: 'https://x.com/i/web/status/9',
    });
    expect(provider.quote).toHaveBeenCalledWith('tok:sec', '7', 'nice', expect.anything());
    await expect(service.quote('org1', 'int1', '7', ' ')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('turns an X API failure into a clear error', async () => {
    provider.repost.mockRejectedValue(new Error('403'));
    await expect(service.repost('org1', 'int1', '1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('writes a thread with the requested number of tweets', async () => {
    ai.generateObject.mockResolvedValue({ thread: ['one', ' two ', '', 'three', 'four'] });
    const res = await service.writeThread('org1', 'int1', 'AI in marketing', 3, 'ar');
    expect(res.thread).toEqual(['one', 'two', 'three']);
    const [, prompt, , opts] = ai.generateObject.mock.calls[0];
    expect(prompt).toContain('AI in marketing');
    expect(opts.system).toContain('exactly 3 tweets');
    expect(opts.system).toContain('"ar"');
  });

  it('fails when the AI returns no thread', async () => {
    ai.generateObject.mockResolvedValue({ thread: ['only one'] });
    await expect(service.writeThread('org1', 'int1', 'x', 5)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
