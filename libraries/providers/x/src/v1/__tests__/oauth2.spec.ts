import { describe, it, expect, vi, beforeEach } from 'vitest';

const generateOAuth2AuthLink = vi.fn(() => ({ url: 'https://x.com/i/oauth2/authorize?x', codeVerifier: 'verifier', state: 'st' }));
const generateAuthLink = vi.fn(async () => ({ url: 'https://api.x.com/oauth/authenticate', oauth_token: 't', oauth_token_secret: 's' }));
const loginWithOAuth2 = vi.fn();
const me = vi.fn(async () => ({ data: { id: '42', username: 'mnm', name: 'M', verified: false, profile_image_url: 'p' } }));

vi.mock('twitter-api-v2', () => ({
  TwitterApi: vi.fn(function (this: any, arg: any) {
    this.arg = arg;
    this.generateOAuth2AuthLink = generateOAuth2AuthLink;
    this.generateAuthLink = generateAuthLink;
    this.loginWithOAuth2 = loginWithOAuth2;
    this.v2 = { me };
  }),
}));

import { XProvider, isXOAuth2ClientId, X_OAUTH2_PREFIX } from '../social.adapter';
import { TwitterApi } from 'twitter-api-v2';

const OAUTH2_ID = Buffer.from('abcDEF123:1:ci').toString('base64');

describe('X OAuth 2.0 (apps created from December 2026)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.FRONTEND_URL = 'https://app.example.com';
  });

  it('recognises an OAuth 2.0 client id but not a consumer key', () => {
    expect(isXOAuth2ClientId(OAUTH2_ID)).toBe(true);
    expect(isXOAuth2ClientId('a1B2c3D4e5F6g7H8i9J0k1L2m')).toBe(false);
  });

  it('starts an OAuth 2.0 login for an OAuth 2.0 client id', async () => {
    const res = await new XProvider().generateAuthUrl({ client_id: OAUTH2_ID, client_secret: 'sec' } as any);
    expect(generateOAuth2AuthLink).toHaveBeenCalledWith('https://app.example.com/integrations/social/x', expect.objectContaining({ scope: expect.arrayContaining(['tweet.write', 'offline.access']) }));
    expect(generateAuthLink).not.toHaveBeenCalled();
    expect(res).toEqual({ url: 'https://x.com/i/oauth2/authorize?x', codeVerifier: X_OAUTH2_PREFIX + 'verifier', state: 'st' });
  });

  it('keeps OAuth 1.0a for a consumer key', async () => {
    await new XProvider().generateAuthUrl({ client_id: 'consumerkey', client_secret: 'sec' } as any);
    expect(generateAuthLink).toHaveBeenCalled();
    expect(generateOAuth2AuthLink).not.toHaveBeenCalled();
  });

  it('stores an OAuth 2.0 token with its prefix and refresh token', async () => {
    loginWithOAuth2.mockResolvedValue({ client: new (TwitterApi as any)('tok'), accessToken: 'tok', refreshToken: 'ref', expiresIn: 7200 });
    const details = await new XProvider().authenticate({ code: 'c', codeVerifier: X_OAUTH2_PREFIX + 'verifier' }, { client_id: OAUTH2_ID, client_secret: 'sec' } as any);
    expect(loginWithOAuth2).toHaveBeenCalledWith({ code: 'c', codeVerifier: 'verifier', redirectUri: 'https://app.example.com/integrations/social/x' });
    expect(details).toMatchObject({ id: '42', accessToken: X_OAUTH2_PREFIX + 'tok', refreshToken: 'ref', expiresIn: 7200, username: 'mnm' });
  });
});
