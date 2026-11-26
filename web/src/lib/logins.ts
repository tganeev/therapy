export const LOGIN_PREFIXES = [
  'kind', 'brave', 'gentle', 'smart', 'bright', 'calm', 'strong',
  'happy', 'steady', 'active', 'care', 'move', 'vital', 'fresh',
  'light', 'warm',
] as const;

export const LOGIN_SUFFIXES = [
  'step', 'move', 'care', 'life', 'flow', 'body', 'mind', 'fit',
  'health', 'balance', 'friend', 'path', 'start', 'helper', 'progress',
] as const;

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function generateMeaningfulLogin(): string {
  const prefix = pick(LOGIN_PREFIXES);
  const suffix = pick(LOGIN_SUFFIXES);
  return `${prefix}${suffix}`;
}
