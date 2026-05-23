export type AgentTarget = 'codex' | 'claude' | 'generic';

export type {
  AgentCatalogSummary,
  AgentDataSourceSummary,
  AgentDocumentInspection,
  AgentDocumentInventory,
  AgentDocumentSummary,
  AgentEditorSessionSummary,
  AgentElementSummary,
  AgentEndpointSummary,
  AgentScreenRef,
} from 'mythik';

export interface AgentContextDocument {
  inspection: import('mythik').AgentDocumentInspection;
  manifest?: string;
}

export interface AgentContextModel {
  generatedAt: string;
  source: string;
  target: AgentTarget;
  documents: AgentContextDocument[];
  includeScreens: boolean;
  notes: string[];
}
