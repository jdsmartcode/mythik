import { describe, expect, it } from 'vitest';
import { applyRevealLimits } from '../../src/reveal/truncation.js';
import type { RevealContext } from '../../src/reveal/types.js';

function baseContext(events: unknown[]): RevealContext {
  return {
    kind: 'mythik.reveal.context',
    schemaVersion: 1,
    generatedAt: '2026-05-20T00:00:00.000Z',
    request: { kind: 'context' },
    runtime: { renderer: 'react', appName: 'demo', dev: true },
    environment: { id: 'dev', source: 'host' },
    spec: { root: 'main', elementCount: 1 },
    state: { included: {}, omitted: [] },
    diagnostics: { renderErrors: [], warnings: [] },
    events,
    patchTarget: { canPatch: false, reason: 'no store metadata' },
    redaction: { redactedPaths: [], redactedKeys: [] },
    limits: { maxBytes: 1000, maxEvents: 2, truncated: false },
  };
}

describe('Reveal truncation', () => {
  it('keeps newest events within maxEvents', () => {
    const context = applyRevealLimits(baseContext([
      { id: '1', kind: 'action' },
      { id: '2', kind: 'action' },
      { id: '3', kind: 'action' },
    ]), { maxBytes: 10_000, maxEvents: 2 });

    expect(context.events.map((event) => (event as { id: string }).id)).toEqual(['2', '3']);
    expect(context.limits.truncated).toBe(true);
  });

  it('marks byte truncation without throwing', () => {
    const context = applyRevealLimits(baseContext([{ kind: 'large', text: 'x'.repeat(5000) }]), {
      maxBytes: 400,
      maxEvents: 10,
    });

    expect(context.limits.truncated).toBe(true);
    expect(JSON.stringify(context).length).toBeLessThanOrEqual(900);
  });

  it('uses UTF-8 byte length instead of UTF-16 character count', () => {
    const context = baseContext([]);
    context.state.included['/emoji'] = '😀'.repeat(80);
    const json = JSON.stringify(context);
    const charLength = json.length;
    const byteLength = new TextEncoder().encode(json).length;
    expect(byteLength).toBeGreaterThan(charLength);

    const limited = applyRevealLimits(context, {
      maxBytes: charLength + 1,
      maxEvents: 10,
      maxStateValueBytes: 10_000,
    });

    expect(limited.limits.truncated).toBe(true);
    expect(limited.state.included).toEqual({});
  });

  it('truncates individual state values before dropping the whole state block', () => {
    const context = baseContext([]);
    context.state.included['/large'] = { text: 'x'.repeat(200) };
    context.state.included['/small'] = 'ok';

    const limited = applyRevealLimits(context, {
      maxBytes: 10_000,
      maxEvents: 10,
      maxStateValueBytes: 40,
    });

    expect(limited.state.included['/large']).toBe('[TRUNCATED]');
    expect(limited.state.included['/small']).toBe('ok');
    expect(limited.state.omitted).toContain('/large omitted after state value byte limit');
    expect(limited.limits.truncated).toBe(true);
  });
});
