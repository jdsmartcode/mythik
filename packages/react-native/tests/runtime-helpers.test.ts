import { describe, expect, it } from 'vitest';
import {
  filterAnimatableStyle,
  isDevelopmentRuntime,
  toFontWeight,
  toPercentageDimension,
} from '../src/runtime-helpers.js';

describe('runtime helpers', () => {
  it('detects development runtime from an explicit dev flag', () => {
    expect(isDevelopmentRuntime(true)).toBe(true);
    expect(isDevelopmentRuntime(false)).toBe(false);
    expect(isDevelopmentRuntime(undefined, 'development')).toBe(true);
    expect(isDevelopmentRuntime(undefined, 'production')).toBe(false);
  });

  it('normalizes font weights to React Native-compatible values', () => {
    expect(toFontWeight(700)).toBe('700');
    expect(toFontWeight('600')).toBe('600');
    expect(toFontWeight('semibold')).toBe('600');
    expect(toFontWeight('medium')).toBe('500');
    expect(toFontWeight('unknown')).toBeUndefined();
  });

  it('normalizes numeric, px, and percentage dimensions', () => {
    expect(toPercentageDimension(24)).toBe(24);
    expect(toPercentageDimension('32px')).toBe(32);
    expect(toPercentageDimension('25%')).toBe('25%');
    expect(toPercentageDimension('auto')).toBeUndefined();
  });

  it('filters animatable styles without dropping valid nested RN animation values', () => {
    expect(filterAnimatableStyle({
      opacity: 0.7,
      color: '#fff',
      transform: [{ translateY: 12 }],
      shadowOffset: { width: 0, height: 4 },
      nested: { nope: true },
      enabled: true,
      onPress: () => undefined,
      empty: null,
    })).toEqual({
      opacity: 0.7,
      color: '#fff',
      transform: [{ translateY: 12 }],
      shadowOffset: { width: 0, height: 4 },
    });
  });
});
