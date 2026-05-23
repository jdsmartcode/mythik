import type { RevealContext, RevealContextRequestSummary, RevealEnvironmentSummary } from 'mythik';

type RevealFetch = (input: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

export interface RevealBridgeClientConfig {
  enabled?: boolean;
  bridgeUrl?: string;
  token?: string;
  clientId?: string;
  appName?: string;
  environment?: RevealEnvironmentSummary;
  fetcher?: RevealFetch;
  getContext?: (request: RevealContextRequestSummary) => Promise<RevealContext | null>;
}

export interface RevealBridgeClient {
  start: () => Promise<void>;
  stop: () => void;
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}${path}`;
}

function nextTurn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

const memoryClientIds = new Map<string, string>();

function randomClientId(): string {
  return `react-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

function clientStorageKey(config: RevealBridgeClientConfig): string {
  const app = config.appName ?? 'app';
  const environment = config.environment?.id ?? 'default';
  const bridge = config.bridgeUrl ?? 'bridge';
  return `mythik:reveal:client:${bridge}:${app}:${environment}`;
}

function resolveClientId(config: RevealBridgeClientConfig): string {
  if (config.clientId && config.clientId.trim()) return config.clientId.trim();
  const key = clientStorageKey(config);
  try {
    const storage = globalThis.sessionStorage;
    if (!storage) {
      const existing = memoryClientIds.get(key);
      if (existing) return existing;
      const next = randomClientId();
      memoryClientIds.set(key, next);
      return next;
    }
    const existing = storage?.getItem(key);
    if (existing) return existing;
    const next = randomClientId();
    storage?.setItem(key, next);
    return next;
  } catch {
    const existing = memoryClientIds.get(key);
    if (existing) return existing;
    const next = randomClientId();
    memoryClientIds.set(key, next);
    return next;
  }
}

export function createRevealBridgeClient(config: RevealBridgeClientConfig): RevealBridgeClient {
  let stopped = false;
  let started = false;
  let sessionId: string | null = null;
  let activeController: AbortController | null = null;
  const fetcher: RevealFetch = config.fetcher ?? ((input, init) => fetch(input, init));
  const headers = () => ({ authorization: `Bearer ${config.token}`, 'content-type': 'application/json' });
  const clientId = resolveClientId(config);

  async function poll(): Promise<void> {
    while (!stopped && sessionId && config.bridgeUrl && config.token) {
      activeController = new AbortController();
      let response: Pick<Response, 'ok' | 'status' | 'json'>;
      try {
        response = await fetcher(joinUrl(config.bridgeUrl, `/v1/sessions/${sessionId}/requests`), {
          headers: headers(),
          signal: activeController.signal,
        });
      } catch (error) {
        if (stopped || (error instanceof Error && error.name === 'AbortError')) break;
        // Keep Reveal diagnostic transport best-effort. A broken Bridge should
        // never break the user's app runtime.
        break;
      } finally {
        activeController = null;
      }
      if (stopped) break;
      if (response.status === 204) {
        await nextTurn();
        continue;
      }
      if (!response.ok) break;
      const payload = await response.json() as { requestId?: string; request?: RevealContextRequestSummary };
      if (stopped || !payload.requestId || !payload.request) break;
      const context = await config.getContext?.(payload.request);
      if (!context) continue;
      await fetcher(joinUrl(config.bridgeUrl, `/v1/sessions/${sessionId}/responses/${payload.requestId}`), {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ context }),
      });
    }
  }

  return {
    async start() {
      if (started || config.enabled !== true || !config.bridgeUrl || !config.token) return;
      started = true;
      stopped = false;
      const response = await fetcher(joinUrl(config.bridgeUrl, '/v1/register'), {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          clientId,
          appName: config.appName,
          runtime: { renderer: 'react' },
          environment: config.environment,
        }),
      });
      if (!response.ok) return;
      const body = await response.json() as { sessionId?: string };
      if (!body.sessionId) return;
      sessionId = body.sessionId;
      void poll();
    },
    stop() {
      stopped = true;
      activeController?.abort();
      activeController = null;
    },
  };
}
