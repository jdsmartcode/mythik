import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, waitFor, screen } from '@testing-library/react';
import { MemorySpecStore, type AppSpec, type Spec } from 'mythik';
import { MythikApp } from '../src/MythikApp.js';

const screenSpec: Spec = {
  root: 'main',
  initialActions: [
    { action: 'fetch', params: { url: '/api/native-data', target: '/nativeData' } },
  ],
  elements: {
    main: { type: 'text', props: { content: 'Native Dashboard' } },
  },
};

const appSpec: AppSpec = {
  type: 'app',
  name: 'NativeTest',
  navigation: {
    type: 'tabs',
    initialScreen: 'dashboard',
    menu: ['dashboard'],
  },
  screens: {
    dashboard: { label: 'Dashboard' },
  },
};

describe('React Native MythikApp apiBaseUrl', () => {
  it('resolves runtime fetches through apiBaseUrl', async () => {
    const specStore = new MemorySpecStore({ dashboard: screenSpec });
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));

    render(
      <MythikApp
        appSpec={appSpec}
        specStore={specStore}
        fetcher={fetcher}
        apiBaseUrl="http://localhost:3010"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Native Dashboard')).toBeTruthy();
    });
    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith('http://localhost:3010/api/native-data', expect.any(Object));
    });
  });

  it('rejects non-http apiBaseUrl values', () => {
    const specStore = new MemorySpecStore({ dashboard: screenSpec });

    expect(() => render(
      <MythikApp appSpec={appSpec} specStore={specStore} apiBaseUrl="file:///tmp/api" />,
    )).toThrow(/apiBaseUrl/i);
  });
});
