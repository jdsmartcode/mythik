import { formatJson, formatWarning } from '../output.js';
import type { SentinelWarning } from '../agent/sentinel.js';
import type { CommandResult } from './manifest.js';

export interface SentinelOutputOptions {
  machineReadable: boolean;
  allowProtocolInjection: boolean;
}

export function withSentinelWarnings(
  result: CommandResult,
  warnings: SentinelWarning[],
  options: SentinelOutputOptions,
): CommandResult {
  if (warnings.length === 0) return result;

  if (options.machineReadable) {
    if (!options.allowProtocolInjection) return result;
    return injectProtocolWarnings(result, warnings);
  }

  return {
    ...result,
    output: [
      formatWarning('Mythik Sentinel'),
      ...warnings.map((warning) => `  ${warning.message}`),
      '',
      result.output,
    ].join('\n'),
  };
}

function injectProtocolWarnings(result: CommandResult, warnings: SentinelWarning[]): CommandResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.output);
  } catch {
    return result;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return result;
  const record = parsed as Record<string, unknown>;
  const protocol = (
    record.protocol && typeof record.protocol === 'object' && !Array.isArray(record.protocol)
  )
    ? record.protocol as Record<string, unknown>
    : {};
  const existingWarnings = Array.isArray(protocol.warnings) ? protocol.warnings : [];
  return {
    ...result,
    output: formatJson({
      ...record,
      protocol: {
        ...protocol,
        warnings: [...existingWarnings, ...warnings],
      },
    }),
  };
}
