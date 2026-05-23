import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeAgentAdapterFiles } from '../../src/agent/adapter-writer.js';

describe('writeAgentAdapterFiles', () => {
  it('creates shared files and codex adapter', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-init-'));
    try {
      const result = await writeAgentAdapterFiles({ cwd: dir, target: 'codex', dryRun: false });

      expect(result.written).toContain(join(dir, '.mythik', 'agent', 'context.md'));
      expect(result.written).toContain(join(dir, 'AGENTS.md'));
      const agents = await readFile(join(dir, 'AGENTS.md'), 'utf-8');
      expect(agents).toContain('<!-- mythik-agent-protocol:start -->');
      expect(agents).toContain('.mythik/agent/context.md');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('preserves user content when updating managed block', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-agent-init-'));
    try {
      await writeFile(join(dir, 'CLAUDE.md'), [
        '# Existing',
        '',
        'Human instructions stay.',
        '',
        '<!-- mythik-agent-protocol:start -->',
        'old block',
        '<!-- mythik-agent-protocol:end -->',
      ].join('\n'));

      await writeAgentAdapterFiles({ cwd: dir, target: 'claude', dryRun: false });
      const claude = await readFile(join(dir, 'CLAUDE.md'), 'utf-8');
      expect(claude).toContain('Human instructions stay.');
      expect(claude).not.toContain('old block');
      expect(claude).toContain('manifest -> elements -> patch');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
