import { MemorySpecStore } from 'mythik';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

  it('reads from-file documents that include a UTF-8 BOM', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-context-bom-'));
    try {
      const file = join(dir, 'screen.json');
      await writeFile(file, `\uFEFF${JSON.stringify(screen)}`, 'utf-8');

      const result = await runAgentContextCommand({
        fromFile: file,
        target: 'generic',
        format: 'markdown',
      });

      expect(result.exitCode).toBe(0);
      expect(result.output).toContain('screen.json (screen)');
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

  it('agent init prints mandatory protocol for claude', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-init-output-'));
    try {
      const result = await runAgentInitCommand({ cwd: dir, target: 'claude' });

      expect(result.exitCode).toBe(0);
      expect(result.output).toContain('Mandatory Mythik Agent Protocol');
      expect(result.output).toContain('mythik patch <spec-id> --from-file patch.json --author claude');
      expect(result.output).toContain('Read now:');
      expect(result.output).toContain('CLAUDE.md');
      expect(result.output).toContain('.mythik/agent/protocol.md');
      expect(result.output).toContain('Generate current project context when the store is configured');
      expect(result.output).toContain('mythik agent context --app <app-id> --include-screens --out .mythik/agent/context.md');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('agent init uses codex as the author example for codex target', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-init-codex-output-'));
    try {
      const result = await runAgentInitCommand({ cwd: dir, target: 'codex' });
      expect(result.output).toContain('--author codex');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('agent init all lists both adapter instruction files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-init-all-output-'));
    try {
      const result = await runAgentInitCommand({ cwd: dir, target: 'all' });
      expect(result.output).toContain('--author <agent-name>');
      expect(result.output).toContain('AGENTS.md');
      expect(result.output).toContain('CLAUDE.md');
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
