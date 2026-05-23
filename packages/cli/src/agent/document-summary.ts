import { inspectAgentDocument } from 'mythik';
import type { AgentDocumentInspection } from 'mythik';

export function summarizeDocument(id: string, doc: unknown): AgentDocumentInspection {
  return inspectAgentDocument(id, doc);
}
