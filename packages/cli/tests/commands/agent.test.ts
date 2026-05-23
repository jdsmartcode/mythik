import { MemorySpecStore } from 'mythik';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runAgentContextCommand, runAgentInitCommand } from '../../src/commands/agent.js';

const screen = {
  root: 'page',
  elements: {
    page: { type: 'box', children: ['title'] },
    title: { type: 'text', props: { content: { $state: '/layout/title' } } },
  },
};

const app = {
  type: 'app',
  name: 'Demo',
  screens: {
    home: { label: 'Home' },
  },
  layout: {
    root: 'shell',
    elements: { shell: { type: 'box' } },
  },
};

describe('runAgentContextCommand', () => {
  it('generates markdown for a stored screen', async () => {
    const store = new MemorySpecStore({ dashboard: screen as never });
    const result = await runAgentContextCommand({
      store,
      spec: 'dashboard',
      target: 'codex',
      format: 'markdown',
    });

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('# Mythik Agent Context');
    expect(result.output).toContain('dashboard (screen)');
    expect(result.output).toContain('Reader paths');
    expect(result.output).toContain('/layout/title');
    expect(result.output).toContain('Mandatory Mythik Agent Protocol');
  });

  it('includes app screens by real AppSpec key when requested', async () => {
    const store = new MemorySpecStore({
      app: app as never,
      home: screen as never,
    });

    const result = await runAgentContextCommand({
      store,
      app: 'app',
      includeScreens: true,
      target: 'generic',
      format: 'json',
    });

    const parsed = JSON.parse(result.output);
    expect(parsed.documents.map((d: { inspection: { summary: { id: string } } }) => d.inspection.summary.id)).toEqual(['app', 'home']);
  });

  it('notes screen ids when app context is generated without includeScreens', async () => {
    const store = new MemorySpecStore({ app: app as never, home: screen as never });

    const result = await runAgentContextCommand({
      store,
      app: 'app',
      includeScreens: false,
      target: 'generic',
      format: 'markdown',
    });

    expect(result.output).toContain('Re-run with --include-screens to load: home');
  });

  it('creates parent directories for nested context output files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-context-out-'));
    try {
      const store = new MemorySpecStore({ dashboard: screen as never });
      const out = join(dir, '.mythik', 'agent', 'nested', 'context.md');
      const result = await runAgentContextCommand({
        store,
        spec: 'dashboard',
        target: 'generic',
        format: 'markdown',
        out,
      });

      expect(result.exitCode).toBe(0);
      expect(await readFile(out, 'utf-8')).toContain('Mandatory Mythik Agent Protocol');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports dry-run agent init output', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-command-'));
    try {
      const result = await runAgentInitCommand({ cwd: dir, target: 'all', dryRun: true, json: true });
      const parsed = JSON.parse(result.output);

      expect(result.exitCode).toBe(0);
      expect(parsed.planned).toContain(join(dir, 'AGENTS.md'));
      expect(parsed.planned).toContain(join(dir, 'CLAUDE.md'));
      expect(parsed.written).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('agent context docs text includes store-first, toon, lint, and reveal guidance', async () => {
    const store = new MemorySpecStore({ dashboard: screen as never });
    const result = await runAgentContextCommand({
      store,
      spec: 'dashboard',
      target: 'generic',
      format: 'markdown',
    });

    expect(result.output).toContain('active Mythik store is the source of truth');
    expect(result.output).toContain('--toon');
    expect(result.output).toContain('mythik lint --from-file <new-spec-draft>.json');
    expect(result.output).toContain('mythik reveal apps');
  });
});
