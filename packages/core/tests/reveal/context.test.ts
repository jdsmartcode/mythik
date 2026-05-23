import { describe, expect, it } from 'vitest';
import { buildRevealContext } from '../../src/reveal/context.js';
import type { RenderNode, Spec } from '../../src/types.js';

const spec: Spec = {
  root: 'main',
  elements: {
    main: { type: 'box', children: ['title'] },
    title: { type: 'text', props: { content: { $state: '/layout/title' } } },
  },
};

const tree: RenderNode = {
  type: 'box',
  key: 'main',
  props: { _elementId: 'main' },
  children: [
    { type: 'text', key: 'title', props: { _elementId: 'title', content: 'Hello' }, children: [] },
  ],
};

describe('Reveal context builder', () => {
  it('builds app-level context with environment and patch target metadata', () => {
    const context = buildRevealContext({
      request: { kind: 'context' },
      spec,
      renderTree: tree,
      stateSnapshot: { layout: { title: 'Hello' }, auth: { token: 'secret' } },
      includeStatePaths: ['/layout/title', '/auth/token'],
      runtime: { renderer: 'react', appName: 'demo', dev: true },
      environment: { id: 'dev', source: 'host', storeKind: 'sqlite', pointerVersion: 12 },
      events: [{ id: 'e1', at: '2026-05-20T00:00:00.000Z', kind: 'action', label: 'setState' }],
      generatedAt: '2026-05-20T00:00:00.000Z',
    });

    expect(context.kind).toBe('mythik.reveal.context');
    expect(context.environment).toMatchObject({ id: 'dev', storeKind: 'sqlite', pointerVersion: 12 });
    expect(context.patchTarget).toMatchObject({ canPatch: true, environmentId: 'dev', baseVersion: 12 });
    expect(context.state.included['/layout/title']).toBe('Hello');
    expect(context.state.included['/auth/token']).toBe('[REDACTED]');
  });

  it('builds element context with dependencies and resolved props', () => {
    const context = buildRevealContext({
      request: { kind: 'element', elementId: 'title' },
      spec,
      renderTree: tree,
      stateSnapshot: { layout: { title: 'Hello' } },
      includeStatePaths: [],
      runtime: { renderer: 'react', appName: 'demo', dev: true },
      environment: { id: 'default', source: 'implicit' },
      events: [],
      generatedAt: '2026-05-20T00:00:00.000Z',
    });

    expect(context.element).toMatchObject({
      id: 'title',
      type: 'text',
      dependencies: ['/layout/title'],
      resolvedProps: { content: 'Hello' },
    });
    expect(context.state.included['/layout/title']).toBe('Hello');
  });

  it('does not expose event handlers as resolved props', () => {
    const withAction: Spec = {
      root: 'button',
      elements: {
        button: {
          type: 'button',
          props: { label: 'Save' },
          on: { press: { action: 'setState', params: { statePath: '/x', value: 1 } } },
        },
      },
    };
    const rendered: RenderNode = {
      type: 'button',
      props: { _elementId: 'button', label: 'Save', _eventBindings: { press: { action: 'setState' } } },
      children: [],
    };

    const context = buildRevealContext({
      request: { kind: 'element', elementId: 'button' },
      spec: withAction,
      renderTree: rendered,
      stateSnapshot: {},
      includeStatePaths: [],
      runtime: { renderer: 'react', appName: 'demo', dev: true },
      environment: { id: 'default', source: 'implicit' },
      events: [],
      generatedAt: '2026-05-20T00:00:00.000Z',
    });

    expect(context.element?.resolvedProps).toEqual({ label: 'Save' });
  });
});
