import React from 'react';
import { View } from 'react-native';
import type { ViewStyle } from 'react-native';

interface StackProps {
  direction?: 'vertical' | 'horizontal';
  gap?: number;
  align?: ViewStyle['alignItems'];
  justify?: ViewStyle['justifyContent'];
  wrap?: boolean;
  style?: ViewStyle;
  children?: React.ReactNode;
  testID?: string;
}

export function Stack({ direction = 'vertical', gap = 0, align, justify, wrap, style, children, testID }: StackProps) {
  return (
    <View
      testID={testID}
      style={{
        flexDirection: direction === 'horizontal' ? 'row' : 'column',
        flexWrap: wrap ? 'wrap' : undefined,
        ...(gap ? { gap } : undefined),
        alignItems: align,
        justifyContent: justify,
        ...style,
      }}
    >
      {children}
    </View>
  );
}
