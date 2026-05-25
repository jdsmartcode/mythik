import { describe, it, expect, vi } from 'vitest';
import { createFrameworkFetch } from '../../src/fetch/framework-fetch.js';
import type { FetchInterceptor } from '../../src/fetch/types.js';

function mockResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });
}

describe('Framework Fetch', () => {
  it('calls baseFetch with url and options', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({ baseFetch });

    await ff.fetch('https://api.test.com/data', { method: 'GET' });

    expect(baseFetch).toHaveBeenCalledTimes(1);
    expect(baseFetch.mock.calls[0][0]).toBe('https://api.test.com/data');
  });

  it('works with zero interceptors', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({ baseFetch, interceptors: [] });

    const res = await ff.fetch('https://api.test.com/data');
    expect(await res.text()).toBe('ok');
  });

  it('runs request interceptors in order', async () => {
    const order: string[] = [];
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [
        { name: 'first', request: (_url, opts) => { order.push('first'); return opts; } },
        { name: 'second', request: (_url, opts) => { order.push('second'); return opts; } },
      ],
    });

    await ff.fetch('https://api.test.com/data');
    expect(order).toEqual(['first', 'second']);
  });

  it('request interceptor can modify headers', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [{
        name: 'custom-header',
        request: (_url, opts) => ({
          ...opts,
          headers: { ...(opts.headers as Record<string, string>), 'X-Custom': 'value' },
        }),
      }],
    });

    await ff.fetch('https://api.test.com/data', { headers: {} });
    const calledOpts = baseFetch.mock.calls[0][1];
    expect((calledOpts.headers as Record<string, string>)['X-Custom']).toBe('value');
  });

  it('request interceptor can modify method', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [{
        name: 'force-post',
        request: (_url, opts) => ({ ...opts, method: 'POST' }),
      }],
    });

    await ff.fetch('https://api.test.com/data', { method: 'GET' });
    expect(baseFetch.mock.calls[0][1].method).toBe('POST');
  });

  it('response interceptor can transform response', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('original'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [{
        name: 'transform',
        response: () => mockResponse('transformed'),
      }],
    });

    const res = await ff.fetch('https://api.test.com/data');
    expect(await res.text()).toBe('transformed');
  });

  it('response interceptors run in order', async () => {
    const order: string[] = [];
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [
        { name: 'first', response: (res) => { order.push('first'); return res; } },
        { name: 'second', response: (res) => { order.push('second'); return res; } },
      ],
    });

    await ff.fetch('https://api.test.com/data');
    expect(order).toEqual(['first', 'second']);
  });

  it('interceptor with both request and response hooks', async () => {
    const order: string[] = [];
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [{
        name: 'full',
        request: (_url, opts) => { order.push('req'); return opts; },
        response: (res) => { order.push('res'); return res; },
      }],
    });

    await ff.fetch('https://api.test.com/data');
    expect(order).toEqual(['req', 'res']);
  });

  it('async interceptors are awaited', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseFetch,
      interceptors: [{
        name: 'async',
        request: async (_url, opts) => {
          await new Promise(r => setTimeout(r, 10));
          return { ...opts, headers: { ...(opts.headers as Record<string, string>), 'X-Async': 'yes' } };
        },
      }],
    });

    await ff.fetch('https://api.test.com/data', { headers: {} });
    expect((baseFetch.mock.calls[0][1].headers as Record<string, string>)['X-Async']).toBe('yes');
  });

  it('default options are provided when none given', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({ baseFetch });

    await ff.fetch('https://api.test.com/data');
    expect(baseFetch.mock.calls[0][1]).toBeDefined();
  });

  it('addInterceptor adds interceptor dynamically', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({ baseFetch });

    ff.addInterceptor({
      name: 'dynamic',
      request: (_url, opts) => ({
        ...opts,
        headers: { ...(opts.headers as Record<string, string>), 'X-Dynamic': 'true' },
      }),
    });

    await ff.fetch('https://api.test.com/data', { headers: {} });
    expect((baseFetch.mock.calls[0][1].headers as Record<string, string>)['X-Dynamic']).toBe('true');
  });

  it('resolves relative URLs before request interceptors and baseFetch', async () => {
    const seenByInterceptor: string[] = [];
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({
      baseUrl: 'http://localhost:3010',
      baseFetch,
      interceptors: [{
        name: 'capture-url',
        request: (url, opts) => {
          seenByInterceptor.push(url);
          return opts;
        },
      }],
    });

    await ff.fetch('/api/orders', { method: 'GET' });

    expect(seenByInterceptor).toEqual(['http://localhost:3010/api/orders']);
    expect(baseFetch.mock.calls[0][0]).toBe('http://localhost:3010/api/orders');
  });

  it('does not rewrite absolute third-party URLs through baseUrl', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({ baseUrl: 'http://localhost:3010', baseFetch });

    await ff.fetch('https://third.example/api');

    expect(baseFetch.mock.calls[0][0]).toBe('https://third.example/api');
  });

  it('treats protocol-relative URLs as absolute network URLs', async () => {
    const baseFetch = vi.fn().mockResolvedValue(mockResponse('ok'));
    const ff = createFrameworkFetch({ baseUrl: 'http://localhost:3010', baseFetch });

    await ff.fetch('//third.example/api');

    expect(baseFetch.mock.calls[0][0]).toBe('http://third.example/api');
  });

  it('throws at construction for invalid baseUrl', () => {
    expect(() => createFrameworkFetch({ baseUrl: 'not a url', baseFetch: vi.fn() })).toThrow(/baseUrl/i);
  });

  it.each(['file:///tmp/app/', 'data:text/plain,hello', 'mailto:admin@example.com', 'javascript:alert(1)'])(
    'rejects non-http baseUrl %s',
    (baseUrl) => {
      expect(() => createFrameworkFetch({ baseUrl, baseFetch: vi.fn() })).toThrow(/http/i);
    },
  );

  it('exposes the same resolver used by fetch for URL guards and editor sessions', () => {
    const ff = createFrameworkFetch({ baseUrl: 'http://localhost:3010/api/', baseFetch: vi.fn() });

    expect(ff.resolveUrl('orders')).toBe('http://localhost:3010/api/orders');
    expect(ff.resolveUrl('/orders')).toBe('http://localhost:3010/orders');
    expect(ff.resolveUrl('https://third.example/orders')).toBe('https://third.example/orders');
  });
});
