import { extractFetchReferences } from '../contract/extractor.js';
import type { FetchReference } from '../contract/types.js';
import { scanDeps } from '../renderer/deps.js';
import { DEFAULT_REVEAL_REDACTION, redactRevealValue } from '../reveal/redaction.js';
import type { RevealRedactionPolicy } from '../reveal/types.js';
import { RESERVED_PATHS } from '../state/reserved-paths.js';

export interface AgentElementSummary {
  id: string;
  type: string;
  props?: Record<string, unknown>;
}

export interface AgentScreenRef {
  id: string;
  label?: string;
  icon?: string;
  description?: string;
}

export interface AgentEndpointSummary {
  id: string;
  method: string;
  path: string;
  kind: 'query' | 'crud' | 'handler' | 'unknown';
}

export interface AgentCatalogSummary {
  id: string;
  kind: 'static' | 'distinct' | 'valueLabel' | 'unknown';
}

export interface AgentDataSourceSummary {
  id: string;
  method: string;
  url: string;
}

export interface AgentEditorSessionSummary {
  id: string;
  paths: string[];
}

export interface AgentDocumentSummary {
  id: string;
  type: 'screen' | 'app' | 'api' | 'unknown';
  root?: string;
  elementCount?: number;
  elements?: AgentElementSummary[];
  screens?: AgentScreenRef[];
  endpoints?: AgentEndpointSummary[];
  catalogs?: AgentCatalogSummary[];
}

export interface AgentDocumentInventory {
  readerPaths: string[];
  writerPaths: string[];
  actions: string[];
  dataSources: AgentDataSourceSummary[];
  editorSessions: AgentEditorSessionSummary[];
  authGates: string[];
  reservedWrites: string[];
  fetchReferences: FetchReference[];
}

export interface AgentDocumentInspection {
  summary: AgentDocumentSummary;
  inventory: AgentDocumentInventory;
  screenIds: string[];
}

export interface InspectAgentDocumentOptions {
  redaction?: RevealRedactionPolicy;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function documentType(doc: unknown): AgentDocumentSummary['type'] {
  if (!isRecord(doc)) return 'unknown';
  if (doc.type === 'app') return 'app';
  if (doc.type === 'api') return 'api';
  if (typeof doc.root === 'string' && isRecord(doc.elements)) return 'screen';
  return 'unknown';
}

function removePrivateAndFunctions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => removePrivateAndFunctions(item));
  if (!isRecord(value)) return typeof value === 'function' ? undefined : value;

  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key.startsWith('_') || typeof child === 'function') continue;
    const cleaned = removePrivateAndFunctions(child);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

