import { describe, expect, it } from 'vitest';
import { applySentinel } from '../../src/commands/apply-sentinel.js';
import type { SentinelStore } from '../../src/agent/sentinel.js';

function memorySentinelStore(): SentinelStore {
  let state: Awaited<ReturnType<SentinelStore['read']>> = null;
  return {
    async read() {
      return state;
    },
    async write(next) {
      state = next;
    },
  };
}

describe('applySentinel', () => {
  it('surfaces first-use guidance in JSON object outputs when protocol injection is allowed', async () => {
    const result = await applySentinel(
      { output: JSON.stringify({ screenId: 'login', elementCount: 2 }), exitCode: 0 },
      {
        command: 'manifest',
        json: true,
        machineReadable: true,
        allowProtocolInjection: true,
      },
      {
        cwd: () => 'D:\\project',
        resolveProjectRoot: async () => 'D:\\project',
        createStore: memorySentinelStore,
        env: {},
      },
    );

    const parsed = JSON.parse(result.output);
    expect(parsed.screenId).toBe('login');
    expect(parsed.protocol.warnings[0].code).toBe('MYTHIK_SENTINEL_FIRST_USE');
  });

  it('returns the original command result if Sentinel orchestration fails', async () => {
    const original = { output: JSON.stringify({ screenId: 'login' }), exitCode: 0 };

    const result = await applySentinel(
      original,
      {
        command: 'manifest',
        json: true,
        machineReadable: true,
        allowProtocolInjection: true,
      },
      {
        cwd: () => 'D:\\deleted',
        resolveProjectRoot: async () => {
          throw new Error('cwd no longer exists');
        },
        createStore: memorySentinelStore,
        env: {},
      },
    );

    expect(result).toBe(original);
  });
});
