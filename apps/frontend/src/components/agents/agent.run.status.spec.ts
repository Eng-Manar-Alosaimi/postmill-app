import { describe, it, expect, vi } from 'vitest';

vi.mock('@copilotkit/react-core', () => ({ useCopilotChatInternal: () => ({}) }));
vi.mock('@postmill-ai/react/translation/get.transation.service.client', () => ({ useT: () => (_k: string, d: string) => d }));

import { classifyRunError } from './agent.run.status';

describe('classifyRunError', () => {
  it('sorts provider errors into reasons the user can act on', () => {
    expect(classifyRunError('ProviderUpstreamError: OpenRouter is rate-limiting requests (HTTP 429)')).toBe('rate_limit');
    expect(classifyRunError('HTTP 402: insufficient credits')).toBe('budget');
    expect(classifyRunError('AI is not configured for this organization')).toBe('not_configured');
    expect(classifyRunError('socket hang up')).toBe('other');
  });
});
