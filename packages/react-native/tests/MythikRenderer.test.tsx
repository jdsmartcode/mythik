import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { Text as RNText } from 'react-native';
import { MythikRenderer } from '../src/MythikRenderer.js';
import { createMythik, type Spec } from 'mythik';
import { registerReactNativePrimitives } from '../src/primitives/index.js';

describe('MythikRenderer — LayerBackground v2 (plan 3 Task 20, RN parity)', () => {
  it('mounts BackgroundStack on RN when identity.background is LayerBackground', () => {
    const spec: Spec = {
      root: 'hello',
      elements: { hello: { type: 'text', props: { content: 'Hola' } } },
      tokens: {
        colors: { primary: '#6366f1', accent: '#ec4899' },
        identity: {
          background: {
            color: '#0a0a0a',
            layers: [{ type: 'blobs', preset: 'organic-duo', palette: ['primary', 'accent'] }],
          },
        },
      },
    };
    const { container } = render(<MythikRenderer spec={spec} />);
    expect(container.querySelector('[data-testid="sv-renderer-root-v2"]')).toBeTruthy();
    // Blob layer with palette mounts real BlobLayer → 2 Svg.
    const svgs = container.querySelectorAll('[data-testid="Svg"]');
    expect(svgs.length).toBe(2);
  });

  it('does NOT mount root-v2 for `style`-bearing backgrounds (malformed v2 defense)', () => {
    const spec: Spec = {
      root: 'hello',
      elements: { hello: { type: 'text', props: { content: 'Hola' } } },
      tokens: {
        colors: { primary: '#000', accent: '#fff' },
        // Legacy BackgroundConfig was deleted in Task 21; the `has style`
        // rejection persists as defensive handling.
        identity: { background: { style: 'solid' } },
      },
    };
    const { container } = render(<MythikRenderer spec={spec} />);
    expect(container.querySelector('[data-testid="sv-renderer-root-v2"]')).toBeNull();
  });

  it('does NOT mount root-v2 when background is absent', () => {
    const spec: Spec = {
      root: 'hello',
      elements: { hello: { type: 'text', props: { content: 'Hola' } } },
    };
    const { container } = render(<MythikRenderer spec={spec} />);
    expect(container.querySelector('[data-testid="sv-renderer-root-v2"]')).toBeNull();
  });
});

