/**
 * Keeps a platform agent on its own platform: any channel id it passes to a
 * tool must belong to one of that platform's providers. Without this, a model
 * that mixes up two channel ids could schedule a tweet on TikTok.
 */

/** Every channel id (`integrationId` / `integrationIds`) anywhere in a tool's input. */
export const collectIntegrationIds = (input: unknown): string[] => {
  const found = new Set<string>();
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (!value || typeof value !== 'object') return;
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'integrationId' && typeof inner === 'string' && inner) {
        found.add(inner);
      } else if (key === 'integrationIds' && Array.isArray(inner)) {
        inner.filter((id) => typeof id === 'string' && id).forEach((id) => found.add(id));
      } else {
        walk(inner);
      }
    }
  };
  walk(input);
  return [...found];
};

/** Resolves a channel id to its provider identifier (e.g. "x", "tiktok") inside one org. */
export type ProviderLookup = (orgId: string) => Promise<Record<string, string>>;

const orgIdFrom = (context: any): string | undefined => {
  const raw = context?.requestContext?.get?.('organization');
  if (!raw) return undefined;
  try {
    return JSON.parse(raw)?.id;
  } catch {
    return undefined;
  }
};

/**
 * Wraps each tool so a call naming a channel of another platform fails before
 * the tool runs. Calls that name no channel pass through unchanged.
 */
export const scopeToolsToPlatform = (
  tools: Record<string, any>,
  platformName: string,
  providers: string[],
  lookup: ProviderLookup
): Record<string, any> => {
  const scoped: Record<string, any> = {};
  for (const [key, tool] of Object.entries(tools)) {
    if (!tool || typeof tool.execute !== 'function') {
      scoped[key] = tool;
      continue;
    }
    const original = tool.execute.bind(tool);
    scoped[key] = {
      ...tool,
      execute: async (input: any, context: any) => {
        const ids = collectIntegrationIds(input);
        if (ids.length) {
          const orgId = orgIdFrom(context);
          if (!orgId) {
            throw new Error('Organization context missing');
          }
          const providerById = await lookup(orgId);
          const outside = ids.filter((id) => !providers.includes(providerById[id]));
          if (outside.length) {
            throw new Error(
              `The ${platformName} agent can only use ${platformName} channels. ` +
                `Channel ${outside.join(', ')} is not a ${platformName} channel of this workspace.`
            );
          }
        }
        return original(input, context);
      },
    };
  }
  return scoped;
};
