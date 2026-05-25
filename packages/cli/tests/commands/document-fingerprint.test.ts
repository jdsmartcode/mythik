import { describe, expect, it } from 'vitest';
import { documentsEqual, stableDocumentStringify } from '../../src/commands/document-fingerprint.js';

describe('document fingerprint', () => {
  it('treats object key order as equal', () => {
    const left = { b: 2, a: { y: true, x: 'one' } };
    const right = { a: { x: 'one', y: true }, b: 2 };

    expect(stableDocumentStringify(left)).toBe(stableDocumentStringify(right));
    expect(documentsEqual(left, right)).toBe(true);
  });

  it('distinguishes undefined from missing values', () => {
    expect(documentsEqual({ a: undefined }, {})).toBe(false);
  });

  it('throws on circular objects so no-diff can fall back to writing safely', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    expect(() => stableDocumentStringify(circular)).toThrow('Cannot fingerprint circular document');
  });
});