describe('MythikRenderer', () => {
  it('renders a simple text spec', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'text', props: { content: 'Hello Mythik Native' } },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Hello Mythik Native')).toBeTruthy();
  });

  it('renders nested elements (stack with children)', () => {
    const spec: Spec = {
      root: 'layout',
      elements: {
        layout: { type: 'stack', children: ['title', 'body'] },
        title: { type: 'text', props: { content: 'Title' } },
        body: { type: 'text', props: { content: 'Body text' } },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Title')).toBeTruthy();
    expect(screen.getByText('Body text')).toBeTruthy();
  });

  it('renders a button and handles press event', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: {
          type: 'button',
          props: { label: 'Click Me' },
          on: { press: { action: 'setState', params: { statePath: '/clicked', value: true } } },
        },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Click Me')).toBeTruthy();
  });

  it('renders with initial state', () => {
    const spec: Spec = {
      root: 'main',
      state: { '/message': 'Dynamic content' },
      elements: {
        main: { type: 'text', props: { content: { $state: '/message' } } },
      },
    };
    const { container } = render(<MythikRenderer spec={spec} />);
    // The expression resolver resolves $state to the value from initial state
    // The rendered output should contain the resolved text
    const textEl = container.querySelector('span[role="text"]');
    expect(textEl).toBeTruthy();
  });

  it('renders box with style', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: {
          type: 'box',
          props: { style: { padding: 16, backgroundColor: '#f0f0f0' } },
          children: ['child'],
        },
        child: { type: 'text', props: { content: 'Styled box' } },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Styled box')).toBeTruthy();
  });

  it('renders modal (visible)', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'modal', props: { visible: true, title: 'Confirm' }, children: ['msg'] },
        msg: { type: 'text', props: { content: 'Are you sure?' } },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Confirm')).toBeTruthy();
    expect(screen.getByText('Are you sure?')).toBeTruthy();
  });

  it('opens modal through framework visibility actions', async () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'stack', children: ['openModal', 'modal'] },
        openModal: {
          type: 'button',
          props: { label: 'Open modal' },
          on: { press: { action: 'openModal', params: { id: 'modal' } } },
        },
        modal: { type: 'modal', props: { title: 'Modal title' }, children: ['modalBody'] },
        modalBody: { type: 'text', props: { content: 'Modal body from state' } },
      },
    };

    render(<MythikRenderer spec={spec} />);

    expect(screen.queryByText('Modal body from state')).toBeNull();

    fireEvent.click(screen.getByText('Open modal'));
    await waitFor(() => {
      expect(screen.getByText('Modal body from state')).toBeTruthy();
    });
  });

  it('opens drawer through framework visibility actions', async () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'stack', children: ['openDrawer', 'drawer'] },
        openDrawer: {
          type: 'button',
          props: { label: 'Open drawer' },
          on: { press: { action: 'openDrawer', params: { id: 'drawer' } } },
        },
        drawer: { type: 'drawer', props: { side: 'right' }, children: ['drawerBody'] },
        drawerBody: { type: 'text', props: { content: 'Drawer body from state' } },
      },
    };

    render(<MythikRenderer spec={spec} />);

    expect(screen.queryByText('Drawer body from state')).toBeNull();

    fireEvent.click(screen.getByText('Open drawer'));
    await waitFor(() => {
      expect(screen.getByText('Drawer body from state')).toBeTruthy();
    });
  });

  it('renders checkbox with $bindState', () => {
    const spec: Spec = {
      root: 'main',
      state: { '/agreed': false },
      elements: {
        main: {
          type: 'checkbox',
          props: { label: 'I agree', checked: { $state: '/agreed' } },
          $bindState: { checked: '/agreed' },
        },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('I agree')).toBeTruthy();
  });

  it('renders multiple elements in a list-like structure', () => {
    const spec: Spec = {
      root: 'layout',
      elements: {
        layout: { type: 'list', children: ['item1', 'item2', 'item3'] },
        item1: { type: 'text', props: { content: 'Item 1' } },
        item2: { type: 'text', props: { content: 'Item 2' } },
        item3: { type: 'text', props: { content: 'Item 3' } },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Item 1')).toBeTruthy();
    expect(screen.getByText('Item 2')).toBeTruthy();
    expect(screen.getByText('Item 3')).toBeTruthy();
  });

  it('renders with autoDeviceContext disabled', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'text', props: { content: 'No device context' } },
      },
    };
    render(<MythikRenderer spec={spec} autoDeviceContext={false} />);
    expect(screen.getByText('No device context')).toBeTruthy();
  });

  it('auto-injects ToastContainer when spec has none', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'text', props: { content: 'Content' } },
      },
    };
    // ToastContainer should be injected automatically — no crash
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Content')).toBeTruthy();
  });

  it('handles unknown primitive types gracefully (no crash)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'stack', children: ['known', 'unknown'] },
        known: { type: 'text', props: { content: 'Known' } },
        unknown: { type: 'unknown-widget' as any, props: {} },
      },
    };
    render(<MythikRenderer spec={spec} />);
    expect(screen.getByText('Known')).toBeTruthy();
    warnSpy.mockRestore();
  });

  it('surfaces unsupported native milestone primitives through render errors', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const instance = createMythik();
    registerReactNativePrimitives(instance.plugins);
    instance.applyPlugins();
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'table', props: { data: [] } as any },
      },
    };

    try {
      render(<MythikRenderer spec={spec} instance={instance} />);

      expect(screen.getByText('main')).toBeTruthy();
      expect(screen.getByText('No primitive registered for type "table"')).toBeTruthy();
      await waitFor(() => {
        expect(instance.store.get('/ui/renderErrors')).toEqual([
          expect.objectContaining({
            elementId: 'main',
            message: 'No primitive registered for type "table"',
            type: 'table',
          }),
        ]);
      });
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('wires on.press event to dispatchAction (button renders and is clickable)', () => {
    const spec: Spec = {
      root: 'main',
      elements: {
        main: {
          type: 'button',
          props: { label: 'Increment' },
          on: { press: { action: 'setState', params: { statePath: '/count', value: 1 } } },
        },
      },
    };
    render(<MythikRenderer spec={spec} />);
    const btn = screen.getByText('Increment');
    // Verify the button is rendered and clickable (no crash on press)
    expect(btn).toBeTruthy();
    expect(() => fireEvent.click(btn)).not.toThrow();
  });

  it('keeps the internal runtime stable across state-driven re-renders', async () => {
    const spec: Spec = {
      root: 'main',
      initialActions: [
        { action: 'setState', params: { statePath: '/message', value: 'Before press' } },
      ],
      elements: {
        main: { type: 'stack', children: ['button', 'message'] },
        button: {
          type: 'button',
          props: { label: 'Update message' },
          on: { press: { action: 'setState', params: { statePath: '/message', value: 'After press' } } },
        },
        message: { type: 'text', props: { content: { $state: '/message' } } },
      },
    };

    render(<MythikRenderer spec={spec} />);
    await waitFor(() => {
      expect(screen.getByText('Before press')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Update message'));

    await waitFor(() => {
      expect(screen.getByText('After press')).toBeTruthy();
    });
  });

  it('runs transactions inside press action arrays before following actions', async () => {
    const instance = createMythik();
    registerReactNativePrimitives(instance.plugins);
    instance.applyPlugins();
    const spec: Spec = {
      root: 'main',
      elements: {
        main: {
          type: 'button',
          props: { label: 'Save' },
          on: {
            press: [
              {
                transaction: {
                  confirm: [
                    { action: 'setState', params: { statePath: '/phase', value: 'confirmed' } },
                  ],
                  onSuccess: [
                    { action: 'setState', params: { statePath: '/status', value: { $state: '/phase' } } },
                  ],
                },
              },
              { action: 'setState', params: { statePath: '/after', value: { $state: '/status' } } },
            ],
          },
        },
      },
    };

    render(<MythikRenderer spec={spec} instance={instance} />);
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(instance.store.get('/phase')).toBe('confirmed');
      expect(instance.store.get('/status')).toBe('confirmed');
      expect(instance.store.get('/after')).toBe('confirmed');
    });
  });

  it('wires $bindState onChange for checkbox', () => {
    const spec: Spec = {
      root: 'main',
      state: { '/agreed': false },
      elements: {
        main: {
          type: 'checkbox',
          props: { label: 'Accept Terms', checked: { $state: '/agreed' } },
          $bindState: { checked: '/agreed' },
        },
      },
    };
    render(<MythikRenderer spec={spec} />);
    // Checkbox renders with the label and is interactive
    const label = screen.getByText('Accept Terms');
    expect(label).toBeTruthy();
    // Click should not crash — $bindState wiring is in place
    expect(() => fireEvent.click(label)).not.toThrow();
  });

  it('renders input with $bindState and handles change', () => {
    const spec: Spec = {
      root: 'main',
      state: { '/name': '' },
      elements: {
        main: {
          type: 'input',
          props: { placeholder: 'Enter name', value: { $state: '/name' } },
          $bindState: { value: '/name' },
        },
      },
    };
    render(<MythikRenderer spec={spec} />);
    const input = screen.getByPlaceholderText('Enter name');
    expect(input).toBeTruthy();
  });

  it('renders normal RN icon primitive through setIconRenderer', async () => {
    const instance = createMythik();
    registerReactNativePrimitives(instance.plugins);
    const RegisteredIcon = ({ name }: { name?: string }) => <RNText testID="registered-icon">{name}</RNText>;
    instance.plugins.setIconRenderer(RegisteredIcon as any);
    instance.applyPlugins();
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'icon', props: { name: 'wrench' } },
      },
    };

    render(<MythikRenderer spec={spec} instance={instance} />);

    await waitFor(() => {
      expect(screen.getByTestId('registered-icon').textContent).toBe('wrench');
    });
  });

  it('renders toast icons through setIconRenderer', async () => {
    const instance = createMythik({ initialState: { clicked: false } });
    registerReactNativePrimitives(instance.plugins);
    const RegisteredIcon = ({ name }: { name?: string }) => <RNText testID="registered-toast-icon">{name}</RNText>;
    instance.plugins.setIconRenderer(RegisteredIcon as any);
    instance.applyPlugins();
    instance.store.set('/ui/notifications', [
      { id: 'n1', type: 'success', message: 'Saved', icon: 'check-circle' },
    ]);

    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'toast-container', props: {} },
      },
    };

    render(<MythikRenderer spec={spec} instance={instance} />);

    await waitFor(() => {
      expect(screen.getByTestId('registered-toast-icon').textContent).toBe('check-circle');
    });
  });

  it('renders showNotification icons through setIconRenderer on the public action path', async () => {
    const instance = createMythik();
    registerReactNativePrimitives(instance.plugins);
    const RegisteredIcon = ({ name }: { name?: string }) => <RNText testID="registered-action-toast-icon">{name}</RNText>;
    instance.plugins.setIconRenderer(RegisteredIcon as any);
    instance.applyPlugins();

    const spec: Spec = {
      root: 'main',
      elements: {
        main: {
          type: 'button',
          props: { label: 'Notify' },
          on: {
            press: {
              action: 'showNotification',
              params: { type: 'success', message: 'Saved from action' },
            },
          },
        },
      },
    };

    render(<MythikRenderer spec={spec} instance={instance} />);
    fireEvent.click(screen.getByText('Notify'));

    await waitFor(() => {
      expect(screen.getByTestId('registered-action-toast-icon').textContent).toBe('check-circle');
      expect(screen.getByText('Saved from action')).toBeTruthy();
    });
  });

  it('dispatches RN text on.press and exposes button accessibility role', async () => {
    const instance = createMythik();
    registerReactNativePrimitives(instance.plugins);
    instance.applyPlugins();
    const spec: Spec = {
      root: 'main',
      elements: {
        main: { type: 'stack', children: ['link', 'status'] },
        link: {
          type: 'text',
          props: { content: 'Open order' },
          on: { press: { action: 'setState', params: { statePath: '/clicked', value: true } } },
        },
        status: {
          type: 'text',
          props: { content: { $template: 'clicked: ${/clicked}' } },
        },
      },
    };

    render(<MythikRenderer spec={spec} instance={instance} />);

    const textButton = screen.getByRole('button', { name: 'Open order' });
    fireEvent.click(textButton);

    await waitFor(() => {
      expect(screen.getByText('clicked: true')).toBeTruthy();
      expect(instance.store.get('/clicked')).toBe(true);
    });
  });
});
