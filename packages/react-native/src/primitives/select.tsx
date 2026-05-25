import React from 'react';
import { View, Text, Pressable, Modal, FlatList } from 'react-native';
import type { ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useDesignTokens } from './use-design-tokens.js';
import { toViewStyle } from './surface-utils.js';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  invalid?: boolean;
}

interface SelectProps {
  value?: string | number | boolean | null;
  options?: unknown[];
  placeholder?: string;
  label?: string;
  labelKey?: string;
  valueKey?: string;
  required?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  _tokens?: Record<string, unknown>;
  onChange?: (value: string) => void;
  testID?: string;
}

/** Normalize option: bare string → {value, label} */
function optionScalar(value: unknown): string | undefined {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
}

function normalizeOption(opt: unknown, index: number, labelKey: string, valueKey: string): SelectOption {
  const scalar = optionScalar(opt);
  if (scalar !== undefined) return { value: scalar, label: scalar };
  if (!opt || typeof opt !== 'object' || Array.isArray(opt)) {
    return { value: `__invalid_${index}`, label: 'Invalid option', disabled: true, invalid: true };
  }

  const raw = opt as Record<string, unknown>;
  const label = optionScalar(raw[labelKey]);
  const value = optionScalar(raw[valueKey]);
  if (label !== undefined && value !== undefined) {
    return { label, value, disabled: raw.disabled === true };
  }

  return { value: `__invalid_${index}`, label: 'Invalid option', disabled: true, invalid: true };
}

export function Select({ value, options = [], placeholder = 'Select...', label, labelKey = 'label', valueKey = 'value', required, disabled, style, _tokens, onChange, testID }: SelectProps) {
  const t = useDesignTokens(_tokens);
  const [open, setOpen] = React.useState(false);
  const normalized = React.useMemo(
    () => (Array.isArray(options) ? options.map((opt, index) => normalizeOption(opt, index, labelKey, valueKey)) : []),
    [options, labelKey, valueKey],
  );
  const selectedValue = value === undefined || value === null ? '' : String(value);
  const selectedLabel = normalized.find(o => o.value === selectedValue)?.label ?? placeholder;
  const hasSelectedValue = value !== undefined && value !== null && selectedLabel !== placeholder;

  return (
    <View style={{ gap: t.spacing.unit }}>
      {label && (
        <Text style={{ fontSize: t.typography.scale.sm.fontSize, fontWeight: t.typography.weight.medium, color: t.colors.text }}>
          {label}
          {required && <Text style={{ color: t.colors.error }}> *</Text>}
        </Text>
      )}
      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          padding: 12,
          borderRadius: t.shape.radius.md,
          opacity: disabled ? t.opacity.disabled : 1,
          ...toViewStyle(t.surface.input),
          ...style,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: t.typography.scale.sm.fontSize, fontFamily: t.typography.fontFamily.base, color: hasSelectedValue ? t.colors.text : t.colors.textMuted, flex: 1 }}>{selectedLabel}</Text>
          <Text style={{ fontSize: t.typography.scale.xs.fontSize, color: t.colors.textMuted, marginLeft: t.spacing.scale.sm }}>▼</Text>
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: `rgba(0,0,0,${t.opacity.backdrop})`, justifyContent: 'center', padding: t.spacing.scale.lg }}>
          <Pressable
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            onPress={() => setOpen(false)}
          />
          <View style={{ borderRadius: t.shape.radius.lg, maxHeight: 400, overflow: 'hidden', ...toViewStyle(t.surface.modal) }}>
            <FlatList
              data={normalized}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => (
                <Pressable
                  disabled={item.disabled}
                  onPress={() => {
                    if (item.disabled) return;
                    onChange?.(item.value);
                    setOpen(false);
                  }}
                  style={{
                    padding: t.spacing.scale.md,
                    opacity: item.disabled ? t.opacity.disabled : 1,
                    backgroundColor: item.value === selectedValue ? t.colors.primary + '10' : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: t.typography.scale.md.fontSize, fontFamily: t.typography.fontFamily.base, color: t.colors.text }}>{item.label}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
