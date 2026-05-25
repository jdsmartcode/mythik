import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Select } from '../src/primitives/index.js';

describe('Select', () => {
  it('maps catalog-shaped options with labelKey and valueKey', () => {
    const onChange = vi.fn();

    render(React.createElement(Select as any, {
      value: '2',
      options: [
        { id: 1, nombre: 'Cambio de aceite' },
        { id: 2, nombre: 'Alineamiento' },
      ],
      labelKey: 'nombre',
      valueKey: 'id',
      onChange,
    }));

    expect(screen.getByRole('combobox').textContent).toContain('Alineamiento');

    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Cambio de aceite' }));

    expect(onChange).toHaveBeenCalledWith('1');
  });

  it('matches numeric current values against string option values', () => {
    render(React.createElement(Select as any, {
      value: 2,
      options: [{ id: '2', nombre: 'Alineamiento' }],
      labelKey: 'nombre',
      valueKey: 'id',
    }));

    expect(screen.getByRole('combobox').textContent).toContain('Alineamiento');
  });

  it('treats zero as a selected value', () => {
    render(React.createElement(Select as any, {
      value: 0,
      options: [{ id: 0, nombre: 'Sin prioridad' }],
      labelKey: 'nombre',
      valueKey: 'id',
      placeholder: 'Seleccione',
    }));

    expect(screen.getByRole('combobox').textContent).toContain('Sin prioridad');
  });

  it('renders malformed object options as disabled diagnostics instead of blank clickable rows', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onChange = vi.fn();

    render(React.createElement(Select as any, {
      value: '',
      options: [{ id: 1 }, null],
      onChange,
    }));

    fireEvent.click(screen.getByRole('combobox'));
    const invalidOptions = screen.getAllByRole('option', { name: 'Invalid option' });
    const invalidOption = invalidOptions[0];

    expect(invalidOptions).toHaveLength(2);
    expect(invalidOption.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(invalidOption);
    expect(onChange).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Invalid select option'));

    warn.mockRestore();
  });

  it('renders a disabled diagnostic when the options prop is not an array', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onChange = vi.fn();

    render(React.createElement(Select as any, {
      value: '',
      options: { id: 1 },
      onChange,
    }));

    fireEvent.click(screen.getByRole('combobox'));
    const invalidOption = screen.getByRole('option', { name: 'Invalid option' });

    expect(invalidOption.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(invalidOption);
    expect(onChange).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Invalid select options'));

    warn.mockRestore();
  });
});
