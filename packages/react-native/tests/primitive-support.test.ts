import { describe, expect, it } from 'vitest';
import {
  getReactNativePrimitiveSupport,
  REACT_NATIVE_PRIMITIVE_SUPPORT,
} from '../src/index.js';

describe('React Native primitive support matrix', () => {
  it('documents the full web primitive surface as supported or native-milestone', () => {
    expect(REACT_NATIVE_PRIMITIVE_SUPPORT).toHaveLength(38);
    expect(REACT_NATIVE_PRIMITIVE_SUPPORT.filter((entry) => entry.status === 'supported')).toHaveLength(27);
    expect(REACT_NATIVE_PRIMITIVE_SUPPORT.filter((entry) => entry.status === 'native-milestone')).toHaveLength(11);
  });

  it('marks shipped React Native primitives as supported', () => {
    expect(getReactNativePrimitiveSupport('box')).toMatchObject({
      name: 'box',
      status: 'supported',
      category: 'layout',
    });
    expect(getReactNativePrimitiveSupport('screen-outlet')).toMatchObject({
      name: 'screen-outlet',
      status: 'supported',
      category: 'app-structure',
    });
  });

  it('marks web-only milestone primitives explicitly instead of hiding them', () => {
    expect(getReactNativePrimitiveSupport('table')).toMatchObject({
      name: 'table',
      status: 'native-milestone',
      category: 'data',
    });
    expect(getReactNativePrimitiveSupport('spatial-map')).toMatchObject({
      name: 'spatial-map',
      status: 'native-milestone',
      category: 'editing',
    });
  });

  it('returns undefined for unknown primitive names outside the Mythik surface', () => {
    expect(getReactNativePrimitiveSupport('unknown-widget')).toBeUndefined();
  });
});
