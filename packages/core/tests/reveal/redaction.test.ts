import { describe, expect, it } from 'vitest';
import { DEFAULT_REVEAL_REDACTION, pickRevealStatePaths, redactRevealValue } from '../../src/reveal/redaction.js';

describe('Reveal redaction', () => {
  const state = {
    auth: { token: 'secret-token', user: { id: 'u1', email: 'ana@example.com' } },
    layout: { items: [{ id: 'item-1', label: 'Mesa 1' }] },
    ui: { renderErrors: [{ elementId: 'x', message: 'Boom' }] },
    password: 'cleartext',
  };

  it('redacts sensitive keys by default', () => {
    const redacted = redactRevealValue(state, DEFAULT_REVEAL_REDACTION) as Record<string, unknown>;
    expect((redacted.auth as Record<string, unknown>).token).toBe('[REDACTED]');
    expect(redacted.password).toBe('[REDACTED]');
  });

  it('keeps non-sensitive structure readable', () => {
    const redacted = redactRevealValue(state, DEFAULT_REVEAL_REDACTION) as typeof state;
    expect(redacted.layout.items[0].label).toBe('Mesa 1');
    expect(redacted.ui.renderErrors[0].message).toBe('Boom');
  });

  it('does not redact words that merely contain a sensitive substring', () => {
    const redacted = redactRevealValue({
      monkey: 'banana',
      ankle: 'left',
      apiKey: 'secret',
      refresh_token: 'refresh-secret',
      passwordHash: 'hash-secret',
    }, DEFAULT_REVEAL_REDACTION) as Record<string, unknown>;

    expect(redacted.monkey).toBe('banana');
    expect(redacted.ankle).toBe('left');
    expect(redacted.apiKey).toBe('[REDACTED]');
    expect(redacted.refresh_token).toBe('[REDACTED]');
    expect(redacted.passwordHash).toBe('[REDACTED]');
  });

  it('allows state only through explicit include paths', () => {
    const picked = pickRevealStatePaths(state, {
      includePaths: ['/layout/items', '/ui/renderErrors'],
      redactPaths: [],
      redaction: DEFAULT_REVEAL_REDACTION,
    });
    expect(picked).toEqual({
      '/layout/items': [{ id: 'item-1', label: 'Mesa 1' }],
      '/ui/renderErrors': [{ elementId: 'x', message: 'Boom' }],
    });
  });

  it('redacts an explicitly included sensitive path', () => {
    const picked = pickRevealStatePaths(state, {
      includePaths: ['/auth/token'],
      redactPaths: [],
      redaction: DEFAULT_REVEAL_REDACTION,
    });
    expect(picked['/auth/token']).toBe('[REDACTED]');
  });
});
