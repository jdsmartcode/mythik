import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runRevealCommand } from '../../src/commands/reveal.js';
import { startRevealBridgeServer } from '../../src/reveal/bridge-server.js';
import { clearRevealSession, writeRevealSession } from '../../src/reveal/session-file.js';

describe('reveal command', () => {
  it('prints Bridge start instructions without exposing context data', async () => {
    const sessionFile = join(tmpdir(), `mythik-reveal-start-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    const result = await runRevealCommand({ action: 'start', dryRun: true, port: 17373, token: 'secret', sessionFile });
    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('MYTHIK_REVEAL_URL=http://127.0.0.1:17373');
    expect(result.output).toContain('MYTHIK_REVEAL_TOKEN=secret');
  });

  it('lists registered apps from a running Bridge', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      await fetch(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'demo', runtime: { renderer: 'react' }, environment: { id: 'dev' } }),
      });

      const result = await runRevealCommand({ action: 'apps', bridgeUrl: server.url, token: 'secret', json: true });
      const payload = JSON.parse(result.output) as { apps: Array<{ appName: string }> };
      expect(result.exitCode).toBe(0);
      expect(payload.apps[0].appName).toBe('demo');
    } finally {
      await server.close();
    }
  });

  it('lists the most recently seen app first', async () => {
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      await fetch(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'stale-demo', runtime: { renderer: 'react' }, environment: { id: 'dev' } }),
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
      await fetch(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'active-demo', runtime: { renderer: 'react' }, environment: { id: 'dev' } }),
      });

      const result = await runRevealCommand({ action: 'apps', bridgeUrl: server.url, token: 'secret', json: true });
      const payload = JSON.parse(result.output) as { apps: Array<{ appName: string }> };
      expect(payload.apps.map((app) => app.appName)).toEqual(['active-demo', 'stale-demo']);
    } finally {
      await server.close();
    }
  });

  it('uses the local session file for current context requests', async () => {
    const sessionFile = join(tmpdir(), `mythik-reveal-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    const server = await startRevealBridgeServer({ host: '127.0.0.1', port: 0, token: 'secret' });
    try {
      await writeRevealSession({ port: 0, bridgeUrl: server.url, token: 'secret', pid: process.pid }, sessionFile);
      const register = await fetch(`${server.url}/v1/register`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ appName: 'demo', runtime: { renderer: 'react' }, environment: { id: 'dev' } }),
      }).then((response) => response.json()) as { sessionId: string };

      const currentPromise = runRevealCommand({ action: 'current', sessionFile, json: true });
      const pending = await fetch(`${server.url}/v1/sessions/${register.sessionId}/requests`, {
        headers: { authorization: 'Bearer secret' },
      });
      const request = await pending.json() as { requestId: string; request: { kind: string } };
      expect(request.request.kind).toBe('current');
      await fetch(`${server.url}/v1/sessions/${register.sessionId}/responses/${request.requestId}`, {
        method: 'POST',
        headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
        body: JSON.stringify({ context: { ok: true } }),
      });

      const result = await currentPromise;
      expect(result.exitCode).toBe(0);
      expect(JSON.parse(result.output)).toEqual({ ok: true });
    } finally {
      await clearRevealSession(sessionFile);
      await server.close();
    }
  });

  it('clears the local session file on stop', async () => {
    const sessionFile = join(tmpdir(), `mythik-reveal-stop-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    await writeRevealSession({ port: 17373, bridgeUrl: 'http://127.0.0.1:17373', token: 'secret', pid: 9_999_999 }, sessionFile);

    const result = await runRevealCommand({ action: 'stop', sessionFile });

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('stopped');
    await expect(runRevealCommand({ action: 'apps', sessionFile })).rejects.toThrow('Missing Reveal token');
  });
});
