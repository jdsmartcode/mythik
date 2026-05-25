import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

interface StackProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style'> {
  direction?: 'vertical' | 'horizontal';
  gap?: number | string;
  align?: string;
  justify?: string;
  wrap?: boolean;
  style?: CSSProperties;
  className?: string;
  _tokens?: Record<string, unknown>;
  children?: ReactNode;
}

export function Stack({ direction = 'vertical', gap = 0, align, justify, wrap, style, className, children, ...rest }: StackProps) {
  const domProps = Object.fromEntries(
    Object.entries(rest).filter(([key]) => !key.startsWith('_')),
  ) as HTMLAttributes<HTMLDivElement>;

  return (
    <div
      {...domProps}
      className={className}
      style={{
        display: 'flex',
        flexDirection: direction === 'horizontal' ? 'row' : 'column',
        flexWrap: wrap ? 'wrap' : undefined,
        gap,
        alignItems: align,
        justifyContent: justify,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
