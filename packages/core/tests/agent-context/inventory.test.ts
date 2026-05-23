import { describe, expect, it } from 'vitest';
import { inspectAgentDocument } from '../../src/agent-context/inventory.js';

const screen = {
  root: 'page',
  dataSources: {
    orders: { url: '/api/orders?status=${/filters/status}', method: 'GET' },
    secretFeed: { url: 'postgres://user:pass@localhost/db', method: 'GET' },
  },
  editorSessions: {
    layout: { paths: ['/layout'] },
  },
  elements: {
    page: { type: 'box', children: ['title', 'button'] },
    title: { type: 'text', props: { content: { $state: '/layout/title' } } },
    button: {
      type: 'button',
      props: { label: 'Save' },
      on: {
        press: { action: 'setState', params: { statePath: '/layout/title', value: 'Saved' } },
      },
    },
  },
};

const app = {
  type: 'app',
  name: 'Demo',
  screens: {
    home: { label: 'Home', icon: 'house', description: 'Main screen' },
  },
  layout: {
    root: 'shell',
    elements: { shell: { type: 'box' } },
  },
};

const api = {
  type: 'api',
  name: 'Records',
  endpoints: {
    list: { method: 'GET', path: '/records', query: 'select * from records' },
    create: { method: 'POST', path: '/records', crud: { table: 'records' } },
    custom: { method: 'POST', path: '/records/custom', handler: 'customHandler' },
  },
  catalogs: {
    statuses: { static: [{ value: 'open', label: 'Open' }] },
    makes: { distinct: { table: 'vehicles', column: 'make' } },
    vehicles: { value: 'id', label: 'plate' },
  },
};

describe('inspectAgentDocument', () => {
  it('summarizes a screen and exposes reader/writer/action inventory', () => {
    const inspected = inspectAgentDocument('dashboard', screen);

    expect(inspected.summary).toMatchObject({
      id: 'dashboard',
      type: 'screen',
      root: 'page',
      elementCount: 3,
    });
    expect(inspected.inventory.readerPaths).toContain('/layout/title');
    expect(inspected.inventory.readerPaths).toContain('/filters/status');
    expect(inspected.inventory.writerPaths).toContain('/layout/title');
    expect(inspected.inventory.actions).toContain('setState');
    expect(inspected.inventory.dataSources).toEqual([
      { id: 'orders', method: 'GET', url: '/api/orders?status=${/filters/status}' },
      { id: 'secretFeed', method: 'GET', url: 'postgres://[REDACTED]@localhost/db' },
    ]);
    expect(inspected.inventory.editorSessions).toEqual([{ id: 'layout', paths: ['/layout'] }]);
    expect(JSON.stringify(inspected)).not.toContain('user:pass');
  });

  it('uses real AppSpec screen keys instead of a fictional specId property', () => {
    const inspected = inspectAgentDocument('app', app);

    expect(inspected.summary.type).toBe('app');
    expect(inspected.summary.screens).toEqual([
      { id: 'home', label: 'Home', icon: 'house', description: 'Main screen' },
    ]);
    expect(inspected.screenIds).toEqual(['home']);
  });

  it('summarizes api endpoints and supported catalog kinds', () => {
    const inspected = inspectAgentDocument('api', api);

    expect(inspected.summary.endpoints).toEqual([
      { id: 'list', method: 'GET', path: '/records', kind: 'query' },
      { id: 'create', method: 'POST', path: '/records', kind: 'crud' },
      { id: 'custom', method: 'POST', path: '/records/custom', kind: 'handler' },
    ]);
    expect(inspected.summary.catalogs).toEqual([
      { id: 'statuses', kind: 'static' },
      { id: 'makes', kind: 'distinct' },
      { id: 'vehicles', kind: 'valueLabel' },
    ]);
  });

  it('redacts sensitive values through Reveal redaction policy', () => {
    const inspected = inspectAgentDocument('redacted-screen', {
      root: 'page',
      elements: {
        page: { type: 'text', props: { content: 'hello', apiKey: 'abc123', nested: { password: 's3cr3t-value' } } },
      },
    });

    const serialized = JSON.stringify(inspected);
    expect(serialized).not.toContain('abc123');
    expect(serialized).not.toContain('s3cr3t-value');
    expect(serialized).toContain('[REDACTED]');
  });

  it('flags writes to framework-reserved paths', () => {
    const inspected = inspectAgentDocument('reserved-write', {
      root: 'page',
      elements: {
        page: {
          type: 'button',
          on: {
            press: { action: 'setState', params: { statePath: '/ui/editorSessions/editor/dirty', value: false } },
          },
        },
      },
    });

    expect(inspected.inventory.reservedWrites).toEqual(['/ui/editorSessions/editor/dirty']);
  });

  it('uses unknown for elements without a declared type', () => {
    const inspected = inspectAgentDocument('missing-type', {
      root: 'page',
      elements: {
        page: { props: { content: 'Untyped' } },
      },
    });

    expect(inspected.summary.elements).toEqual([
      { id: 'page', type: 'unknown', props: { content: 'Untyped' } },
    ]);
  });
});
