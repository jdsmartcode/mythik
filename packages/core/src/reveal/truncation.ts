import type { RevealContext, RevealLimits } from './types.js';

export const DEFAULT_REVEAL_LIMITS: Required<RevealLimits> = {
  maxBytes: 64_000,
  maxEvents: 50,
  maxStateValueBytes: 8_000,
};

function cloneContext(context: RevealContext): RevealContext {
  return JSON.parse(JSON.stringify(context)) as RevealContext;
}

function byteLength(value: unknown): number {
  const json = typeof value === 'string' ? value : JSON.stringify(value);
  if (typeof json !== 'string') return 0;
  return new TextEncoder().encode(json).length;
}

export function applyRevealLimits(context: RevealContext, limits: RevealLimits = {}): RevealContext {
  const resolved = { ...DEFAULT_REVEAL_LIMITS, ...limits };
  const next = cloneContext(context);
  next.limits.maxBytes = resolved.maxBytes;
  next.limits.maxEvents = resolved.maxEvents;
  next.limits.truncated = false;

  for (const [path, value] of Object.entries(next.state.included)) {
    if (byteLength(value) > resolved.maxStateValueBytes) {
      next.state.included[path] = '[TRUNCATED]';
      next.state.omitted = [...next.state.omitted, `${path} omitted after state value byte limit`];
      next.limits.truncated = true;
      next.limits.reason = 'state value byte limit exceeded';
    }
  }

  if (next.events.length > resolved.maxEvents) {
    next.events = next.events.slice(next.events.length - resolved.maxEvents);
    next.limits.truncated = true;
    next.limits.reason = 'event limit exceeded';
  }

  const size = () => byteLength(next);
  if (size() > resolved.maxBytes) {
    next.state.included = {};
    next.state.omitted = [...next.state.omitted, 'state omitted after byte limit'];
    next.limits.truncated = true;
    next.limits.reason = 'byte limit exceeded';
  }

  if (size() > resolved.maxBytes) {
    next.events = [];
    next.limits.truncated = true;
    next.limits.reason = 'byte limit exceeded';
  }

  return next;
}
