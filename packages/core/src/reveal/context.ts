import { scanDeps } from '../renderer/deps.js';
import type { RenderNode, Spec } from '../types.js';
import { isRevealSensitiveKey, isRevealSensitivePath, pickRevealStatePaths, redactRevealValue } from './redaction.js';
import { applyRevealLimits, DEFAULT_REVEAL_LIMITS } from './truncation.js';
import type {
  RevealContext,
  RevealContextRequestSummary,
  RevealEnvironmentSummary,
  RevealEventSummary,
  RevealLimits,
  RevealRedactionPolicy,
  RevealRuntimeSummary,
} from './types.js';

export interface BuildRevealContextInput {
  request: RevealContextRequestSummary;
  spec: Spec;
  renderTree?: RenderNode;
  stateSnapshot: unknown;
  includeStatePaths: string[];
  redactStatePaths?: string[];
  runtime: RevealRuntimeSummary;
  environment?: RevealEnvironmentSummary;
  events: RevealEventSummary[];
  generatedAt?: string;
  limits?: RevealLimits;
  redaction?: RevealRedactionPolicy;
  diagnostics?: { renderErrors?: unknown[]; warnings?: string[] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findRenderNode(node: RenderNode | undefined, elementId: string): RenderNode | undefined {
  if (!node) return undefined;
  if (node.props?._elementId === elementId) return node;
  for (const child of node.children ?? []) {
    const found = findRenderNode(child, elementId);
    if (found) return found;
  }
  return undefined;
}

function shouldRedactProp(
  key: string,
  propSpec: unknown,
  policy: RevealRedactionPolicy | undefined,
  redactPaths: string[],
): boolean {
  if (isRevealSensitiveKey(key, policy)) return true;
  for (const dep of scanDeps(propSpec)) {
    if (isRevealSensitivePath(dep, policy)) return true;
    if (redactPaths.some((redactPath) => dep === redactPath || dep.startsWith(`${redactPath}/`))) return true;
  }
  return false;
}

function shouldRedactPath(path: string, policy: RevealRedactionPolicy | undefined, redactPaths: string[]): boolean {
  if (isRevealSensitivePath(path, policy)) return true;
  return redactPaths.some((redactPath) => path === redactPath || path.startsWith(`${redactPath}/`));
}

function publicResolvedProps(
  props: Record<string, unknown> | undefined,
  propSpecs: Record<string, unknown> | undefined,
  policy: RevealRedactionPolicy | undefined,
  redactPaths: string[],
): Record<string, unknown> | undefined {
  if (!props) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('_')) continue;
    if (typeof value === 'function') continue;
    out[key] = shouldRedactProp(key, propSpecs?.[key], policy, redactPaths) ? '[REDACTED]' : redactRevealValue(value, policy);
  }
  return out;
}

function redactRevealEventValue(
  value: unknown,
  policy: RevealRedactionPolicy | undefined,
  redactPaths: string[],
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactRevealEventValue(item, policy, redactPaths));
  }
  if (!isRecord(value)) return redactRevealValue(value, policy);

  const statePath = typeof value.statePath === 'string' ? value.statePath : undefined;
  const path = typeof value.path === 'string' ? value.path : undefined;
  const writePath = statePath ?? path;
  const redactWriteValue = writePath ? shouldRedactPath(writePath, policy, redactPaths) : false;
  const out: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(value)) {
    if (redactWriteValue && key === 'value') {
      out[key] = '[REDACTED]';
    } else if (isRevealSensitiveKey(key, policy)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = redactRevealEventValue(child, policy, redactPaths);
    }
  }
  return out;
}

function defaultEnvironment(environment?: RevealEnvironmentSummary): RevealEnvironmentSummary {
  return environment ?? { id: 'default', source: 'implicit' };
}

function elementDependencies(elementSpec: Spec['elements'][string] | undefined): string[] {
  if (!elementSpec) return [];
  return Array.from(scanDeps({
    props: elementSpec.props,
    style: elementSpec.style,
    visible: elementSpec.visible,
    hover: elementSpec.hover,
    active: elementSpec.active,
    focus: elementSpec.focus,
    animations: elementSpec.animations,
    repeat: elementSpec.repeat,
    watch: elementSpec.watch,
    permission: elementSpec.permission,
    on: elementSpec.on,
  })).sort();
}

function patchTarget(environment: RevealEnvironmentSummary, request: RevealContextRequestSummary): RevealContext['patchTarget'] {
  if (environment.pointerVersion !== undefined) {
    return {
      canPatch: true,
      screenId: request.screenId,
      environmentId: environment.id,
      baseVersion: environment.pointerVersion,
    };
  }
  return { canPatch: false, reason: 'no store metadata' };
}

export function buildRevealContext(input: BuildRevealContextInput): RevealContext {
  const environment = defaultEnvironment(input.environment);
  const elementId = input.request.elementId;
  const elementSpec = elementId ? input.spec.elements[elementId] : undefined;
  const renderNode = elementId ? findRenderNode(input.renderTree, elementId) : undefined;
  const dependencies = elementDependencies(elementSpec);
  const effectiveIncludePaths = Array.from(new Set([
    ...input.includeStatePaths,
    ...(input.request.kind === 'element' ? dependencies : []),
  ]));
  const included = pickRevealStatePaths(input.stateSnapshot, {
    includePaths: effectiveIncludePaths,
    redactPaths: input.redactStatePaths ?? [],
    redaction: input.redaction,
  });

  const context: RevealContext = {
    kind: 'mythik.reveal.context',
    schemaVersion: 1,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    request: input.request,
    runtime: input.runtime,
    environment,
    spec: {
      root: input.spec.root,
      screenId: input.request.screenId,
      elementCount: Object.keys(input.spec.elements).length,
      templateCount: input.spec.templates ? Object.keys(input.spec.templates).length : 0,
      dataSourceCount: input.spec.dataSources ? Object.keys(input.spec.dataSources).length : 0,
      editorSessionCount: input.spec.editorSessions ? Object.keys(input.spec.editorSessions).length : 0,
    },
    ...(input.request.screenId ? { screen: { id: input.request.screenId, root: input.spec.root } } : {}),
    ...(elementId && elementSpec ? {
      element: {
        id: elementId,
        type: elementSpec.type,
        childIds: elementSpec.children ?? [],
        dependencies,
        resolvedProps: publicResolvedProps(
          isRecord(renderNode?.props) ? renderNode?.props : undefined,
          isRecord(elementSpec.props) ? elementSpec.props : undefined,
          input.redaction,
          input.redactStatePaths ?? [],
        ),
        visible: elementSpec.visible,
      },
    } : {}),
    state: {
      included,
      omitted: effectiveIncludePaths.length === 0 ? ['no include paths requested'] : [],
    },
    diagnostics: {
      renderErrors: input.diagnostics?.renderErrors ?? [],
      warnings: input.diagnostics?.warnings ?? [],
    },
    events: redactRevealEventValue(input.events, input.redaction, input.redactStatePaths ?? []) as unknown[],
    patchTarget: patchTarget(environment, input.request),
    redaction: { redactedPaths: input.redactStatePaths ?? [], redactedKeys: [] },
    limits: { maxBytes: DEFAULT_REVEAL_LIMITS.maxBytes, maxEvents: DEFAULT_REVEAL_LIMITS.maxEvents, truncated: false },
  };

  return applyRevealLimits(context, input.limits);
}
