import type { FetchInterceptor, FrameworkFetchConfig, FrameworkFetch } from './types.js';

function normalizeBaseUrl(baseUrl: string | undefined): string | undefined {
  if (!baseUrl) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid framework fetch baseUrl: ${baseUrl}`);
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    throw new Error(`Invalid framework fetch baseUrl: ${baseUrl}. baseUrl must be an http(s) URL with a hostname`);
  }
  return parsed.toString();
}

export function resolveFrameworkFetchUrl(url: string, baseUrl: string | undefined): string {
  if (!baseUrl) return url;
  try {
    return new URL(url, baseUrl).toString();
  } catch {
    return url;
  }
}

/**
 * Creates a scoped fetch wrapper with an interceptor chain.
 *
 * This is Mythik's internal fetch — used by the dispatcher (fetch/submitForm actions)
 * and dataSources. It does NOT monkey-patch globalThis.fetch.
 *
 * Interceptors run in order:
 *   request interceptors (modify options) → baseFetch → response interceptors (transform response)
 */
export function createFrameworkFetch(config: FrameworkFetchConfig = {}): FrameworkFetch {
  const baseFetch = config.baseFetch ?? globalThis.fetch?.bind(globalThis);
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const interceptors: FetchInterceptor[] = [...(config.interceptors ?? [])];

  function resolveUrl(url: string): string {
    return resolveFrameworkFetchUrl(url, baseUrl);
  }

  async function fetch(url: string, options?: RequestInit): Promise<Response> {
    const resolvedUrl = resolveUrl(url);
    let opts: RequestInit = options ?? {};

    // Run request interceptors in order
    for (const interceptor of interceptors) {
      if (interceptor.request) {
        opts = await interceptor.request(resolvedUrl, opts);
      }
    }

    // Execute the actual fetch
    let response = await baseFetch(resolvedUrl, opts);

    // Run response interceptors in order
    for (const interceptor of interceptors) {
      if (interceptor.response) {
        response = await interceptor.response(response, { url: resolvedUrl, options: opts });
      }
    }

    return response;
  }

  function addInterceptor(interceptor: FetchInterceptor): void {
    interceptors.push(interceptor);
  }

  return { fetch, resolveUrl, addInterceptor };
}
