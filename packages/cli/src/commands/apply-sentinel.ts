import { createFilesystemSentinelStore, resolveSentinelProjectRoot } from '../agent/sentinel-file.js';
import { runSentinel, type SentinelCommand, type SentinelStore } from '../agent/sentinel.js';
import type { CommandResult } from './manifest.js';
import { withSentinelWarnings } from './sentinel-output.js';

export interface ApplySentinelEvent {
  command: SentinelCommand;
  json: boolean;
  machineReadable?: boolean;
  allowProtocolInjection?: boolean;
  replace?: boolean;
}

export interface ApplySentinelDeps {
  cwd?: () => string;
  env?: Record<string, string | undefined>;
  createStore?: () => SentinelStore;
  resolveProjectRoot?: (cwd: string) => Promise<string>;
}

export async function applySentinel(
  result: CommandResult,
  event: ApplySentinelEvent,
  deps: ApplySentinelDeps = {},
): Promise<CommandResult> {
  try {
    const cwd = deps.cwd?.() ?? process.cwd();
    const projectRoot = await (deps.resolveProjectRoot ?? resolveSentinelProjectRoot)(cwd);
    const store = deps.createStore?.() ?? createFilesystemSentinelStore();
    const evaluation = await runSentinel({
      store,
      projectRoot,
      event,
      env: deps.env ?? process.env,
    });

    return withSentinelWarnings(result, evaluation.warnings, {
      machineReadable: event.machineReadable === true || event.json === true,
      allowProtocolInjection: event.allowProtocolInjection === true,
    });
  } catch {
    return result;
  }
}
