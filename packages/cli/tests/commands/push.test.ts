import { describe, it, expect } from 'vitest';
import { runPush } from '../../src/commands/push.js';
import { MemorySpecStore, MemoryVersionedSpecStore } from 'mythik';
import type { Spec } from 'mythik';

const validSpec: Spec = {
  root: 'page',
  elements: {
    page: { type: 'box', props: {}, children: ['title'] },
    title: { type: 'text', props: { content: 'Hello' } },
  },
};

const invalidSpec: Spec = {
  root: 'page',
  elements: {
    page: { type: 'box', props: {}, children: ['ghost'] },
  },
};

describe('runPush — new screen', () => {
  it('saves valid spec and returns manifest', async () => {
    const store = new MemorySpecStore();
    const result = await runPush('login', JSON.stringify(validSpec), { store, json: false, force: false, allowUnversioned: true });
    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('login');
    expect(result.output).toContain('new');
    const loaded = await store.load('login');
    expect(loaded.root).toBe('page');
  });

  it('saves invalid spec with errors + suggested fixes', async () => {
    const store = new MemorySpecStore();
    const result = await runPush('login', JSON.stringify(invalidSpec), { store, json: false, force: false, allowUnversioned: true });
    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('error');
    expect(result.output).toContain('ghost');
    expect(result.output).toContain('Fix');
    const loaded = await store.load('login');
    expect(loaded.root).toBe('page');
  });
});

describe('runPush — existing screen', () => {
  it('rejects existing spec without --replace', async () => {
    const store = new MemorySpecStore({ 'login': invalidSpec });
    const result = await runPush('login', JSON.stringify(validSpec), { store, json: true, force: false, allowUnversioned: true });

    expect(result.exitCode).toBe(1);
    const parsed = JSON.parse(result.output);
    expect(parsed.error.code).toBe('MYTHIK_AGENT_PUSH_REPLACE_REQUIRED');
    const loaded = await store.load('login');
    expect(loaded.elements.title).toBeUndefined();
  });

  it('replaces existing spec when --replace is explicit', async () => {
    const store = new MemorySpecStore({ 'login': invalidSpec });
    const result = await runPush('login', JSON.stringify(validSpec), {
      store,
      json: false,
      force: false,
      replace: true,
      allowUnversioned: true,
    });

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('overwritten');
    const loaded = await store.load('login');
    expect(loaded.elements.title).toBeDefined();
  });

  it('rejects invalid spec without --force', async () => {
    const store = new MemorySpecStore({ 'login': validSpec });
    const result = await runPush('login', JSON.stringify(invalidSpec), {
      store,
      json: false,
      force: false,
      replace: true,
      allowUnversioned: true,
    });
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('Rejected');
    expect(result.output).toContain('--force');
    const loaded = await store.load('login');
    expect(loaded.elements.title).toBeDefined();
  });

  it('does not let --force bypass --replace', async () => {
    const store = new MemorySpecStore({ 'login': validSpec });
    const result = await runPush('login', JSON.stringify(invalidSpec), {
      store,
      json: true,
      force: true,
      allowUnversioned: true,
    });

    expect(result.exitCode).toBe(1);
    const parsed = JSON.parse(result.output);
    expect(parsed.error.code).toBe('MYTHIK_AGENT_PUSH_REPLACE_REQUIRED');
  });

  it('allows explicit replacement and force together for intentional invalid replacements', async () => {
    const store = new MemorySpecStore({ 'login': validSpec });
    const result = await runPush('login', JSON.stringify(invalidSpec), {
      store,
      json: true,
      force: true,
      replace: true,
      allowUnversioned: true,
    });

    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.output);
    expect(parsed.success).toBe(true);
    expect(parsed.errors.length).toBeGreaterThan(0);
    const loaded = await store.load('login');
    expect(loaded).toEqual(invalidSpec);
  });

  it('skips no-diff replacement without creating a new version', async () => {
    const store = new MemoryVersionedSpecStore();
    await store.saveVersion('login', validSpec, { author: 'seed', source: 'push' });

    const result = await runPush('login', JSON.stringify(validSpec), {
      store,
      json: true,
      force: false,
      replace: true,
      author: 'codex',
    });

    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.output);
    expect(parsed).toMatchObject({
      success: true,
      created: false,
      skipped: true,
      skipReason: 'no-diff',
    });
    expect(await store.listVersions('login')).toHaveLength(1);
  });

  it('returns replacement metadata for explicit full replacement', async () => {
    const store = new MemorySpecStore({ 'login': invalidSpec });

    const result = await runPush('login', JSON.stringify(validSpec), {
      store,
      json: true,
      force: false,
      replace: true,
      allowUnversioned: true,
    });

    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.output);
    expect(parsed.skipped).toBe(false);
    expect(parsed.protocol.replacement).toEqual({ kind: 'full', existing: true, bulk: false });
    expect(parsed.protocol.warnings[0].code).toBe('MYTHIK_AGENT_FULL_REPLACEMENT');
  });

  it('does not turn identical invalid existing specs into no-diff success without force', async () => {
    const store = new MemorySpecStore({ 'login': invalidSpec });

    const result = await runPush('login', JSON.stringify(invalidSpec), {
      store,
      json: true,
      force: false,
      replace: true,
      allowUnversioned: true,
    });

    expect(result.exitCode).toBe(1);
    const parsed = JSON.parse(result.output);
    expect(parsed.skipped).toBeUndefined();
    expect(parsed.skipReason).toBeUndefined();
  });
});

describe('runPush — json mode', () => {
  it('returns PushResult structure', async () => {
    const store = new MemorySpecStore();
    const result = await runPush('login', JSON.stringify(validSpec), { store, json: true, force: false, allowUnversioned: true });
    const parsed = JSON.parse(result.output);
    expect(parsed.success).toBe(true);
    expect(parsed.created).toBe(true);
    expect(parsed.elementCount).toBe(2);
    expect(parsed.manifest).toBeDefined();
  });
});
