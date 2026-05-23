import { describe, expect, it } from 'vitest';
import { summarizeDocument } from '../../src/agent/document-summary.js';

describe('summarizeDocument', () => {
  it('delegates to core inspection and preserves real AppSpec screen ids', () => {
    const inspected = summarizeDocument('app', {
      type: 'app',
      name: 'Demo',
      screens: { home: { label: 'Home' } },
      layout: { root: 'shell', elements: { shell: { type: 'box' } } },
    });

    expect(inspected.summary.screens).toEqual([{ id: 'home', label: 'Home' }]);
    expect(inspected.screenIds).toEqual(['home']);
  });
});
