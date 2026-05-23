import { formatError, formatJson } from '../output.js';
import type { CommandResult } from './manifest.js';

export const PROTOCOL_CODES = {
  PUSH_REPLACE_REQUIRED: 'MYTHIK_AGENT_PUSH_REPLACE_REQUIRED',
  AUTHOR_REQUIRED: 'MYTHIK_AGENT_AUTHOR_REQUIRED',
  VERSIONING_REQUIRED: 'MYTHIK_AGENT_VERSIONING_REQUIRED',
  UNVERSIONED_NOT_ALLOWED: 'MYTHIK_AGENT_UNVERSIONED_NOT_ALLOWED',
  FLAG_CONFLICT: 'MYTHIK_AGENT_PROTOCOL_FLAG_CONFLICT',
} as const;

export interface AgentProtocolOptions {
  author?: string;
  allowUnversioned?: boolean;
}

export interface AgentProtocolMetadata {
  protocol: {
    mode: 'strict';
    operation: 'push' | 'patch';
    versioned: boolean;
    author?: string;
    allowUnversioned: boolean;
  };
}

export function protocolMetadata(
  operation: 'push' | 'patch',
  options: AgentProtocolOptions,
  versioned: boolean,
): AgentProtocolMetadata {
  return {
    protocol: {
      mode: 'strict',
      operation,
      versioned,
      ...(options.author ? { author: options.author } : {}),
      allowUnversioned: options.allowUnversioned === true,
    },
  };
}

export function protocolError(
  code: string,
  message: string,
  json: boolean,
  fix: string,
): CommandResult {
  if (json) {
    return {
      output: formatJson({
        error: {
          code,
          message,
          fix,
        },
      }),
      exitCode: 1,
    };
  }

  return {
    output: formatError({
      what: message,
      why: `Protocol code: ${code}`,
      fix,
    }),
    exitCode: 1,
  };
}

export function validateWriteProtocol(
  options: AgentProtocolOptions,
  json: boolean,
  commandExample: string,
): CommandResult | null {
  if (options.author && options.allowUnversioned === true) {
    return protocolError(
      PROTOCOL_CODES.FLAG_CONFLICT,
      '--author and --allow-unversioned cannot be used together',
      json,
      'Use --author for versioned writes, or --allow-unversioned only when the project intentionally has no versioned store.',
    );
  }

  if (!options.author && options.allowUnversioned !== true) {
    return protocolError(
      PROTOCOL_CODES.AUTHOR_REQUIRED,
      'Missing --author',
      json,
      `${commandExample} --author <agent-name>\n\nIf this project intentionally uses an unversioned store, rerun with --allow-unversioned.`,
    );
  }

  return null;
}

export function validateResolvedWriteProtocol(
  options: AgentProtocolOptions,
  json: boolean,
  isVersioned: boolean,
): CommandResult | null {
  if (options.author && !isVersioned && options.allowUnversioned !== true) {
    return protocolError(
      PROTOCOL_CODES.VERSIONING_REQUIRED,
      'Versioned write requested but the active store is not versioned',
      json,
      [
        'Configure a VersionedSpecStore for this project before using --author.',
        'If this project intentionally uses an unversioned store, rerun without --author and with --allow-unversioned.',
      ].join('\n'),
    );
  }

  return null;
}
