import { describe, expect, it } from 'vitest';
import { renderAgentContextJson, renderAgentContextMarkdown } from '../../src/agent/context-renderer.js';
import type { AgentContextModel } from '../../src/agent/types.js';

const model: AgentContextModel = {
  generatedAt: '2026-05-21T00:00:00.000Z',
  source: 'store:memory',
  target: 'codex',
  includeScreens: false,
  notes: ['Screen-level context was not loaded.'],
  documents: [
    {
      inspection: {
        summary: {
          id: 'dashboard',
          type: 'screen',
          root: 'page',
          elementCount: 2,
          elements: [
            { id: 'page', type: 'box' },
            { id: 'title', type: 'text' },
          ],
        },
        inventory: {
          readerPaths: ['/layout/title'],
          writerPaths: ['/layout/title'],
          actions: ['setState'],
          dataSources: [{ id: 'orders', method: 'GET', url: '/api/orders' }],
          editorSessions: [{ id: 'layout', paths: ['/layout'] }],
          authGates: ['/auth/isAuthenticated'],
          reservedWrites: [],
          fetchReferences: [],
        },
        screenIds: [],
      },
      manifest: 'screen: dashboard (2 elements)',
    },
  ],
};

describe('Agent Context renderer', () => {
  it('renders mandatory protocol near the top', () => {
    const out = renderAgentContextMarkdown(model);
    const protocolIndex = out.indexOf('## Mandatory Mythik Agent Protocol');
    const inventoryIndex = out.indexOf('## Inventory');

    expect(protocolIndex).toBeGreaterThan(-1);
    expect(inventoryIndex).toBeGreaterThan(protocolIndex);
    expect(out).toContain('manifest -> elements -> patch');
    expect(out).toContain('mythik validate <spec-id>');
  });

  it('renders full document inventory, not just element names', () => {
    const out = renderAgentContextMarkdown(model);

    expect(out).toContain('Reader paths');
    expect(out).toContain('/layout/title');
    expect(out).toContain('Writer paths');
    expect(out).toContain('Actions');
    expect(out).toContain('Data sources');
    expect(out).toContain('Editor sessions');
    expect(out).toContain('Auth gates');
  });

  it('renders store source of truth and lint scope', () => {
    const out = renderAgentContextMarkdown(model);

    expect(out).toContain('The active Mythik store is the source of truth');
    expect(out).toContain('Do not create local snapshots just to lint');
    expect(out).toContain('mythik lint --from-file <new-spec-draft>.json');
  });

  it('renders JSON model unchanged', () => {
    const out = renderAgentContextJson(model);
    const parsed = JSON.parse(out);

    expect(parsed.generatedAt).toBe('2026-05-21T00:00:00.000Z');
    expect(parsed.documents[0].inspection.summary.id).toBe('dashboard');
  });
});
