import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RevealContext, Spec } from 'mythik';
import { MythikRenderer } from '../src/MythikRenderer.js';

describe('React Native Reveal context', () => {
  const spec: Spec = {
    root: 'main',
    elements: {
      main: { type: 'stack', children: ['title', 'button'] },
      title: { type: 'text', props: { content: { $state: '/layout/title' } } },
      button: { type: 'button', props: { label: 'Save' }, on: { press: { action: 'setState', params: { statePath: '/layout/title', value: 'Saved' } } } },
    },
  };

  const config = {
    initialState: {
      layout: { title: 'Native Reveal' },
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
          appName: 'native-test',
          environment: { id: 'dev', source: 'host', pointerVersion: 9 },
          includeStatePaths: ['/layout/title', '/auth/token'],
          onContext: (context) => { latest = context; },
        }}
      />,
    );

    await waitFor(() => {
      expect(latest).toBeDefined();
    });
    expect(latest?.runtime).toMatchObject({ renderer: 'react-native', appName: 'native-test', dev: true });
    expect(latest?.environment).toMatchObject({ id: 'dev', pointerVersion: 9 });
    expect(latest?.state.included['/layout/title']).toBe('Native Reveal');
    expect(latest?.state.included['/auth/token']).toBe('[REDACTED]');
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

    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(latest?.events.some((event) => JSON.stringify(event).includes('setState'))).toBe(true);
    });
  });
});
