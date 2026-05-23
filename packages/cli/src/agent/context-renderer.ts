import type { AgentDocumentInspection } from 'mythik';
import type { AgentContextModel } from './types.js';

function bulletList(lines: string[], title: string, values: string[]): void {
  if (values.length === 0) return;
  lines.push(`- ${title}:`);
  for (const value of values.slice(0, 80)) lines.push(`  - ${value}`);
  if (values.length > 80) lines.push(`  - ... ${values.length - 80} more`);
}

function renderDocument(inspection: AgentDocumentInspection, manifest?: string): string {
  const { summary, inventory } = inspection;
  const lines: string[] = [];

  lines.push(`### ${summary.id} (${summary.type})`);
  if (summary.root) lines.push(`- Root: \`${summary.root}\``);
  if (summary.elementCount !== undefined) lines.push(`- Element count: ${summary.elementCount}`);

  if (summary.screens?.length) {
    lines.push('- Screens:');
    for (const screen of summary.screens) {
      lines.push(`  - ${screen.id}${screen.label ? ` (${screen.label})` : ''}`);
    }
  }

  if (summary.endpoints?.length) {
    lines.push('- Endpoints:');
    for (const endpoint of summary.endpoints) {
      lines.push(`  - ${endpoint.id}: ${endpoint.method} ${endpoint.path} (${endpoint.kind})`);
    }
  }

  if (summary.catalogs?.length) {
    lines.push('- Catalogs:');
    for (const catalog of summary.catalogs) lines.push(`  - ${catalog.id} (${catalog.kind})`);
  }

  if (summary.elements?.length) {
    lines.push('- Elements:');
    for (const element of summary.elements.slice(0, 80)) lines.push(`  - ${element.id} (${element.type})`);
    if (summary.elements.length > 80) lines.push(`  - ... ${summary.elements.length - 80} more elements`);
  }

  lines.push('- Runtime map:');
  bulletList(lines, 'Reader paths', inventory.readerPaths);
  bulletList(lines, 'Writer paths', inventory.writerPaths);
  bulletList(lines, 'Actions', inventory.actions);

  if (inventory.dataSources.length > 0) {
    lines.push('  - Data sources:');
    for (const source of inventory.dataSources) lines.push(`    - ${source.id}: ${source.method} ${source.url}`);
  }

  if (inventory.editorSessions.length > 0) {
    lines.push('  - Editor sessions:');
    for (const session of inventory.editorSessions) lines.push(`    - ${session.id}: ${session.paths.join(', ')}`);
  }

  bulletList(lines, 'Auth gates', inventory.authGates);
  bulletList(lines, 'Reserved writes', inventory.reservedWrites);

  if (manifest) {
    // SpecEngine manifests are structural only: ids, element types, and tree shape.
    // If manifests ever include prop values, route them through the same redaction
    // path used by Agent Context inventory before rendering them here.
    lines.push('');
    lines.push('```text');
    lines.push(manifest);
    lines.push('```');
  }

  return lines.join('\n');
}

export function renderAgentContextJson(model: AgentContextModel): string {
  return JSON.stringify(model, null, 2);
}

export function renderAgentContextMarkdown(model: AgentContextModel): string {
  const lines: string[] = [];

  lines.push('# Mythik Agent Context');
  lines.push('');
  lines.push(`Generated: ${model.generatedAt}`);
  lines.push(`Source: ${model.source}`);
  lines.push(`Target: ${model.target}`);
  lines.push('');
  lines.push('## Mandatory Mythik Agent Protocol');
  lines.push('');
  lines.push('For existing stored specs, do not use `pull -> edit full JSON -> push`.');
  lines.push('The required edit loop is `manifest -> elements -> patch -> validate -> verify`.');
  lines.push('');
  lines.push('Required loop:');
  lines.push('1. `mythik manifest <spec-id>`');
  lines.push('2. `mythik elements <spec-id> <target-ids>`');
  lines.push('3. create RFC 6902 patch file');
  lines.push('4. `mythik patch <spec-id> --from-file patch.json --author <agent-name>`');
  lines.push('5. `mythik validate <spec-id>`');
  lines.push('6. verify with `manifest`, `elements`, `history`, `diff`, or Reveal');
  lines.push('');
  lines.push('## Store Source Of Truth');
  lines.push('');
  lines.push('The active Mythik store is the source of truth for persisted specs.');
  lines.push('Local spec files are drafts, patches, snapshots, backups, fixtures, or migration inputs.');
  lines.push('Do not create local snapshots just to lint an existing stored spec.');
  lines.push('');
  lines.push('## Token Economy');
  lines.push('');
  lines.push('Use TOON when supported and useful for AI reads. TOON reduces context cost; it does not replace the patch protocol.');
  lines.push('For large element reads, prefer `mythik elements <spec-id> <target-ids> --toon` when the output remains clear.');
  lines.push('');
  lines.push('## Lint And Validation');
  lines.push('');
  lines.push('Validation checks the stored spec contract. Lint checks local draft specs, replacement files, import/migration folders, and consumer code.');
  lines.push('');
  lines.push('```bash');
  lines.push('mythik lint --from-file <new-spec-draft>.json');
  lines.push('mythik lint --from-file <replacement>.json');
  lines.push('mythik lint --from-dir <spec-folder>');
  lines.push('mythik lint --code-only');
  lines.push('mythik lint --code-dir <src>');
  lines.push('```');
  lines.push('');
  lines.push('Do not pretend `mythik lint <spec-id>` lints a remote stored spec unless the CLI implements store-backed lint-by-id.');
  lines.push('');
  lines.push('## Reveal');
  lines.push('');
  lines.push('If a running Mythik app is available, inspect it before guessing: `mythik reveal apps`, then `mythik reveal current|screen|element`.');
  lines.push('');
  lines.push('## Inventory');
  lines.push('');

  for (const document of model.documents) {
    lines.push(renderDocument(document.inspection, document.manifest));
    lines.push('');
  }

  if (model.notes.length > 0) {
    lines.push('## Notes');
    lines.push('');
    for (const note of model.notes) lines.push(`- ${note}`);
  }

  return lines.join('\n').trimEnd() + '\n';
}
