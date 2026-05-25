import type { SpecStore, ValidationError, VersionedSpecStore } from 'mythik';
import { getDocumentHandler, PRIMITIVE_PROP_SCHEMAS } from 'mythik';
import { formatSuccess, formatError, formatJson, formatWarning, colorizeManifest, formatSuggestedFixes } from '../output.js';
import { autoparse } from '../toon.js';
import type { CommandResult } from './manifest.js';
import { documentsEqual } from './document-fingerprint.js';
import { PROTOCOL_CODES, protocolError, protocolMetadata, validateResolvedWriteProtocol, validateWriteProtocol } from './protocol.js';

export interface PushOptions {
  store: SpecStore;
  json: boolean;
  force: boolean;
  replace?: boolean;
  author?: string;
  description?: string;
  allowUnversioned?: boolean;
}

export interface PushResult {
  success: boolean;
  manifest: string;
  errors?: ValidationError[];
  warnings?: ValidationError[];
  elementCount: number;
  created: boolean;
  skipped: boolean;
  skipReason?: 'no-diff';
}

export async function runPush(screenId: string, input: string, options: PushOptions): Promise<CommandResult> {
  let doc: unknown;
  try {
    doc = autoparse(input);
  } catch {
    const message = 'Invalid spec input — must be valid JSON or TOON';
    if (options.json) {
      return { output: formatJson({ error: message }), exitCode: 1 };
    }
    return { output: formatError({ what: 'Parse error', why: message }), exitCode: 1 };
  }

  let handler;
  try {
    handler = getDocumentHandler(doc);
  } catch {
    const message = 'Unknown document type. Expected screen spec (root + elements) or app spec (type: "app").';
    if (options.json) {
      return { output: formatJson({ error: message }), exitCode: 1 };
    }
    return { output: formatError({ what: 'Invalid document', why: message }), exitCode: 1 };
  }

  let exists = false;
  try {
    const screens = await options.store.list();
    exists = screens.includes(screenId);
  } catch { /* treat as new */ }

  const validation = handler.validate(doc, { propSchemas: PRIMITIVE_PROP_SCHEMAS });
  const elementCount = handler.countElements(doc);
  let manifest = '';
  try { manifest = handler.generateManifest(doc); } catch { /* best effort */ }
  const hasErrors = !validation.valid;
  const writeProtocolError = validateWriteProtocol(
    options,
    options.json,
    `mythik push ${screenId} --from-file <spec-file> --author <agent-name>`,
  );
  if (writeProtocolError) return writeProtocolError;

  const isVersioned = 'saveVersion' in options.store && typeof (options.store as VersionedSpecStore).saveVersion === 'function';
  const versionProtocolError = validateResolvedWriteProtocol(options, options.json, isVersioned);
  if (versionProtocolError) return versionProtocolError;

  if (exists && options.replace !== true) {
    return protocolError(
      PROTOCOL_CODES.PUSH_REPLACE_REQUIRED,
      `Spec "${screenId}" already exists`,
      options.json,
      [
        'For normal edits use:',
        `  mythik manifest ${screenId}`,
        `  mythik elements ${screenId} <target-ids>`,
        `  mythik patch ${screenId} --from-file patch.json --author <agent-name>`,
        '',
        'If you intentionally want full replacement:',
        `  mythik push ${screenId} --from-file <spec-file> --replace --author <agent-name>`,
      ].join('\n'),
    );
  }

  // Existing + invalid + no force → reject
  if (hasErrors && exists && !options.force) {
    const result = {
      success: false, manifest, errors: validation.errors, elementCount, created: false,
    };

    if (options.json) {
      return { output: formatJson(result), exitCode: 1 };
    }

    return {
      output: formatError({
        what: `Rejected — "${screenId}" has ${validation.errors.length} validation error${validation.errors.length !== 1 ? 's' : ''}`,
        why: formatSuggestedFixes(validation.errors, screenId),
        fix: 'Fix the errors and re-push, or use --force to overwrite',
      }),
      exitCode: 1,
    };
  }

  // Save — use versioned save if store supports it and author is provided
  let existingDoc: unknown | undefined;
  if (exists) {
    try {
      existingDoc = await options.store.load(screenId);
    } catch {
      existingDoc = undefined;
    }
  }

  if (exists && options.replace === true && existingDoc !== undefined) {
    try {
      const existingHandler = getDocumentHandler(existingDoc);
      if (existingHandler.type === handler.type && documentsEqual(existingDoc, doc)) {
        const result: PushResult & ReturnType<typeof protocolMetadata> = {
          success: true,
          manifest,
          elementCount,
          created: false,
          skipped: true,
          skipReason: 'no-diff',
          ...protocolMetadata('push', options, isVersioned && Boolean(options.author)),
          ...(validation.warnings?.length ? { warnings: validation.warnings } : {}),
        };

        if (options.json) {
          return { output: formatJson(result), exitCode: 0 };
        }

        return { output: formatSuccess(`Skipped "${screenId}" - no changes detected.`), exitCode: 0 };
      }
    } catch {
      // No-diff detection is best-effort. Fall through to the normal write path.
    }
  }

  if (isVersioned && options.author) {
    await (options.store as VersionedSpecStore).saveVersion(screenId, doc, {
      author: options.author,
      source: 'push',
      description: options.description,
    });
  } else {
    await options.store.save(screenId, doc);
  }
  const created = !exists;
  const replacementWarning = exists && options.replace === true
    ? [{
        code: 'MYTHIK_AGENT_FULL_REPLACEMENT',
        message: 'Full replacement completed. For normal edits to existing specs, use mythik patch.',
      }]
    : undefined;

  const result: PushResult & ReturnType<typeof protocolMetadata> = {
    success: true, manifest, elementCount, created, skipped: false,
    ...protocolMetadata('push', options, isVersioned && Boolean(options.author), {
      ...(exists && options.replace === true
        ? { replacement: { kind: 'full', existing: true, bulk: false } as const }
        : {}),
      ...(replacementWarning ? { warnings: replacementWarning } : {}),
    }),
    ...(hasErrors ? { errors: validation.errors } : {}),
    ...(validation.warnings?.length ? { warnings: validation.warnings } : {}),
  };

  if (options.json) {
    return { output: formatJson(result), exitCode: 0 };
  }

  if (hasErrors) {
    return {
      output: [
        formatWarning(`Saved "${screenId}" with ${validation.errors.length} validation error${validation.errors.length !== 1 ? 's' : ''} (${elementCount} elements, ${created ? 'new' : 'overwritten'})`),
        '',
        formatSuggestedFixes(validation.errors, screenId),
      ].join('\n'),
      exitCode: 0,
    };
  }

  const warningLines = validation.warnings?.length
    ? [formatWarning(`${validation.warnings.length} prop warning${validation.warnings.length !== 1 ? 's' : ''}:`), formatSuggestedFixes(validation.warnings, screenId), '']
    : [];
  const replacementLines = exists && options.replace === true
    ? ['', formatWarning('Protocol note: full replacement completed. For normal edits to existing specs, use mythik patch.')]
    : [];

  return {
    output: [
      formatSuccess(`Saved "${screenId}" (${elementCount} elements, ${created ? 'new' : 'overwritten'})`),
      '',
      ...warningLines,
      ...replacementLines,
      colorizeManifest(manifest),
    ].join('\n'),
    exitCode: 0,
  };
}
