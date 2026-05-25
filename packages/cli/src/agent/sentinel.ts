export type SentinelCommand =
  | 'agent-init'
  | 'agent-context'
  | 'push'
  | 'push-bulk'
  | 'patch'
  | 'manifest'
  | 'elements'
  | 'validate';

export interface SentinelWarning {
  code: string;
  message: string;
  command?: string;
}

export interface SentinelState {
  projectRoot: string;
  firstSeenAt: string;
  lastSeenAt: string;
  agentInitSeen: boolean;
  agentContextSeen: boolean;
  commands: {
    push: number;
    pushReplaceIntent: number;
    pushBulk: number;
    pushBulkReplaceIntent: number;
    patch: number;
    manifest: number;
    elements: number;
    validate: number;
    agentInit: number;
    agentContext: number;
  };
  lastWarnings: Record<string, string>;
}

export interface SentinelEvent {
  command: SentinelCommand;
  now: Date;
  json: boolean;
  replace?: boolean;
  firstInvocation?: boolean;
  ci?: boolean;
  disabled?: boolean;
}

export interface SentinelEvaluation {
  next: SentinelState;
  warnings: SentinelWarning[];
}

export interface SentinelStore {
  read(projectRoot: string): Promise<SentinelState | null>;
  write(state: SentinelState): Promise<void>;
}

export interface RunSentinelOptions {
  store: SentinelStore;
  projectRoot: string;
  event: Omit<SentinelEvent, 'now' | 'disabled' | 'ci' | 'firstInvocation'>;
  now?: Date;
  env?: Record<string, string | undefined>;
}

export function createInitialSentinelState(projectRoot: string, now: Date): SentinelState {
  return {
    projectRoot,
    firstSeenAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
    agentInitSeen: false,
    agentContextSeen: false,
    commands: {
      push: 0,
      pushReplaceIntent: 0,
      pushBulk: 0,
      pushBulkReplaceIntent: 0,
      patch: 0,
      manifest: 0,
      elements: 0,
      validate: 0,
      agentInit: 0,
      agentContext: 0,
    },
    lastWarnings: {},
  };
}

export async function runSentinel(options: RunSentinelOptions): Promise<SentinelEvaluation> {
  const now = options.now ?? new Date();
  let existing: SentinelState | null = null;
  try {
    existing = await options.store.read(options.projectRoot);
  } catch {
    existing = null;
  }

  const state = existing ?? createInitialSentinelState(options.projectRoot, now);
  const result = evaluateSentinelEvent(state, {
    ...options.event,
    now,
    firstInvocation: existing === null,
    disabled: options.env?.MYTHIK_SENTINEL === 'off',
    ci: options.env?.CI === 'true',
  });

  try {
    await options.store.write(result.next);
  } catch {
    // Sentinel is advisory and best-effort. CLI commands must keep their real result.
  }

  return result;
}

export function evaluateSentinelEvent(state: SentinelState, event: SentinelEvent): SentinelEvaluation {
  const next: SentinelState = structuredClone(state);
  next.lastSeenAt = event.now.toISOString();
  increment(next, event);

  if (event.disabled === true) return { next, warnings: [] };

  const warnings: SentinelWarning[] = [];
  const humanSuppressed = event.ci === true && event.json !== true;

  if (event.firstInvocation === true && event.command !== 'agent-init' && !humanSuppressed) {
    warnings.push({
      code: 'MYTHIK_SENTINEL_FIRST_USE',
      command: event.command,
      message: 'Initialize project-local Mythik agent instructions with mythik agent init codex|claude|all.',
    });
  }

  const replacementCountAfter = next.commands.pushReplaceIntent + next.commands.pushBulkReplaceIntent;
  const patchCountAfter = next.commands.patch;
  const repeatedReplacement = (
    (replacementCountAfter >= 2 && patchCountAfter === 0)
    || (replacementCountAfter >= 3 && patchCountAfter < replacementCountAfter)
  );

  if (repeatedReplacement && shouldWarn(next, 'repeated-replacement', event.now) && !humanSuppressed) {
    warnings.push({
      code: 'MYTHIK_SENTINEL_REPEATED_REPLACEMENT',
      command: event.command,
      message: 'You are repeatedly replacing stored specs. For normal edits, use manifest -> elements -> patch -> validate.',
    });
    next.lastWarnings['repeated-replacement'] = event.now.toISOString();
  }

  if (
    event.command === 'push-bulk'
    && event.replace === true
    && replacementCountAfter > 1
    && !repeatedReplacement
    && shouldWarn(next, 'bulk-replacement', event.now)
    && !humanSuppressed
  ) {
    warnings.push({
      code: 'MYTHIK_SENTINEL_BULK_REPLACEMENT',
      command: event.command,
      message: 'Bulk replacement detected after an initial seed/import. For normal edits to existing specs, use mythik patch.',
    });
    next.lastWarnings['bulk-replacement'] = event.now.toISOString();
  }

  return { next, warnings };
}

function increment(state: SentinelState, event: SentinelEvent): void {
  if (event.command === 'push') {
    state.commands.push += 1;
    if (event.replace === true) state.commands.pushReplaceIntent += 1;
  } else if (event.command === 'push-bulk') {
    state.commands.pushBulk += 1;
    if (event.replace === true) state.commands.pushBulkReplaceIntent += 1;
  } else if (event.command === 'patch') {
    state.commands.patch += 1;
  } else if (event.command === 'manifest') {
    state.commands.manifest += 1;
  } else if (event.command === 'elements') {
    state.commands.elements += 1;
  } else if (event.command === 'validate') {
    state.commands.validate += 1;
  } else if (event.command === 'agent-init') {
    state.commands.agentInit += 1;
    state.agentInitSeen = true;
  } else if (event.command === 'agent-context') {
    state.commands.agentContext += 1;
    state.agentContextSeen = true;
  }
}

function shouldWarn(state: SentinelState, key: string, now: Date): boolean {
  const last = state.lastWarnings[key];
  if (!last) return true;
  const elapsedMs = now.getTime() - new Date(last).getTime();
  return elapsedMs > 10 * 60 * 1000;
}
