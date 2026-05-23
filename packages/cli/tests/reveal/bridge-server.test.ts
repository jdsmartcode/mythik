import { request as httpRequest } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startRevealBridgeServer } from '../../src/reveal/bridge-server.js';

async function json(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  return { response, body: await response.json().catch(() => undefined) };
}

function requestStatus(url: string, headers: Record<string, string>): Promise<number> {
  const parsed = new URL(url);
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname,
      method: 'GET',
      headers,
    }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode ?? 0));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('Reveal Bridge server', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('rejects requests without the token', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const { response } = await json(`${server.url}/v1/apps`);
      expect(response.status).toBe(401);
    } finally {
      await server.close();
    }
  });

  it('registers an app and lists it for authenticated clients', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const register = await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'demo', runtime: { renderer: 'react' }, environment: { id: 'dev' } }),
      });
      expect(register.response.status).toBe(200);

      const apps = await json(`${server.url}/v1/apps`, { headers: { authorization: 'Bearer secret' } });
      expect(apps.body.apps).toHaveLength(1);
      expect(apps.body.apps[0]).toMatchObject({ appName: 'demo' });
    } finally {
      await server.close();
    }
  });

  it('replaces an older session when the same client registers again', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const first = await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ clientId: 'tab-1', appName: 'stale', runtime: { renderer: 'react' } }),
      });
      expect(first.response.status).toBe(200);

      const second = await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ clientId: 'tab-1', appName: 'active', runtime: { renderer: 'react' } }),
      });
      expect(second.response.status).toBe(200);
      expect(second.body.sessionId).not.toBe(first.body.sessionId);

      const apps = await json(`${server.url}/v1/apps`, { headers: { authorization: 'Bearer secret' } });
      expect(apps.body.apps).toHaveLength(1);
      expect(apps.body.apps[0]).toMatchObject({ sessionId: second.body.sessionId, appName: 'active' });
    } finally {
      await server.close();
    }
  });

  it('round-trips a context request through long polling', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const register = await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'demo', runtime: { renderer: 'react' }, environment: { id: 'dev' } }),
      });
      const sessionId = register.body.sessionId as string;

      const pollPromise = json(`${server.url}/v1/sessions/${sessionId}/requests`, {
        headers: { authorization: 'Bearer secret' },
      });

      const requestPromise = json(`${server.url}/v1/request`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, request: { kind: 'context' }, timeoutMs: 2000 }),
      });

      const poll = await pollPromise;
      expect(poll.body.request.kind).toBe('context');

      await json(`${server.url}/v1/sessions/${sessionId}/responses/${poll.body.requestId}`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ context: { kind: 'mythik.reveal.context', schemaVersion: 1 } }),
      });

      const result = await requestPromise;
      expect(result.response.status).toBe(200);
      expect(result.body.context.kind).toBe('mythik.reveal.context');
    } finally {
      await server.close();
    }
  });

  it('returns 204 when no app request arrives before poll timeout', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret', pollTimeoutMs: 20 });
    try {
      const register = await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'idle' }),
      });
      const response = await fetch(`${server.url}/v1/sessions/${register.body.sessionId}/requests`, {
        headers: { authorization: 'Bearer secret' },
      });
      expect(response.status).toBe(204);
    } finally {
      await server.close();
    }
  });

  it('times out context requests when an app does not answer', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const register = await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'silent' }),
      });

      const result = await json(`${server.url}/v1/request`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: register.body.sessionId, request: { kind: 'context' }, timeoutMs: 20 }),
      });
      expect(result.response.status).toBe(504);
    } finally {
      await server.close();
    }
  });

  it('handles browser CORS preflight', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const response = await fetch(`${server.url}/v1/register`, {
        method: 'OPTIONS',
        headers: {
          origin: 'http://localhost:5173',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization, content-type',
        },
      });
      expect(response.status).toBe(204);
      expect(response.headers.get('access-control-allow-methods')).toContain('POST');
      expect(response.headers.get('access-control-allow-headers')).toContain('authorization');
      expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    } finally {
      await server.close();
    }
  });

  it('accepts Android emulator loopback Host headers', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      await expect(requestStatus(`${server.url}/v1/apps`, {
        authorization: 'Bearer secret',
        host: '10.0.2.2:17373',
      })).resolves.toBe(200);
    } finally {
      await server.close();
    }
  });
  it('rejects non-local Host headers', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      await expect(requestStatus(`${server.url}/v1/apps`, {
        authorization: 'Bearer secret',
        host: 'evil.test',
      })).resolves.toBe(421);
    } finally {
      await server.close();
    }
  });

  it('rejects non-local browser origins', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      const result = await fetch(`${server.url}/v1/register`, {
        method: 'OPTIONS',
        headers: {
          origin: 'https://evil.test',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization, content-type',
        },
      });
      expect(result.status).toBe(403);
    } finally {
      await server.close();
    }
  });

  it('purges sessions that have been idle past the session TTL', async () => {
    let current = 0;
    const server = await startRevealBridgeServer({
      host: '127.0.0.1',
      port: 0,
      token: 'secret',
      sessionTtlMs: 100,
      now: () => new Date(current).toISOString(),
    });
    try {
      await json(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'stale', runtime: { renderer: 'react-native' } }),
      });
      current = 200;
      const apps = await json(`${server.url}/v1/apps`, { headers: { authorization: 'Bearer secret' } });
      expect(apps.body.apps).toHaveLength(0);
    } finally {
      await server.close();
    }
  });

  it('refuses non-local host binding', async () => {
    await expect(startRevealBridgeServer({ host: '192.168.1.10', port: 0, token: 'secret' })).rejects.toMatchObject({
      code: 'REVEAL_HOST_NOT_LOCAL',
    });
  });

  it('refuses wildcard host binding', async () => {
    await expect(startRevealBridgeServer({ host: '0.0.0.0', port: 0, token: 'secret' })).rejects.toMatchObject({
      code: 'REVEAL_HOST_NOT_LOCAL',
    });
    await expect(startRevealBridgeServer({ host: '::', port: 0, token: 'secret' })).rejects.toMatchObject({
      code: 'REVEAL_HOST_NOT_LOCAL',
    });
  });
});
