import type { RevealBridgeAppSummary, RevealContextRequestSummary } from 'mythik';

function auth(token: string): HeadersInit {
  return { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, '')}${path}`;
}

export async function listRevealApps(input: { bridgeUrl: string; token: string }): Promise<RevealBridgeAppSummary[]> {
  const response = await fetch(joinUrl(input.bridgeUrl, '/v1/apps'), { headers: auth(input.token) });
  if (!response.ok) throw new Error(`Reveal Bridge rejected apps request: HTTP ${response.status}`);
  const body = await response.json() as { apps?: RevealBridgeAppSummary[] };
  return [...(body.apps ?? [])].sort((a, b) => appTimestamp(b) - appTimestamp(a));
}

function appTimestamp(app: RevealBridgeAppSummary): number {
  const value = app.lastSeenAt ?? app.connectedAt;
  const timestamp = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export async function requestRevealContext(input: {
  bridgeUrl: string;
  token: string;
  sessionId: string;
  request: RevealContextRequestSummary;
  timeoutMs?: number;
}): Promise<unknown> {
  const response = await fetch(joinUrl(input.bridgeUrl, '/v1/request'), {
    method: 'POST',
    headers: auth(input.token),
    body: JSON.stringify({ sessionId: input.sessionId, request: input.request, timeoutMs: input.timeoutMs }),
  });
  if (!response.ok) throw new Error(`Reveal Bridge request failed: HTTP ${response.status}`);
  const body = await response.json() as { context?: unknown };
  return body.context;
}
