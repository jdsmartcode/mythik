import { describe, expect, it } from 'vitest';
import { createDataSourcesEngine } from '../../src/data/data-sources.js';
import { createResolver } from '../../src/expressions/resolver.js';
import { createStateStore } from '../../src/state/store.js';

describe('DataSourcesEngine Reveal observer', () => {
  it('emits start and success summaries without recording response bodies', async () => {
    const store = createStateStore({});
    const resolver = createResolver({ store });
    const events: Array<Record<string, unknown>> = [];
    const engine = createDataSourcesEngine({
      store,
      resolver,
      dataSources: {
        users: { url: '/api/users', target: '/users', initialFetch: false },
      },
      fetcher: async () => ({ ok: true, status: 200, json: async () => [{ id: 1, token: 'secret' }] }),
      observer: { onDataSourceEvent: (event) => events.push(event as unknown as Record<string, unknown>) },
    });

    engine.mount();
    await engine.refresh('users');
    engine.unmount();

    expect(events.map((event) => event.status)).toEqual(['start', 'success']);
    expect(events[1]).toMatchObject({ id: 'users', target: '/users', status: 'success', statusCode: 200 });
    expect(events[1]).not.toHaveProperty('body');
    expect(events[1]).not.toHaveProperty('data');
  });

  it('emits http-error summaries without recording secret response bodies', async () => {
    const store = createStateStore({});
    const resolver = createResolver({ store });
    const events: Array<Record<string, unknown>> = [];
    const engine = createDataSourcesEngine({
      store,
      resolver,
      dataSources: {
        users: { url: '/api/users', target: '/users', initialFetch: false },
      },
      fetcher: async () => ({ ok: false, status: 401, json: async () => ({ error: 'Invalid token sk_live_abc' }) }),
      observer: { onDataSourceEvent: (event) => events.push(event as unknown as Record<string, unknown>) },
    });

    engine.mount();
    await engine.refresh('users');
    engine.unmount();

    expect(events.map((event) => event.status)).toEqual(['start', 'http-error']);
    expect(events[1]).toMatchObject({ id: 'users', target: '/users', status: 'http-error', statusCode: 401 });
    expect(JSON.stringify(events)).not.toContain('sk_live_abc');
  });
});
