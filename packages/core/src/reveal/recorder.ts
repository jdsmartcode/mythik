import { DEFAULT_REVEAL_REDACTION, redactRevealValue } from './redaction.js';
import type { RevealEventKind, RevealEventSummary, RevealRedactionPolicy } from './types.js';

export interface RevealRecorderConfig {
  maxEvents?: number;
  redaction?: RevealRedactionPolicy;
  now?: () => string;
  id?: () => string;
}

export interface RevealRecordInput {
  kind: RevealEventKind;
  label: string;
  status?: RevealEventSummary['status'];
  details?: Record<string, unknown>;
}

export interface RevealRecorder {
  record: (event: RevealRecordInput) => RevealEventSummary;
  snapshot: () => RevealEventSummary[];
  clear: () => void;
}

export function createRevealRecorder(config: RevealRecorderConfig = {}): RevealRecorder {
  const maxEvents = Math.max(1, config.maxEvents ?? 100);
  const redaction = config.redaction ?? DEFAULT_REVEAL_REDACTION;
  const now = config.now ?? (() => new Date().toISOString());
  const id = config.id ?? (() => `reveal-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const events: RevealEventSummary[] = [];

  return {
    record(input) {
      const event: RevealEventSummary = {
        id: id(),
        at: now(),
        kind: input.kind,
        label: input.label,
        ...(input.status ? { status: input.status } : {}),
        ...(input.details ? { details: redactRevealValue(input.details, redaction) as Record<string, unknown> } : {}),
      };
      events.push(event);
      while (events.length > maxEvents) events.shift();
      return event;
    },
    snapshot() {
      return events.map((event) => JSON.parse(JSON.stringify(event)) as RevealEventSummary);
    },
    clear() {
      events.length = 0;
    },
  };
}
