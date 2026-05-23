import { describe, expect, it } from 'vitest';
import { buildRevealContext } from '../../src/reveal/context.js';
import type { RenderNode, Spec } from '../../src/types.js';

describe('Reveal security guarantees', () => {
  const spec: Spec = { root: 'main', elements: { main: { type: 'box' } } };

  it('does not include full state when includeStatePaths is empty', () => {
    const context = buildRevealContext({
      request: { kind: 'context' },
      spec,
      stateSnapshot: { secret: 'value', layout: { title: 'A' } },
      includeStatePaths: [],
      runtime: { renderer: 'react', dev: true },
      environment: { id: 'dev', source: 'host' },
      events: [],
    });

    expect(context.state.included).toEqual({});
    expect(JSON.stringify(context)).not.toContain('value');
  });

  it('redacts sensitive keys even when a state path is included', () => {
    const context = buildRevealContext({
      request: { kind: 'context' },
      spec,
      stateSnapshot: { auth: { token: 'secret', user: 'admin' } },
      includeStatePaths: ['/auth'],
      runtime: { renderer: 'react', dev: true },
      environment: { id: 'dev', source: 'host' },
      events: [],
    });

    expect(context.state.included['/auth']).toEqual({ token: '[REDACTED]', user: 'admin' });
    expect(JSON.stringify(context)).not.toContain('secret');
  });

  it('redacts sensitive values exposed through resolved element props', () => {
    const tokenSpec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'box', children: ['tokenText'] },
        tokenText: { type: 'text', props: { content: { $state: '/auth/token' } } },
      },
    };
    const renderTree: RenderNode = {
      type: 'box',
      props: { _elementId: 'main' },
      children: [
        {
          type: 'text',
          props: { _elementId: 'tokenText', content: 'super-secret-token' },
          children: [],
        },
      ],
    };

    const context = buildRevealContext({
      request: { kind: 'element', elementId: 'tokenText' },
      spec: tokenSpec,
      renderTree,
      stateSnapshot: { auth: { token: 'super-secret-token' } },
      includeStatePaths: [],
      runtime: { renderer: 'react', dev: true },
      environment: { id: 'dev', source: 'host' },
      events: [],
    });

    expect(context.element?.resolvedProps).toEqual({ content: '[REDACTED]' });
    expect(JSON.stringify(context)).not.toContain('super-secret-token');
  });

  it('redacts sensitive state write values captured in events', () => {
    const context = buildRevealContext({
      request: { kind: 'context' },
      spec,
      renderTree: { type: 'box', props: { _elementId: 'main' }, children: [] },
      stateSnapshot: { secrets: { token: 'event-secret-token' } },
      includeStatePaths: ['/secrets'],
      runtime: { renderer: 'react-native', dev: true },
      environment: { id: 'android', source: 'host' },
      events: [{
        id: 'event-1',
        at: '2026-05-20T00:00:00.000Z',
        kind: 'action',
        label: 'setState',
        status: 'start',
        details: {
          params: {
            statePath: '/secrets/token',
            value: 'event-secret-token',
          },
        },
      }],
    });

    expect(JSON.stringify(context)).not.toContain('event-secret-token');
    expect(context.events).toMatchObject([{
      details: { params: { statePath: '/secrets/token', value: '[REDACTED]' } },
    }]);
  });

  it('does not mark production context as patchable without version metadata', () => {
    const context = buildRevealContext({
      request: { kind: 'screen', screenId: 'home' },
      spec,
      stateSnapshot: {},
      includeStatePaths: [],
      runtime: { renderer: 'react', dev: false },
      environment: { id: 'production', source: 'host' },
      events: [],
    });

    expect(context.patchTarget.canPatch).toBe(false);
  });
});
