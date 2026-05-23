import { describe, expect, it, vi } from 'vitest';
import { createRevealBridgeClient } from '../src/reveal/bridge-client.js';

describe('React Reveal Bridge client', () => {
  it('does not connect when config is disabled', async () => {
    const fetcher = vi.fn();
    const client = createRevealBridgeClient({ enabled: false, bridgeUrl: 'http://127.0.0.1:1', token: 'x', fetcher });
    await client.start();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('registers with bearer token when enabled', async () => {
    const fetcher = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ sessionId: 's1' }) }));
    const client = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      appName: 'demo',
      fetcher,
      getContext: async () => ({ kind: 'mythik.reveal.context', schemaVersion: 1 }) as never,
    });

    await client.start();
    expect(fetcher).toHaveBeenCalledWith(
      'http://127.0.0.1:17373/v1/register',
      expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ authorization: 'Bearer secret' }) }),
    );
    client.stop();
  });

  it('sends a stable client id during registration', async () => {
    const fetcher = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ sessionId: 's1' }) }));
    const client = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      clientId: 'react-tab-1',
      fetcher,
      getContext: async () => ({ kind: 'mythik.reveal.context', schemaVersion: 1 }) as never,
    });

    await client.start();
    const registerBody = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(registerBody.clientId).toBe('react-tab-1');
    client.stop();
  });

  it('reuses the generated client id for the same browser tab config', async () => {
    window.sessionStorage.clear();
    const registerBodies: Array<Record<string, unknown>> = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/v1/register')) {
        registerBodies.push(JSON.parse(String(init?.body)));
        return { ok: true, status: 200, json: async () => ({ sessionId: `s${registerBodies.length}` }) };
      }
      return { ok: true, status: 204, json: async () => ({}) };
    });
    const first = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      appName: 'demo',
      environment: { id: 'dev' },
      fetcher,
      getContext: async () => ({ kind: 'mythik.reveal.context', schemaVersion: 1 }) as never,
    });
    const second = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      appName: 'demo',
      environment: { id: 'dev' },
      fetcher,
      getContext: async () => ({ kind: 'mythik.reveal.context', schemaVersion: 1 }) as never,
    });

    await first.start();
    await second.start();
    expect(registerBodies).toHaveLength(2);
    expect(registerBodies[0]?.clientId).toMatch(/^react-/);
    expect(registerBodies[1]?.clientId).toBe(registerBodies[0]?.clientId);
    first.stop();
    second.stop();
  });

  it('responds to pending context requests', async () => {
    const calls: string[] = [];
    let servedRequest = false;
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/v1/register')) {
        return { ok: true, status: 200, json: async () => ({ sessionId: 's1' }) };
      }
      if (url.endsWith('/v1/sessions/s1/requests')) {
        if (servedRequest) {
          await new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
          });
        }
        servedRequest = true;
        return { ok: true, status: 200, json: async () => ({ requestId: 'r1', request: { kind: 'screen', screenId: 'dashboard' } }) };
      }
      if (url.endsWith('/v1/sessions/s1/responses/r1')) {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    const getContext = vi.fn(async () => ({ kind: 'mythik.reveal.context', schemaVersion: 1 }) as never);
    const client = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      fetcher: fetcher as never,
      getContext,
    });

    await client.start();
    await vi.waitFor(() => {
      expect(calls).toContain('POST http://127.0.0.1:17373/v1/sessions/s1/responses/r1');
    });
    expect(getContext).toHaveBeenCalledWith({ kind: 'screen', screenId: 'dashboard' });
    client.stop();
  });

  it('aborts long polling on stop', async () => {
    const getContext = vi.fn();
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      if (String(_url).endsWith('/v1/register')) {
        return { ok: true, status: 200, json: async () => ({ sessionId: 's1' }) };
      }
      await new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
      return { ok: true, status: 200, json: async () => ({ requestId: 'r1', request: { kind: 'context' } }) };
    });
    const client = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      fetcher: fetcher as never,
      getContext,
    });

    await client.start();
    client.stop();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getContext).not.toHaveBeenCalled();
  });

  it('does not start polling if stopped while registration is resolving', async () => {
    let resolveJson: ((value: { sessionId: string }) => void) | undefined;
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/v1/register')) {
        return {
          ok: true,
          status: 200,
          json: async () => await new Promise<{ sessionId: string }>((resolve) => {
            resolveJson = resolve;
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    const client = createRevealBridgeClient({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      fetcher,
      getContext: async () => ({ kind: 'mythik.reveal.context', schemaVersion: 1 }) as never,
    });

    const startPromise = client.start();
    await vi.waitFor(() => expect(resolveJson).toBeDefined());
    client.stop();
    resolveJson?.({ sessionId: 's1' });
    await startPromise;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