function publicProps(element: unknown, redaction: RevealRedactionPolicy): Record<string, unknown> | undefined {
  if (!isRecord(element) || !isRecord(element.props)) return undefined;
  const redacted = redactRevealValue(element.props, redaction);
  const cleaned = removePrivateAndFunctions(redacted);
  if (!isRecord(cleaned)) return undefined;
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function endpointKind(endpoint: Record<string, unknown>): AgentEndpointSummary['kind'] {
  if (endpoint.crud !== undefined) return 'crud';
  if (endpoint.query !== undefined) return 'query';
  if (endpoint.handler !== undefined) return 'handler';
  return 'unknown';
}

function catalogKind(catalog: Record<string, unknown>): AgentCatalogSummary['kind'] {
  if (catalog.static !== undefined) return 'static';
  if (catalog.distinct !== undefined) return 'distinct';
  if (catalog.value !== undefined || catalog.label !== undefined) return 'valueLabel';
  return 'unknown';
}

function redactUrlCredentials(value: string): string {
  return value.replace(/^([a-z][a-z0-9+.-]*:\/\/)([^/@\s]+)@/i, '$1[REDACTED]@');
}

function scanStringTemplatePaths(value: string): string[] {
  const paths: string[] = [];
  const regex = /\$\{(\/[^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(value)) !== null) paths.push(match[1]);
  return paths;
}

function isReservedPath(path: string): boolean {
  return Object.values(RESERVED_PATHS).some((reserved) => path === reserved || path.startsWith(`${reserved}/`));
}

function collectActionBindings(value: unknown, actions: Set<string>, writerPaths: Set<string>, reservedWrites: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectActionBindings(item, actions, writerPaths, reservedWrites);
    return;
  }
  if (!isRecord(value)) return;

  if (typeof value.action === 'string') actions.add(value.action);
  const params = isRecord(value.params) ? value.params : undefined;
  const statePath = typeof params?.statePath === 'string' ? params.statePath : undefined;
  if (statePath) {
    writerPaths.add(statePath);
    if (isReservedPath(statePath)) reservedWrites.add(statePath);
  }

  for (const child of Object.values(value)) collectActionBindings(child, actions, writerPaths, reservedWrites);
}

function buildDataSources(doc: Record<string, unknown>): AgentDataSourceSummary[] {
  if (!isRecord(doc.dataSources)) return [];
  return Object.entries(doc.dataSources).map(([sourceId, source]) => {
    const sourceRecord = isRecord(source) ? source : {};
    return {
      id: sourceId,
      method: typeof sourceRecord.method === 'string' ? sourceRecord.method.toUpperCase() : 'GET',
      url: typeof sourceRecord.url === 'string' ? redactUrlCredentials(sourceRecord.url) : '',
    };
  });
}

function buildEditorSessions(doc: Record<string, unknown>): AgentEditorSessionSummary[] {
  if (!isRecord(doc.editorSessions)) return [];
  return Object.entries(doc.editorSessions).map(([sessionId, session]) => {
    const sessionRecord = isRecord(session) ? session : {};
    return {
      id: sessionId,
      paths: Array.isArray(sessionRecord.paths) ? sessionRecord.paths.filter((path): path is string => typeof path === 'string') : [],
    };
  });
}

function buildFetchReferences(id: string, doc: Record<string, unknown>): FetchReference[] {
  if (!doc.root || !doc.elements) return [];
  return extractFetchReferences(id, doc).map((ref) => ({
    ...ref,
    path: redactUrlCredentials(ref.path),
    rawUrl: redactUrlCredentials(ref.rawUrl),
  }));
}

function buildInventory(id: string, doc: Record<string, unknown>): AgentDocumentInventory {
  const readerPaths = new Set<string>();
  const writerPaths = new Set<string>();
  const actions = new Set<string>();
  const reservedWrites = new Set<string>();
  const authGates = new Set<string>();

  for (const dep of scanDeps(doc)) {
    readerPaths.add(dep);
    if (dep.startsWith('/auth/')) authGates.add(dep);
  }
  collectActionBindings(doc, actions, writerPaths, reservedWrites);

  const dataSources = buildDataSources(doc);
  const editorSessions = buildEditorSessions(doc);
  const fetchReferences = buildFetchReferences(id, doc);

  for (const source of dataSources) {
    for (const path of scanStringTemplatePaths(source.url)) readerPaths.add(path);
  }
  for (const ref of fetchReferences) {
    for (const path of scanStringTemplatePaths(ref.rawUrl)) readerPaths.add(path);
  }

  return {
    readerPaths: [...readerPaths].sort(),
    writerPaths: [...writerPaths].sort(),
    actions: [...actions].sort(),
    dataSources,
    editorSessions,
    authGates: [...authGates].sort(),
    reservedWrites: [...reservedWrites].sort(),
    fetchReferences,
  };
}

function summarizeElements(elements: Record<string, unknown>, redaction: RevealRedactionPolicy): AgentElementSummary[] {
  return Object.entries(elements).map(([elementId, element]) => {
    const props = publicProps(element, redaction);
    const type = isRecord(element) && typeof element.type === 'string' ? element.type : 'unknown';
    return {
      id: elementId,
      type,
      ...(props ? { props } : {}),
    };
  });
}

function summarizeScreens(screens: Record<string, unknown>): AgentScreenRef[] {
  return Object.entries(screens).map(([screenId, screen]) => {
    const screenRecord = isRecord(screen) ? screen : {};
    return {
      id: screenId,
      ...(typeof screenRecord.label === 'string' ? { label: screenRecord.label } : {}),
      ...(typeof screenRecord.icon === 'string' ? { icon: screenRecord.icon } : {}),
      ...(typeof screenRecord.description === 'string' ? { description: screenRecord.description } : {}),
    };
  });
}

export function inspectAgentDocument(id: string, doc: unknown, options: InspectAgentDocumentOptions = {}): AgentDocumentInspection {
  const type = documentType(doc);
  const redaction = options.redaction ?? DEFAULT_REVEAL_REDACTION;
  if (!isRecord(doc)) {
    return { summary: { id, type: 'unknown' }, inventory: buildInventory(id, {}), screenIds: [] };
  }

  if (type === 'screen') {
    const elements = isRecord(doc.elements) ? doc.elements : {};
    return {
      summary: {
        id,
        type,
        root: String(doc.root),
        elementCount: Object.keys(elements).length,
        elements: summarizeElements(elements, redaction),
      },
      inventory: buildInventory(id, doc),
      screenIds: [],
    };
  }

  if (type === 'app') {
    const layout = isRecord(doc.layout) ? doc.layout : {};
    const elements = isRecord(layout.elements) ? layout.elements : {};
    const screens = isRecord(doc.screens) ? doc.screens : {};
    const screenRefs = summarizeScreens(screens);

    return {
      summary: {
        id,
        type,
        ...(typeof layout.root === 'string' ? { root: layout.root } : {}),
        elementCount: Object.keys(elements).length,
        elements: summarizeElements(elements, redaction),
        screens: screenRefs,
      },
      inventory: buildInventory(id, doc),
      screenIds: screenRefs.map((screen) => screen.id),
    };
  }

  if (type === 'api') {
    const endpoints = isRecord(doc.endpoints) ? doc.endpoints : {};
    const catalogs = isRecord(doc.catalogs) ? doc.catalogs : {};
    return {
      summary: {
        id,
        type,
        endpoints: Object.entries(endpoints).map(([endpointId, endpoint]) => {
          const endpointRecord = isRecord(endpoint) ? endpoint : {};
          return {
            id: endpointId,
            method: typeof endpointRecord.method === 'string' ? endpointRecord.method.toUpperCase() : 'GET',
            path: typeof endpointRecord.path === 'string' ? endpointRecord.path : '',
            kind: endpointKind(endpointRecord),
          };
        }),
        catalogs: Object.entries(catalogs).map(([catalogId, catalog]) => {
          const catalogRecord = isRecord(catalog) ? catalog : {};
          return { id: catalogId, kind: catalogKind(catalogRecord) };
        }),
      },
      inventory: buildInventory(id, doc),
      screenIds: [],
    };
  }

  return { summary: { id, type }, inventory: buildInventory(id, doc), screenIds: [] };
}
