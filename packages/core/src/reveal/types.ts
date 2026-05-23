export type RevealRendererKind = 'react' | 'react-native' | 'server' | 'unknown';
export type RevealRequestKind = 'context' | 'current' | 'screen' | 'element';
export type RevealEventKind =
  | 'action'
  | 'transaction'
  | 'dataSource'
  | 'renderError'
  | 'navigation'
  | 'lifecycle';

export interface RevealRedactionPolicy {
  sensitiveKeys?: string[];
  includePaths?: string[];
  redactPaths?: string[];
}

export interface RevealLimits {
  maxBytes?: number;
  maxEvents?: number;
  maxStateValueBytes?: number;
}

export interface RevealContextRequestSummary {
  kind: RevealRequestKind;
  screenId?: string;
  elementId?: string;
}

export interface RevealRuntimeSummary {
  renderer: RevealRendererKind;
  appName?: string;
  dev: boolean;
  url?: string;
  platform?: string;
}

export interface RevealEnvironmentSummary {
  id: string;
  label?: string;
  source: 'host' | 'store' | 'implicit';
  storeKind?: string;
  specId?: string;
  loadedVersion?: number | string;
  pointerVersion?: number | string;
}

export interface RevealSpecSummary {
  root: string;
  screenId?: string;
  elementCount: number;
  templateCount?: number;
  dataSourceCount?: number;
  editorSessionCount?: number;
}

export interface RevealElementSummary {
  id: string;
  type: string;
  childIds: string[];
  dependencies: string[];
  resolvedProps?: Record<string, unknown>;
  visible?: unknown;
}

export interface RevealStateSummary {
  included: Record<string, unknown>;
  omitted: string[];
}

export interface RevealDiagnosticsSummary {
  renderErrors: unknown[];
  warnings: string[];
}

export interface RevealEventSummary {
  id: string;
  kind: RevealEventKind;
  at: string;
  label: string;
  status?: 'start' | 'success' | 'error' | 'rollback' | 'deferred';
  details?: Record<string, unknown>;
}

export interface RevealPatchTarget {
  canPatch: boolean;
  screenId?: string;
  environmentId?: string;
  baseVersion?: number | string;
  reason?: string;
}

export interface RevealRedactionSummary {
  redactedPaths: string[];
  redactedKeys: string[];
}

export interface RevealLimitsSummary {
  maxBytes: number;
  maxEvents: number;
  truncated: boolean;
  reason?: string;
}

export interface RevealContext {
  kind: 'mythik.reveal.context';
  schemaVersion: 1;
  generatedAt: string;
  request: RevealContextRequestSummary;
  runtime: RevealRuntimeSummary;
  environment: RevealEnvironmentSummary;
  spec: RevealSpecSummary;
  screen?: { id: string; root: string };
  element?: RevealElementSummary;
  state: RevealStateSummary;
  diagnostics: RevealDiagnosticsSummary;
  events: unknown[];
  patchTarget: RevealPatchTarget;
  redaction: RevealRedactionSummary;
  limits: RevealLimitsSummary;
}
