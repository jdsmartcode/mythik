import { describe, expect, it } from 'vitest';
import { MemorySpecStore } from 'mythik';
import { runPush } from '../../src/commands/push.js';
import { runPatch } from '../../src/commands/patch.js';

const spec = {
  root: 'page',
  elements: {
    page: { type: 'box', props: {}, children: ['title'] },
    title: { type: 'text', props: { content: 'Hello' } },
  },
};

describe('agent protocol guardrails', () => {
  it('requires author or allowUnversioned for new push writes', async () => {
    const store = new MemorySpecStore();

    const result = await runPush('login', JSON.stringify(spec), {
      store,
      json: true,
      force: false,
    });

    expect(result.exitCode).toBe(1);
    const body = JSON.parse(result.output);
    expect(body.error.code).toBe('MYTHIK_AGENT_AUTHOR_REQUIRED');
  });

  it('rejects author and allowUnversioned together', async () => {
    const store = new MemorySpecStore();

    const result = await runPush('login', JSON.stringify(spec), {
      store,
      json: true,
      force: false,
      author: 'codex',
      allowUnversioned: true,
    });

    expect(result.exitCode).toBe(1);
    const body = JSON.parse(result.output);
    expect(body.error.code).toBe('MYTHIK_AGENT_PROTOCOL_FLAG_CONFLICT');
  });

  it('rejects author on a non-versioned store instead of silently writing without history', async () => {
    const store = new MemorySpecStore();

    const result = await runPush('login', JSON.stringify(spec), {
      store,
      json: true,
      force: false,
      author: 'codex',
    });

    expect(result.exitCode).toBe(1);
    const body = JSON.parse(result.output);
    expect(body.error.code).toBe('MYTHIK_AGENT_VERSIONING_REQUIRED');
    await expect(store.load('login')).rejects.toThrow();
  });

  it('requires author or allowUnversioned for patch writes', async () => {
    const store = new MemorySpecStore({ login: spec as any });

    const result = await runPatch('login', [
      { op: 'replace', path: '/elements/title/props/content', value: 'World' },
    ], {
      store,
      json: true,
    });

    expect(result.exitCode).toBe(1);
    const body = JSON.parse(result.output);
    expect(body.error.code).toBe('MYTHIK_AGENT_AUTHOR_REQUIRED');
  });
});
