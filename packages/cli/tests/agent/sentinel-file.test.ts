import { describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemorySpecStore } from 'mythik';
import { createFilesystemSentinelStore, resolveSentinelProjectRoot } from '../../src/agent/sentinel-file.js';
import { createInitialSentinelState, runSentinel } from '../../src/agent/sentinel.js';
import { runPush } from '../../src/commands/push.js';

describe('filesystem sentinel state', () => {
  it('resolves project root through .mythikrc before package.json and .git', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mythik-sentinel-root-'));
    try {
      await writeFile(join(dir, 'package.json'), '{}');
      await mkdir(join(dir, 'nested'), { recursive: true });
      await writeFile(join(dir, 'nested', '.mythikrc'), '{}');
      await mkdir(join(dir, 'nested', 'child'), { recursive: true });

      const root = await resolveSentinelProjectRoot(join(dir, 'nested', 'child'));
      expect(root).toBe(join(dir, 'nested'));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('persists only sentinel state shape', async () => {
    const cacheRoot = await mkdtemp(join(tmpdir(), 'mythik-sentinel-cache-'));
    try {
      const store = createFilesystemSentinelStore({ cacheRoot });
      const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
      await store.write(state);

      const file = await store.pathForProject('D:/demo');
      const raw = await readFile(file, 'utf-8');
      const parsed = JSON.parse(raw);
      expect(raw).toContain('"projectRoot"');
      expect(raw).not.toContain('"props"');
      expect(raw).not.toContain('"children"');
      expect(parsed.commands.elements).toBe(0);
    } finally {
      await rm(cacheRoot, { recursive: true, force: true });
    }
  });

  it('does not persist spec contents after a secret-bearing push flow', async () => {
    const cacheRoot = await mkdtemp(join(tmpdir(), 'mythik-sentinel-cache-'));
    try {
      const store = new MemorySpecStore();
      const sentinelStore = createFilesystemSentinelStore({ cacheRoot });
      const projectRoot = join(cacheRoot, 'project');
      const secretSpec = {
        root: 'page',
        elements: {
          page: {
            type: 'text',
            props: {
              content: 'secret-token',
              apiKey: 'postgres://user:pass@localhost/db',
            },
          },
        },
      };

      await runPush('secret-screen', JSON.stringify(secretSpec), {
        store,
        allowUnversioned: true,
        json: false,
        force: false,
      });

      await runSentinel({
        store: sentinelStore,
        projectRoot,
        event: { command: 'push', json: false, replace: false },
        now: new Date('2026-05-23T00:00:01.000Z'),
        env: {},
      });

      const raw = await readFile(await sentinelStore.pathForProject(projectRoot), 'utf-8');
      expect(raw).not.toContain('secret-token');
      expect(raw).not.toContain('postgres://user:pass@localhost/db');
      expect(raw).not.toContain('secret-screen');
      expect(raw).not.toContain('"props"');
    } finally {
      await rm(cacheRoot, { recursive: true, force: true });
    }
  });
});
