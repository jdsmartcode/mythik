import { describe, expect, it } from 'vitest';
import { createRevealRecorder } from '../../src/reveal/recorder.js';

describe('Reveal recorder', () => {
  it('records sanitized events in insertion order', () => {
    const recorder = createRevealRecorder({ maxEvents: 3 });
    recorder.record({ kind: 'action', label: 'setState', status: 'success', details: { statePath: '/layout/items' } });
    recorder.record({ kind: 'renderError', label: 'bad element', status: 'error', details: { message: 'Boom' } });

    const events = recorder.snapshot();
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ kind: 'action', label: 'setState', status: 'success' });
    expect(events[1]).toMatchObject({ kind: 'renderError', status: 'error' });
  });

  it('keeps only the newest maxEvents events', () => {
    const recorder = createRevealRecorder({ maxEvents: 2 });
    recorder.record({ kind: 'action', label: 'a' });
    recorder.record({ kind: 'action', label: 'b' });
    recorder.record({ kind: 'action', label: 'c' });
    expect(recorder.snapshot().map((event) => event.label)).toEqual(['b', 'c']);
  });

  it('redacts sensitive event details', () => {
    const recorder = createRevealRecorder({ maxEvents: 5 });
    recorder.record({
      kind: 'action',
      label: 'login',
      details: { token: 'secret', body: { password: '12345', email: 'a@b.test' } },
    });

    expect(recorder.snapshot()[0].details).toEqual({
      token: '[REDACTED]',
      body: { password: '[REDACTED]', email: 'a@b.test' },
    });
  });

  it('clears events on request', () => {
    const recorder = createRevealRecorder({ maxEvents: 5 });
    recorder.record({ kind: 'action', label: 'x' });
    recorder.clear();
    expect(recorder.snapshot()).toEqual([]);
  });
});
