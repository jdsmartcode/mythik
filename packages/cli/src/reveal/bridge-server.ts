import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import type {
  RevealBridgeAppRegistration,
  RevealBridgeAppSummary,
  RevealBridgeContextResponse,
  RevealBridgePendingRequest,
  RevealBridgeRequestPayload,
} from 'mythik';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '10.0.2.2']);
const DEFAULT_PORT = 17373;
const DEFAULT_POLL_TIMEOUT_MS = 25_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_SESSION_TTL_MS = 60_000;

export interface RevealBridgeServerOptions {
  host?: string;
  port?: number;
  token?: string;
  now?: () => string;
  pollTimeoutMs?: number;
  sessionTtlMs?: number;
}

export interface RevealBridgeServer {
  url: string;
  token: string;
  close: () => Promise<void>;
}

interface PollWaiter {
  res: ServerResponse;
  timer: ReturnType<typeof setTimeout>;
}

interface ResponseWaiter {
  resolve: (response: RevealBridgeContextResponse) => void;
  reject: (error: Error & { statusCode?: number }) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface RevealSession extends RevealBridgeAppSummary {
  clientId?: string;
  pendingRequests: RevealBridgePendingRequest[];
  pollWaiters: PollWaiter[];
}

function assertLocalHost(host: string): void {
  if (!LOCAL_HOSTS.has(host)) {
    throw Object.assign(new Error(`Reveal Bridge refuses non-local host: ${host}`), {
      code: 'REVEAL_HOST_NOT_LOCAL',
    });
  }
}

function createToken(): string {
  return globalThis.crypto?.randomUUID?.() ?? `reveal-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createId(prefix: string): string {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? null;
}

function tokenEquals(actual: string | null, expected: string): boolean {
  if (!actual) return false;
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function hostNameFromHeader(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.startsWith('[')) {
    const end = lower.indexOf(']');
    return end > 0 ? lower.slice(1, end) : null;
  }
  return lower.split(':')[0] ?? null;
}

function isLocalHostName(hostname: string | null): boolean {
  return hostname !== null && LOCAL_HOSTS.has(hostname);
}

function isLocalOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return isLocalHostName(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function rejectNonLocalRequestHost(req: IncomingMessage, res: ServerResponse): boolean {
  if (isLocalHostName(hostNameFromHeader(req.headers.host))) return false;
  sendJson(res, 421, { error: 'Reveal Bridge only accepts local Host headers.' });
  return true;
}

function writeCors(req: IncomingMessage, res: ServerResponse): boolean {
  if (typeof req.headers.origin === 'string' && !isLocalOrigin(req.headers.origin)) {
    sendJson(res, 403, { error: 'Reveal Bridge only accepts local browser origins.' });
    return true;
  }
  // Browser callers send Origin and must get it echoed. CLI callers do not use
  // CORS, so '*' is a harmless fallback that avoids baking Vite's port into the Bridge.
  res.setHeader('access-control-allow-origin', req.headers.origin ?? '*');
  res.setHeader('access-control-allow-headers', 'authorization, content-type');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function sendNoContent(res: ServerResponse): void {
  res.statusCode = 204;
  res.end();
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) {
      throw Object.assign(new Error('Reveal Bridge request body is too large.'), { statusCode: 413 });
    }
  }
  if (!body) return {};
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw Object.assign(new Error('Reveal Bridge received invalid JSON.'), { statusCode: 400 });
  }
}

function appSummary(session: RevealSession): RevealBridgeAppSummary {
  const { clientId: _clientId, pendingRequests: _pendingRequests, pollWaiters: _pollWaiters, ...summary } = session;
  return summary;
}

function normalizedClientId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > 256 ? trimmed.slice(0, 256) : trimmed;
}

function closeSessionWaiters(session: RevealSession): void {
  for (const waiter of session.pollWaiters) {
    clearTimeout(waiter.timer);
    if (!waiter.res.writableEnded) sendNoContent(waiter.res);
  }
  session.pollWaiters.length = 0;
}

function purgeExpiredSessions(sessions: Map<string, RevealSession>, now: string, sessionTtlMs: number): void {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) return;
  for (const [sessionId, session] of sessions) {
    const lastSeenMs = Date.parse(session.lastSeenAt);
    if (!Number.isFinite(lastSeenMs)) continue;
    if (nowMs - lastSeenMs > sessionTtlMs) {
      closeSessionWaiters(session);
      sessions.delete(sessionId);
    }
  }
}

function deliverRequest(session: RevealSession, request: RevealBridgePendingRequest): void {
  session.lastSeenAt = new Date().toISOString();
  const waiter = session.pollWaiters.shift();
  if (waiter) {
    clearTimeout(waiter.timer);
    sendJson(waiter.res, 200, request);
    return;
  }
  session.pendingRequests.push(request);
}

function closeHttpServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

export async function startRevealBridgeServer(options: RevealBridgeServerOptions = {}): Promise<RevealBridgeServer> {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? DEFAULT_PORT;
  const token = options.token ?? createToken();
  const now = options.now ?? (() => new Date().toISOString());
  const pollTimeoutMs = options.pollTimeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
  const sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;

  assertLocalHost(host);

  const sessions = new Map<string, RevealSession>();
  const responseWaiters = new Map<string, ResponseWaiter>();

  const server = createServer(async (req, res) => {
    try {
      if (rejectNonLocalRequestHost(req, res)) return;
      if (writeCors(req, res)) return;
      if (!tokenEquals(bearer(req), token)) {
        sendJson(res, 401, { error: 'Reveal Bridge requires a valid bearer token.' });
        return;
      }

      const url = new URL(req.url ?? '/', `http://${host}`);
      const pathname = url.pathname;
      purgeExpiredSessions(sessions, now(), sessionTtlMs);

      if (req.method === 'POST' && pathname === '/v1/register') {
        const body = await readJson(req) as RevealBridgeAppRegistration;
        const timestamp = now();
        const sessionId = createId('session');
        const clientId = normalizedClientId(body.clientId);
        if (clientId) {
          for (const [existingSessionId, existingSession] of sessions) {
            if (existingSession.clientId === clientId) {
              closeSessionWaiters(existingSession);
              sessions.delete(existingSessionId);
            }
          }
        }
        sessions.set(sessionId, {
          sessionId,
          clientId,
          appName: body.appName,
          runtime: body.runtime,
          environment: body.environment,
          connectedAt: timestamp,
          lastSeenAt: timestamp,
          pendingRequests: [],
          pollWaiters: [],
        });
        sendJson(res, 200, { sessionId });
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/apps') {
        sendJson(res, 200, { apps: Array.from(sessions.values()).map(appSummary) });
        return;
      }

      const requestPollMatch = /^\/v1\/sessions\/([^/]+)\/requests$/.exec(pathname);
      if (req.method === 'GET' && requestPollMatch) {
        const session = sessions.get(decodeURIComponent(requestPollMatch[1] ?? ''));
        if (!session) {
          sendJson(res, 404, { error: 'Reveal session not found.' });
          return;
        }
        session.lastSeenAt = now();
        const pending = session.pendingRequests.shift();
        if (pending) {
          sendJson(res, 200, pending);
          return;
        }
        const waiter: PollWaiter = {
          res,
          timer: setTimeout(() => {
            session.pollWaiters = session.pollWaiters.filter((entry) => entry !== waiter);
            sendNoContent(res);
          }, pollTimeoutMs),
        };
        session.pollWaiters.push(waiter);
        return;
      }

      const responseMatch = /^\/v1\/sessions\/([^/]+)\/responses\/([^/]+)$/.exec(pathname);
      if (req.method === 'POST' && responseMatch) {
        const session = sessions.get(decodeURIComponent(responseMatch[1] ?? ''));
        if (!session) {
          sendJson(res, 404, { error: 'Reveal session not found.' });
          return;
        }
        session.lastSeenAt = now();
        const requestId = decodeURIComponent(responseMatch[2] ?? '');
        const waiter = responseWaiters.get(requestId);
        if (!waiter) {
          sendJson(res, 404, { error: 'Reveal request not found or already resolved.' });
          return;
        }
        const body = await readJson(req) as RevealBridgeContextResponse;
        responseWaiters.delete(requestId);
        clearTimeout(waiter.timer);
        waiter.resolve({ context: body.context });
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/request') {
        const body = await readJson(req) as RevealBridgeRequestPayload;
        const session = sessions.get(body.sessionId);
        if (!session) {
          sendJson(res, 404, { error: 'Reveal session not found.' });
          return;
        }
        const requestId = createId('request');
        const pending: RevealBridgePendingRequest = { requestId, request: body.request };
        const timeoutMs = body.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
        const response = await new Promise<RevealBridgeContextResponse>((resolve, reject) => {
          const timer = setTimeout(() => {
            responseWaiters.delete(requestId);
            reject(Object.assign(new Error('Reveal app did not answer before timeout.'), { statusCode: 504 }));
          }, timeoutMs);
          responseWaiters.set(requestId, { resolve, reject, timer });
          deliverRequest(session, pending);
        });
        sendJson(res, 200, response);
        return;
      }

      sendJson(res, 404, { error: 'Reveal Bridge route not found.' });
    } catch (error) {
      const statusCode = typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
      sendJson(res, statusCode, { error: error instanceof Error ? error.message : 'Reveal Bridge request failed.' });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    url: `http://${host}:${actualPort}`,
    token,
    async close() {
      for (const session of sessions.values()) {
        closeSessionWaiters(session);
      }
      for (const [requestId, waiter] of responseWaiters) {
        responseWaiters.delete(requestId);
        clearTimeout(waiter.timer);
        waiter.reject(Object.assign(new Error('Reveal Bridge closed.'), { statusCode: 503 }));
      }
      await closeHttpServer(server);
    },
  };
}
