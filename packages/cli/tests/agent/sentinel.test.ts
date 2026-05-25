import { describe, expect, it } from 'vitest';
import { createInitialSentinelState, evaluateSentinelEvent, runSentinel } from '../../src/agent/sentinel.js';

describe('Mythik Sentinel state engine', () => {
  it('emits first-use guidance for the first non-init command', () => {
    const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    const result = evaluateSentinelEvent(state, {
      command: 'push',
      now: new Date('2026-05-23T00:00:01.000Z'),
      json: false,
      replace: false,
      firstInvocation: true,
    });

    expect(result.warnings.map((warning) => warning.code)).toContain('MYTHIK_SENTINEL_FIRST_USE');
    expect(result.next.commands.push).toBe(1);
  });

  it('does not repeat first-use guidance after the project has sentinel state', () => {
    const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    const result = evaluateSentinelEvent(state, {
      command: 'validate',
      now: new Date('2026-05-23T00:00:01.000Z'),
      json: false,
      firstInvocation: false,
    });

    expect(result.warnings.map((warning) => warning.code)).not.toContain('MYTHIK_SENTINEL_FIRST_USE');
  });

  it('does not count one bulk replace as multiple file replacements', () => {
    let state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    state = evaluateSentinelEvent(state, {
      command: 'push-bulk',
      now: new Date('2026-05-23T00:00:01.000Z'),
      json: false,
      replace: true,
    }).next;

    expect(state.commands.pushBulkReplaceIntent).toBe(1);
    expect(state.commands.pushReplaceIntent).toBe(0);
  });

  it('warns on repeated full replacement with no patch usage', () => {
    const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    state.commands.pushReplaceIntent = 1;

    const result = evaluateSentinelEvent(state, {
      command: 'push',
      now: new Date('2026-05-23T00:01:00.000Z'),
      json: false,
      replace: true,
    });

    expect(result.warnings.map((warning) => warning.code)).toContain('MYTHIK_SENTINEL_REPEATED_REPLACEMENT');
  });

  it('uses cooldown for bulk replacement warnings', () => {
    const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    state.commands.pushBulkReplaceIntent = 1;
    state.commands.patch = 3;

    const first = evaluateSentinelEvent(state, {
      command: 'push-bulk',
      now: new Date('2026-05-23T00:01:00.000Z'),
      json: false,
      replace: true,
    });

    expect(first.warnings.map((warning) => warning.code)).toContain('MYTHIK_SENTINEL_BULK_REPLACEMENT');

    const second = evaluateSentinelEvent(first.next, {
      command: 'push-bulk',
      now: new Date('2026-05-23T00:02:00.000Z'),
      json: false,
      replace: true,
    });

    expect(second.warnings.map((warning) => warning.code)).not.toContain('MYTHIK_SENTINEL_BULK_REPLACEMENT');
  });

  it('does not emit bulk replacement and repeated replacement guidance for the same event', () => {
    const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    state.commands.pushReplaceIntent = 1;

    const result = evaluateSentinelEvent(state, {
      command: 'push-bulk',
      now: new Date('2026-05-23T00:01:00.000Z'),
      json: false,
      replace: true,
    });

    const codes = result.warnings.map((warning) => warning.code);
    expect(codes).toContain('MYTHIK_SENTINEL_REPEATED_REPLACEMENT');
    expect(codes).not.toContain('MYTHIK_SENTINEL_BULK_REPLACEMENT');
  });

  it('does not emit human warnings when disabled', () => {
    const state = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    const result = evaluateSentinelEvent(state, {
      command: 'push',
      now: new Date('2026-05-23T00:00:01.000Z'),
      json: false,
      replace: false,
      disabled: true,
    });

    expect(result.warnings).toEqual([]);
  });

  it('runSentinel respects MYTHIK_SENTINEL=off', async () => {
    let saved = createInitialSentinelState('D:/demo', new Date('2026-05-23T00:00:00.000Z'));
    const store = {
      read: async () => saved,
      write: async (next: typeof saved) => { saved = next; },
    };

    const result = await runSentinel({
      store,
      projectRoot: 'D:/demo',
      event: { command: 'push', json: false, replace: false },
      now: new Date('2026-05-23T00:00:01.000Z'),
      env: { MYTHIK_SENTINEL: 'off' },
    });

    expect(result.warnings).toEqual([]);
    expect(saved.commands.push).toBe(1);
  });

  it('runSentinel treats cache read/write failures as best-effort', async () => {
    const result = await runSentinel({
      store: {
        read: async () => { throw new Error('cache unavailable'); },
        write: async () => { throw new Error('cache unavailable'); },
      },
      projectRoot: 'D:/demo',
      event: { command: 'push', json: false, replace: false },
      now: new Date('2026-05-23T00:00:01.000Z'),
      env: {},
    });

    expect(result.next.commands.push).toBe(1);
  });
});
