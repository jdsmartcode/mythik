import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemorySpecStore } from 'mythik';
import type { AppSpec, RevealContext, Spec } from 'mythik';
import { MythikApp } from '../src/MythikApp.js';
import { MythikRenderer } from '../src/MythikRenderer.js';
import { createReactRevealRuntime } from '../src/reveal/runtime.js';

describe('React Reveal context', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const spec: Spec = {
    root: 'main',
    elements: {
      main: { type: 'box', children: ['title', 'button'] },
      title: { type: 'text', props: { content: { $state: '/layout/title' } } },
      button: { type: 'button', props: { label: 'Save' }, on: { press: { action: 'setState', params: { statePath: '/layout/title', value: 'Saved' } } } },
    },
  };

  const config = {
    initialState: {
      layout: { title: 'Hello' },
      auth: { token: 'secret' },
    },
  };

  it('is disabled by default', () => {
    const onContext = vi.fn();
    render(<MythikRenderer spec={spec} config={config} reveal={{ enabled: false, onContext }} />);
    expect(onContext).not.toHaveBeenCalled();
  });

  it('emits redacted context when enabled', async () => {
    let latest: RevealContext | undefined;
    render(
      <MythikRenderer
        spec={spec}
        config={config}
        reveal={{
          enabled: true,
          appName: 'react-test',
          environment: { id: 'dev', source: 'host', pointerVersion: 7 },
          includeStatePaths: ['/layout/title', '/auth/token'],
          onContext: (context) => { latest = context; },
        }}
      />,
    );

    await act(async () => {});
    expect(latest).toBeDefined();
    expect(latest?.runtime).toMatchObject({ renderer: 'react', appName: 'react-test', dev: true });
    expect(latest?.environment).toMatchObject({ id: 'dev', pointerVersion: 7 });
    expect(latest?.state.included['/layout/title']).toBe('Hello');
    expect(latest?.state.included['/auth/token']).toBe('[REDACTED]');
  });

  it('marks eager context emission only when an onContext hook is configured', () => {
    expect(createReactRevealRuntime({ enabled: true })?.emitContextOnRender).toBe(false);
    expect(createReactRevealRuntime({ enabled: true, onContext: () => {} })?.emitContextOnRender).toBe(true);
  });

  it('records action events through dispatcher middleware', async () => {
    let latest: RevealContext | undefined;
    render(
      <MythikRenderer
        spec={spec}
        config={config}
        reveal={{ enabled: true, includeStatePaths: ['/layout/title'], onContext: (context) => { latest = context; } }}
      />,
    );

    screen.getByRole('button', { name: 'Save' }).click();
    await act(async () => {});

    await waitFor(() => {
      expect(latest?.events.some((event) => JSON.stringify(event).includes('setState'))).toBe(true);
    });
  });

  it('registers one bridge session for an app with a screen outlet', async () => {
    const registerUrls: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/v1/register')) {
        registerUrls.push(url);
        return Promise.resolve(new Response(JSON.stringify({ sessionId: `session-${registerUrls.length}` }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }));
      }
      if (url.includes('/v1/sessions/') && url.endsWith('/requests')) {
        return new Promise<Response>((resolve) => {
          init?.signal?.addEventListener('abort', () => resolve(new Response(null, { status: 204 })), { once: true });
        });
      }
      return Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const screenSpec: Spec = {
      root: 'screenRoot',
      elements: {
        screenRoot: { type: 'text', props: { content: 'Home screen' } },
      },
    };
    const appSpec: AppSpec = {
      type: 'app',
      navigation: { type: 'sidebar', initialScreen: 'home' },
      screens: { home: { label: 'Home' } },
      layout: {
        root: 'appRoot',
        elements: {
          appRoot: { type: 'screen-outlet' },
        },
      },
    };

    render(
      <MythikApp
        appSpec={appSpec}
        specStore={new MemorySpecStore({ home: screenSpec })}
        reveal={{
          enabled: true,
          appName: 'app-test',
          bridgeUrl: 'http://127.0.0.1:17373',
          token: 'test-token',
        }}
      />,
    );

    await waitFor(() => expect(screen.getByText('Home screen')).toBeTruthy());
    await waitFor(() => expect(registerUrls).toHaveLength(1));
  });
});
