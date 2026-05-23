import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const START = '<!-- mythik-agent-protocol:start -->';
const END = '<!-- mythik-agent-protocol:end -->';

export interface WriteAgentAdapterOptions {
  cwd: string;
  target: 'codex' | 'claude' | 'all';
  dryRun?: boolean;
}

export interface WriteAgentAdapterResult {
  written: string[];
  planned: string[];
}

function managedBlock(kind: 'codex' | 'claude'): string {
  const author = kind === 'claude' ? 'claude' : 'codex';
  return [
    START,
    '# Mythik Agent Instructions',
    '',
    'Read first:',
    '- .mythik/agent/context.md',
    '- .mythik/agent/protocol.md',
    '- .mythik/agent/commands.md',
    '- .mythik/agent/reveal.md',
    '- .mythik/agent/safety.md',
    '',
    'Mandatory:',
    `- Existing stored specs use manifest -> elements -> patch --from-file --author ${author} -> validate -> verify.`,
    '- The active Mythik store is the source of truth for persisted specs.',
    '- Do not use pull -> edit full JSON -> push for normal edits.',
    '- Use push only for new specs or explicit full replacement with --replace.',
    '- Use --toon for large element reads when it reduces context tokens.',
    `- Always pass --author ${author} for persisted writes.`,
    '- Run lint before first-pushing local drafts, before intentional replacement pushes, before bulk imports/migrations, and after relevant consumer-code changes.',
    '- Use Mythik Reveal before guessing about running-app behavior.',
    END,
  ].join('\n');
}

function sharedFile(name: string): string {
  if (name === 'protocol.md') {
    return [
      '# Mythik Agent Protocol',
      '',
      'Existing stored specs are patched, not replaced.',
      '',
      'Required loop:',
      '1. mythik manifest <spec-id>',
      '2. mythik elements <spec-id> <target-ids>',
      '3. create RFC 6902 patch file',
      '4. mythik patch <spec-id> --from-file patch.json --author <agent-name>',
      '5. mythik validate <spec-id>',
      '6. verify with manifest/elements/history/diff or Reveal',
      '',
      'Do not create local snapshots just to lint an existing stored spec.',
    ].join('\n') + '\n';
  }

  if (name === 'commands.md') {
    return [
      '# Mythik Commands',
      '',
      '- `mythik manifest <spec-id>`',
      '- `mythik elements <spec-id> <target-ids> --toon` when useful',
      '- `mythik patch <spec-id> --from-file patch.json --author <agent-name>`',
      '- `mythik validate <spec-id>`',
      '- `mythik lint --from-file <new-spec-draft>.json` before first push',
      '- `mythik lint --code-only` after relevant consumer-code changes',
    ].join('\n') + '\n';
  }

  if (name === 'reveal.md') {
    return [
      '# Mythik Reveal',
      '',
      'If a running Mythik app is available, inspect it before guessing.',
      '',
      '```bash',
      'mythik reveal apps',
      'mythik reveal current --app <name>',
      'mythik reveal screen <screen-id> --app <name>',
      'mythik reveal element <element-id> --app <name>',
      '```',
    ].join('\n') + '\n';
  }

  if (name === 'safety.md') {
    return [
      '# Mythik Agent Safety',
      '',
      '- Never write secrets into generated context.',
      '- Never call SpecStore.save() from application code.',
      '- Never use push to replace existing specs unless the user explicitly requested full replacement.',
    ].join('\n') + '\n';
  }

  return [
    '# Mythik Agent Context',
    '',
    'Regenerate with `mythik agent context --app <id> --include-screens --out .mythik/agent/context.md`.',
  ].join('\n') + '\n';
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf-8');
  } catch {
    return null;
  }
}

function upsertManagedBlock(existing: string | null, block: string): string {
  if (!existing) return block + '\n';
  const start = existing.indexOf(START);
  const end = existing.indexOf(END);
  if (start >= 0 && end > start) {
    return existing.slice(0, start) + block + existing.slice(end + END.length);
  }
  return existing.trimEnd() + '\n\n' + block + '\n';
}

export async function writeAgentAdapterFiles(options: WriteAgentAdapterOptions): Promise<WriteAgentAdapterResult> {
  const sharedNames = ['context.md', 'protocol.md', 'commands.md', 'reveal.md', 'safety.md'];
  const adapterNames = options.target === 'all'
    ? ['AGENTS.md', 'CLAUDE.md']
    : options.target === 'codex'
      ? ['AGENTS.md']
      : ['CLAUDE.md'];
  const planned: string[] = [];
  const written: string[] = [];

  for (const name of sharedNames) {
    const file = join(options.cwd, '.mythik', 'agent', name);
    planned.push(file);
    if (options.dryRun !== true) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, sharedFile(name), 'utf-8');
      written.push(file);
    }
  }

  for (const adapter of adapterNames) {
    const file = join(options.cwd, adapter);
    const kind = adapter === 'CLAUDE.md' ? 'claude' : 'codex';
    const next = upsertManagedBlock(await readOptional(file), managedBlock(kind));
    planned.push(file);
    if (options.dryRun !== true) {
      await writeFile(file, next, 'utf-8');
      written.push(file);
    }
  }

  return { planned, written };
}
