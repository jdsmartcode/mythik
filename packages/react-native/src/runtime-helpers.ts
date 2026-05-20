import type { DimensionValue, TextStyle } from 'react-native';
import type { AnimatableArray, AnimatableObject, AnimatablePrimitive, AnimatableValue } from './types.js';

type DevGlobal = typeof globalThis & {
  __DEV__?: boolean;
  process?: { env?: { NODE_ENV?: string } };
};

export function isDevelopmentRuntime(devFlag?: boolean, nodeEnv?: string): boolean {
  if (typeof devFlag === 'boolean') return devFlag;
  if (typeof nodeEnv === 'string') return nodeEnv !== 'production';

  const globals = globalThis as DevGlobal;
  if (typeof globals.__DEV__ === 'boolean') return globals.__DEV__;
  const runtimeEnv = globals.process?.env?.NODE_ENV;
  return typeof runtimeEnv === 'string' ? runtimeEnv !== 'production' : false;
}

export function toFontWeight(value: unknown): TextStyle['fontWeight'] | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.round(value / 100) * 100;
    if (rounded >= 100 && rounded <= 900) return String(rounded) as TextStyle['fontWeight'];
    return undefined;
  }

  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'normal' || normalized === 'bold') return normalized;
  if (/^[1-9]00$/.test(normalized)) return normalized as TextStyle['fontWeight'];

  const aliases: Record<string, TextStyle['fontWeight']> = {
    thin: '100',
    light: '300',
    regular: '400',
    medium: '500',
    semibold: '600',
    'semi-bold': '600',
    black: '900',
  };
  return aliases[normalized];
}

export function toPercentageDimension(value: unknown): DimensionValue | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  if (/^-?\d+(\.\d+)?%$/.test(trimmed)) return trimmed as DimensionValue;
  if (/^-?\d+(\.\d+)?px$/.test(trimmed)) return Number.parseFloat(trimmed);
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number.parseFloat(trimmed);
  return undefined;
}

function isAnimatablePrimitive(value: unknown): value is AnimatablePrimitive {
  return value === undefined || typeof value === 'number' || typeof value === 'string';
}

function isAnimatableObject(value: unknown): value is AnimatableObject {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every(isAnimatablePrimitive);
}

function isAnimatableArray(value: unknown): value is AnimatableArray {
  if (!Array.isArray(value)) return false;
  return value.every((item) => isAnimatablePrimitive(item) || isAnimatableObject(item));
}

export function filterAnimatableStyle(style: Record<string, unknown> | undefined): Record<string, AnimatableValue> | undefined {
  if (!style) return undefined;

  const out: Record<string, AnimatableValue> = {};
  for (const [key, value] of Object.entries(style)) {
    if (isAnimatablePrimitive(value) || isAnimatableObject(value) || isAnimatableArray(value)) {
      out[key] = value;
    }
  }
  return out;
}
