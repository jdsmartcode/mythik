import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createSpecEngine } from 'mythik';
import type { SpecStore } from 'mythik';
import { writeAgentAdapterFiles } from '../agent/adapter-writer.js';
import { renderAgentContextJson, renderAgentContextMarkdown } from '../agent/context-renderer.js';
import { summarizeDocument } from '../agent/document-summary.js';
import type { AgentContextDocument, AgentContextModel, AgentTarget } from '../agent/types.js';
import type { CommandResult } from './manifest.js';

export interface AgentContextCommandOptions {
  store?: SpecStore;
  spec?: string;
  app?: string;
  api?: string[];
  fromFile?: string;
  includeScreens?: boolean;
  target?: AgentTarget;
  format?: 'markdown' | 'json';
  out?: string;
}

export interface AgentInitCommandOptions {
  cwd: string;
  target: 'codex' | 'claude' | 'all';
  dryRun?: boolean;
  json?: boolean;
}

async function loadFromFile(file: string): Promise<unknown> {
  return JSON.parse((await readFile(file, 'utf-8')).trim());
}

async function documentEntry(store: SpecStore, id: string): Promise<AgentContextDocument> {
  const doc = await store.load(id);
  let manifest: string | undefined;
  try {
    manifest = await createSpecEngine({ store }).getManifest(id);
  } catch {
    manifest = undefined;
  }
  return { inspection: summarizeDocument(id, doc), manifest };
}

export async function runAgentContextCommand(options: AgentContextCommandOptions): Promise<CommandResult> {
  const target = options.target ?? 'generic';
  const format = options.format ?? 'markdown';
  const documents: AgentContextDocument[] = [];
  const notes: string[] = [];
  let source = 'unknown';

  if (options.fromFile) {
    const doc = await loadFromFile(options.fromFile);
    documents.push({ inspection: summarizeDocument(options.fromFile, doc) });
    source = `file:${options.fromFile}`;
  } else {
    if (!options.store) throw new Error('Agent context requires a store unless --from-file is used.');

    if (options.spec) {
      documents.push(await documentEntry(options.store, options.spec));
      source = `store:${options.spec}`;
    }

    if (options.app) {
      const appEntry = await documentEntry(options.store, options.app);
      documents.push(appEntry);
      source = `store:${options.app}`;
      const screenIds = appEntry.inspection.screenIds;
      if (options.includeScreens) {
        for (const screenId of screenIds) documents.push(await documentEntry(options.store, screenId));
      } else if (screenIds.length > 0) {
        notes.push(`Screen-level context was not loaded. Re-run with --include-screens to load: ${screenIds.join(', ')}`);
      }
    }

    for (const apiId of options.api ?? []) documents.push(await documentEntry(options.store, apiId));
  }

  const model: AgentContextModel = {
    generatedAt: new Date().toISOString(),
    source,
    target,
    includeScreens: options.includeScreens === true,
    documents,
    notes,
  };

  const output = format === 'json' ? renderAgentContextJson(model) : renderAgentContextMarkdown(model);
  if (options.out) {
    await mkdir(dirname(options.out), { recursive: true });
    await writeFile(options.out, output, 'utf-8');
  }
  return { exitCode: 0, output };
}

export async function runAgentInitCommand(options: AgentInitCommandOptions): Promise<CommandResult> {
  const result = await writeAgentAdapterFiles({
    cwd: options.cwd,
    target: options.target,
    dryRun: options.dryRun,
  });

  if (options.json) {
    return { exitCode: 0, output: JSON.stringify(result, null, 2) };
  }

  const files = (options.dryRun === true ? result.planned : result.written).map((file) => `  ${file}`).join('\n');
  return {
    exitCode: 0,
    output: [
      `${options.dryRun === true ? 'Would write' : 'Wrote'} Mythik agent files:`,
      files,
      '',
      agentProtocolBlock(options.target),
    ].join('\n'),
  };
}

function agentProtocolBlock(target: 'codex' | 'claude' | 'all'): string {
  const author = target === 'all' ? '<agent-name>' : target;
  const readFiles = target === 'all'
    ? ['  AGENTS.md', '  CLAUDE.md']
    : [target === 'codex' ? '  AGENTS.md' : '  CLAUDE.md'];

  return [
    'Mandatory Mythik Agent Protocol',
    '',
    'Existing stored specs are patched, not replaced.',
    '',
    'Required loop:',
    '  mythik manifest <spec-id>',
    '  mythik elements <spec-id> <target-ids> --toon',
    `  mythik patch <spec-id> --from-file patch.json --author ${author}`,
    '  mythik validate <spec-id>',
    '  verify with history, diff, or Reveal',
    '',
    'Read now:',
    ...readFiles,
    '  .mythik/agent/protocol.md',
    '',
    'Generate current project context when the store is configured:',
    '  mythik agent context --app <app-id> --include-screens --out .mythik/agent/context.md',
  ].join('\n');
}
