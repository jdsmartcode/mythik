import type { RevealRedactionPolicy } from './types.js';

export const DEFAULT_REVEAL_SENSITIVE_KEYS = [
  'authorization',
  'cookie',
  'password',
  'secret',
  'token',
  'accessToken',
  'refreshToken',
  'apiKey',
  'apikey',
  'key',
  'credential',
];

export const DEFAULT_REVEAL_REDACTION: Required<RevealRedactionPolicy> = {
  sensitiveKeys: DEFAULT_REVEAL_SENSITIVE_KEYS,
  includePaths: [],
  redactPaths: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pathParts(path: string): string[] {
  return path.split('/').filter(Boolean).map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function getAtPath(root: unknown, path: string): unknown {
  let current = root;
  for (const part of pathParts(path)) {
    if (Array.isArray(current)) {
      current = current[Number(part)];
    } else if (isRecord(current)) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function keyTokens(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .map((part) => part.toLowerCase())
    .filter(Boolean);
}

export function isRevealSensitiveKey(key: string, policy: RevealRedactionPolicy = DEFAULT_REVEAL_REDACTION): boolean {
  const lower = key.toLowerCase();
  const normalized = lower.replace(/[^a-z0-9]/g, '');
  const tokens = keyTokens(key);
  const keys = policy.sensitiveKeys ?? DEFAULT_REVEAL_SENSITIVE_KEYS;
  return keys.some((candidate) => {
    const candidateLower = candidate.toLowerCase();
    const candidateNormalized = candidateLower.replace(/[^a-z0-9]/g, '');
    return lower === candidateLower || normalized === candidateNormalized || tokens.includes(candidateLower);
  });
}

export function isRevealSensitivePath(path: string, policy: RevealRedactionPolicy = DEFAULT_REVEAL_REDACTION): boolean {
  const parts = pathParts(path);
  const lastSegment = parts[parts.length - 1] ?? '';
  return isRevealSensitiveKey(lastSegment, policy);
}

export function redactRevealValue(value: unknown, policy: RevealRedactionPolicy = DEFAULT_REVEAL_REDACTION): unknown {
  if (Array.isArray(value)) return value.map((item) => redactRevealValue(item, policy));
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    out[key] = isRevealSensitiveKey(key, policy) ? '[REDACTED]' : redactRevealValue(child, policy);
  }
  return out;
}

export function pickRevealStatePaths(
  snapshot: unknown,
  options: {
    includePaths: string[];
    redactPaths: string[];
    redaction?: RevealRedactionPolicy;
  },
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const policy = options.redaction ?? DEFAULT_REVEAL_REDACTION;
  for (const path of options.includePaths) {
    const value = getAtPath(snapshot, path);
    const forceRedact = options.redactPaths.some((redactPath) => path === redactPath || path.startsWith(`${redactPath}/`));
    const pathIsSensitive = isRevealSensitivePath(path, policy);
    out[path] = (forceRedact || pathIsSensitive) ? '[REDACTED]' : redactRevealValue(value, policy);
  }
  return out;
}
