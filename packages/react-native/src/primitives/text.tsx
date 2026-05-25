import React, { useMemo } from 'react';
import { Pressable, Text as RNText } from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';
import { useDesignTokens } from './use-design-tokens.js';

interface TextProps {
  content?: string;
  variant?: 'heading' | 'body' | 'caption' | 'label' | 'mono';
  style?: TextStyle;
  _tokens?: Record<string, unknown>;
  testID?: string;
  onClick?: () => void;
  onPress?: () => void;
}

export function Text({ content, variant = 'body', style, _tokens, testID, onClick, onPress }: TextProps) {
  const t = useDesignTokens(_tokens);
  const pressHandler = onPress ?? onClick;

  const hc = t.identity.headingColor;
  const headingColorRN = hc === 'primary' ? t.colors.primary
    : hc === 'accent' ? t.colors.accent
    : hc === 'primary-dark' ? t.colors.primaryDark
    : t.colors.text;

  const variantStyles: Record<string, TextStyle> = {
    heading: { fontSize: t.typography.scale.xl.fontSize, fontWeight: t.typography.weight.bold, fontFamily: t.typography.fontFamily.heading, color: headingColorRN },
    body: { fontSize: t.typography.scale.md.fontSize, fontWeight: t.typography.weight.normal, fontFamily: t.typography.fontFamily.base, color: t.colors.text },
    caption: { fontSize: t.typography.scale.xs.fontSize, fontWeight: t.typography.weight.normal, opacity: t.opacity.muted, color: t.colors.text },
    label: { fontSize: t.typography.scale.sm.fontSize, fontWeight: t.typography.weight.medium, color: t.colors.text },
    mono: { fontSize: t.typography.scale.sm.fontSize, fontFamily: t.typography.fontFamily.mono, color: t.colors.text },
  };

  const mergedStyle = useMemo(
    () => ({ ...variantStyles[variant], ...style }),
    [variant, style, t],
  );

  if (pressHandler) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={typeof content === 'string' ? content : undefined}
        onPress={pressHandler}
        style={({ pressed }) => ({ opacity: pressed ? t.opacity.pressed : 1 }) as ViewStyle}
      >
        <RNText style={mergedStyle}>{content}</RNText>
      </Pressable>
    );
  }

  return (
    <RNText testID={testID} accessibilityRole={variant === 'heading' ? 'header' : 'text'} style={mergedStyle}>
      {content}
    </RNText>
  );
}
