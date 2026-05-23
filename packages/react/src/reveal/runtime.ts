import {
  buildRevealContext,
  createRevealRecorder,
  type ActionMiddleware,
  type MythikInstance,
  type RenderNode,
  type RevealContext,
  type RevealEventSummary,
  type RevealRecorder,
  type Spec,
} from 'mythik';
import { createRevealBridgeClient, type RevealBridgeClient } from './bridge-client.js';
import type { ReactRevealConfig } from './types.js';

export interface ReactRevealRuntime {
  recorder: RevealRecorder;
  middleware: ActionMiddleware;
  emitContextOnRender: boolean;
  recordRenderErrors: (errors: Array<{ elementId: string; message: string; type: string }>) => void;
  buildContext: (input: { spec: Spec; tree: RenderNode; svc: MythikInstance; screenId?: string; elementId?: string }) => RevealContext | null;
  startBridge: (input: { spec: Spec; tree: RenderNode; svc: MythikInstance; screenId?: string }) => void;
  stopBridge: () => void;
}

function isDevelopmentRuntime(): boolean {
  const nodeEnv = typeof process !== 'undefined' ? process.env?.NODE_ENV : undefined;
  return nodeEnv !== 'production';
}

function defaultIncludeStatePaths(spec: Spec): string[] {
  const paths = new Set<string>([
    '/ui/renderErrors',
    '/navigation/currentScreen',
    '/ui/selectedRow',
    '/ui/editorSessions',
    '/tx/error',
  ]);
  for (const dataSource of Object.values(spec.dataSources ?? {})) {
    paths.add(dataSource.target);
    paths.add(`/${dataSource.target.slice(1)}Loading`);
    paths.add(`/${dataSource.target.slice(1)}Error`);
    paths.add(`/${dataSource.target.slice(1)}Deferred`);
  }
  return Array.from(paths);
}

export function createReactRevealRuntime(config: ReactRevealConfig | undefined): ReactRevealRuntime | null {
  if (!config || config.enabled !== true) return null;
  const revealConfig = config;
  const dev = isDevelopmentRuntime();
  if (!dev && revealConfig.token) {
    throw new Error('Mythik Reveal token was provided in a production runtime. Enable Reveal only in development or an audited private support build.');
  }

  const recorder = createRevealRecorder({ redaction: revealConfig.redaction, maxEvents: revealConfig.limits?.maxEvents });
  let latestBridgeInput: { spec: Spec; tree: RenderNode; svc: MythikInstance; screenId?: string } | null = null;
  let bridgeClient: RevealBridgeClient | null = null;

  const middleware: ActionMiddleware = {
    name: 'mythik-reveal-recorder',
    before: async (ctx) => {
      recorder.record({ kind: 'action', label: ctx.action, status: 'start', details: { params: ctx.params } });
    },
    after: async (ctx) => {
      recorder.record({ kind: 'action', label: ctx.action, status: 'success' });
    },
    onError: async (ctx, error) => {
      recorder.record({ kind: 'action', label: ctx.action, status: 'error', details: { message: error.message || 'Action failed' } });
    },
  };

  function buildContext({ spec, tree, svc, screenId, elementId }: { spec: Spec; tree: RenderNode; svc: MythikInstance; screenId?: string; elementId?: string }): RevealContext | null {
    const snapshot = svc.store.getSnapshot();
    const context = buildRevealContext({
      request: { kind: elementId ? 'element' : screenId ? 'screen' : 'context', screenId, elementId },
      spec,
      renderTree: tree,
      stateSnapshot: snapshot,
      includeStatePaths: revealConfig.includeStatePaths ?? defaultIncludeStatePaths(spec),
      redactStatePaths: revealConfig.redactStatePaths ?? [],
      runtime: {
        renderer: 'react',
        appName: revealConfig.appName,
        dev,
        platform: String(svc.store.get('/ui/device/platform') ?? 'web'),
        url: typeof window !== 'undefined' ? window.location.href : undefined,
      },
      environment: revealConfig.environment,
      events: recorder.snapshot() as RevealEventSummary[],
      limits: revealConfig.limits,
      redaction: revealConfig.redaction,
      diagnostics: { renderErrors: (svc.store.get('/ui/renderErrors') as unknown[]) ?? [], warnings: [] },
    });
    revealConfig.onContext?.(context);
    return context;
  }

  return {
    recorder,
    middleware,
    emitContextOnRender: typeof revealConfig.onContext === 'function',
    recordRenderErrors(errors) {
      for (const error of errors) {
        recorder.record({ kind: 'renderError', label: error.elementId, status: 'error', details: error });
      }
    },
    buildContext,
    startBridge(input) {
      latestBridgeInput = input;
      if (!revealConfig.bridgeUrl || !revealConfig.token || bridgeClient) return;
      bridgeClient = createRevealBridgeClient({
        enabled: true,
        bridgeUrl: revealConfig.bridgeUrl,
        token: revealConfig.token,
        appName: revealConfig.appName,
        environment: revealConfig.environment,
        getContext: async (request) => {
          if (!latestBridgeInput) return null;
          return buildContext({
            ...latestBridgeInput,
            screenId: request.screenId ?? latestBridgeInput.screenId,
            elementId: request.elementId,
          });
        },
      });
      void bridgeClient.start().catch((error) => {
        recorder.record({
          kind: 'lifecycle',
          label: 'reveal-bridge',
          status: 'error',
          details: { message: error instanceof Error ? error.message : 'Reveal Bridge connection failed' },
        });
      });
    },
    stopBridge() {
      latestBridgeInput = null;
      bridgeClient?.stop();
      bridgeClient = null;
    },
  };
}
