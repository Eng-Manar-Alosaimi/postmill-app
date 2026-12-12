import type { RefreshIntegrationService } from '@postmill-ai/nestjs-libraries/integrations/refresh.integration.service';

const EARLY_MS = 60_000;

/**
 * Agent tools call a platform on demand, sometimes long after the channel's
 * access token expired (Google tokens last an hour, X OAuth 2.0 two). Refresh
 * it first when it is expired or about to be, the same way publishing does,
 * and use the new token for this call. The refresh service also saves it.
 */
export async function refreshIfExpiring<
  T extends { token: string; refreshToken: string | null; tokenExpiration: Date | null },
>(integration: T, refresher: Pick<RefreshIntegrationService, 'refresh'>): Promise<T> {
  if (!integration.refreshToken || !integration.tokenExpiration) return integration;
  if (integration.tokenExpiration.getTime() - Date.now() > EARLY_MS) return integration;
  const fresh = await refresher.refresh(integration as any, 'agent tool call');
  if (fresh && fresh.accessToken) integration.token = fresh.accessToken;
  return integration;
}
