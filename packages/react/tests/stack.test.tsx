import React from 'react';
import '@testing-library/jest-dom';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Stack } from '../src/primitives/stack.js';

describe('Stack', () => {
  it('maps wrap to flexWrap wrap', () => {
    render(<Stack direction="horizontal" wrap data-testid="stack" />);

    expect(screen.getByTestId('stack')).toHaveStyle({ flexWrap: 'wrap' });
  });

  it('does not forward internal underscore props to the DOM', () => {
    render(<Stack _tokens={{ colors: { primary: '#0f766e' } }} data-testid="stack" />);

    expect(screen.getByTestId('stack')).not.toHaveAttribute('_tokens');
  });
});
