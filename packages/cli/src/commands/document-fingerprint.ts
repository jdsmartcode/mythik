export function stableDocumentStringify(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export function documentsEqual(left: unknown, right: unknown): boolean {
  return stableDocumentStringify(left) === stableDocumentStringify(right);
}

function canonicalize(value: unknown, stack = new WeakSet<object>()): unknown {
  if (value === null) return ['null'];
  if (value === undefined) return ['undefined'];
  if (typeof value === 'string') return ['string', value];
  if (typeof value === 'number') return ['number', Number.isNaN(value) ? 'NaN' : value];
  if (typeof value === 'boolean') return ['boolean', value];
  if (typeof value === 'bigint') return ['bigint', value.toString()];
  if (typeof value === 'symbol') return ['symbol', String(value)];
  if (typeof value === 'function') return ['function', value.name || ''];

  if (Array.isArray(value)) {
    if (stack.has(value)) throw new Error('Cannot fingerprint circular document');
    stack.add(value);
    const result = ['array', value.map((item) => canonicalize(item, stack))];
    stack.delete(value);
    return result;
  }

  if (value && typeof value === 'object') {
    if (stack.has(value)) throw new Error('Cannot fingerprint circular document');
    stack.add(value);
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => [key, canonicalize((value as Record<string, unknown>)[key], stack)]);
    stack.delete(value);
    return ['object', entries];
  }

  return ['unknown', String(value)];
}
