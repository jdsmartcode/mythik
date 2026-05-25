import { describe, expect, it } from 'vitest';
import { withSentinelWarnings } from '../../src/commands/sentinel-output.js';

describe('sentinel output merge', () => {
  it('prepends human warnings without changing exit code', () => {
    const result = withSentinelWarnings(
      { output: 'Saved "login"', exitCode: 0 },
      [{ code: 'MYTHIK_SENTINEL_FIRST_USE', message: 'Initialize agent instructions.' }],
      { machineReadable: false, allowProtocolInjection: false },
    );

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain('Mythik Sentinel');
    expect(result.output).toContain('Initialize agent instructions.');
    expect(result.output).toContain('Saved "login"');
  });

  it('injects warnings into JSON protocol metadata without raw text', () => {
    const result = withSentinelWarnings(
      { output: JSON.stringify({ success: true, protocol: { mode: 'strict' } }), exitCode: 0 },
      [{ code: 'MYTHIK_SENTINEL_FIRST_USE', message: 'Initialize agent instructions.' }],
      { machineReadable: true, allowProtocolInjection: true },
    );

    const parsed = JSON.parse(result.output);
    expect(parsed.protocol.warnings[0].code).toBe('MYTHIK_SENTINEL_FIRST_USE');
    expect(result.output.startsWith('{')).toBe(true);
  });

  it('creates protocol metadata for JSON object outputs when injection is allowed', () => {
    const result = withSentinelWarnings(
      { output: JSON.stringify({ screenId: 'login', elementCount: 2 }), exitCode: 0 },
      [{ code: 'MYTHIK_SENTINEL_FIRST_USE', message: 'Initialize agent instructions.' }],
      { machineReadable: true, allowProtocolInjection: true },
    );

    const parsed = JSON.parse(result.output);
    expect(parsed.screenId).toBe('login');
    expect(parsed.protocol.warnings[0].code).toBe('MYTHIK_SENTINEL_FIRST_USE');
  });

  it('leaves --toon style machine-readable outputs unchanged', () => {
    const output = 'root: page\nelements:\n  page:\n    type: box\n';
    const result = withSentinelWarnings(
      { output, exitCode: 0 },
      [{ code: 'MYTHIK_SENTINEL_FIRST_USE', message: 'Initialize agent instructions.' }],
      { machineReadable: true, allowProtocolInjection: false },
    );

    expect(result.output).toBe(output);
  });

  it('does not create protocol metadata for agent context JSON', () => {
    const output = JSON.stringify({ appId: 'demo', screens: [] });
    const result = withSentinelWarnings(
      { output, exitCode: 0 },
      [{ code: 'MYTHIK_SENTINEL_FIRST_USE', message: 'Initialize agent instructions.' }],
      { machineReadable: true, allowProtocolInjection: false },
    );

    expect(JSON.parse(result.output)).toEqual({ appId: 'demo', screens: [] });
  });
});
