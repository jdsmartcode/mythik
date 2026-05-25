#!/usr/bin/env node

import { Command } from 'commander';
import { loadConfig, withStoreTableOverride } from './config.js';
import { resolveStore } from './stores/resolver.js';
import { runManifest } from './commands/manifest.js';
import { runElements } from './commands/elements.js';
import { runPatch, parsePatchInput } from './commands/patch.js';
import { runValidate } from './commands/validate.js';
import { runInit } from './commands/init.js';
import { runInitStore } from './commands/init-store.js';
import { runPull } from './commands/pull.js';
import { runPush } from './commands/push.js';
import { runDelete } from './commands/delete.js';
import { runContractCommand } from './commands/contract.js';
import { resolveVersionedStore } from './stores/resolver.js';
import { runHistory } from './commands/history.js';
import { runDiff } from './commands/diff.js';
import { runEnvs } from './commands/envs.js';
import { runRollbackCommand } from './commands/rollback.js';
import { runPromoteCommand } from './commands/promote.js';
import { runTokensResolve } from './commands/tokens.js';
import { runLintCommand } from './commands/lint.js';
import { runDocsCommand } from './commands/docs.js';
import { runRevealCommand } from './commands/reveal.js';
import { resolveInput } from './input-resolver.js';
import { runPushBulk } from './commands/push-bulk.js';
import { runAgentContextCommand, runAgentInitCommand } from './commands/agent.js';
import { applySentinel } from './commands/apply-sentinel.js';

const program = new Command();
const STORE_HELP = 'Store type (supabase, sqlserver, postgres, mysql, sqlite, file, memory)';

program
  .name('mythik')
  .description('Mythik CLI — manage specs via SpecEngine')
  .version('0.2.1');

program
  .command('manifest <screen>')
  .description('Show structural tree of a screen spec')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const store = resolveStore(config);
      const result = await applySentinel(
        await runManifest(screen, { store, json: opts.json }),
        {
          command: 'manifest',
          json: opts.json === true,
          machineReadable: opts.json === true,
          allowProtocolInjection: opts.json === true,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('elements <screen> <ids>')
  .description('Show details of specific elements by ID (comma-separated)')
  .option('--json', 'Output as JSON', false)
  .option('--toon', 'Output in TOON format (token-efficient)', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string, ids: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const store = resolveStore(config);
      const elementIds = ids.split(',').map(s => s.trim());
      const result = await applySentinel(
        await runElements(screen, elementIds, { store, json: opts.json, toon: opts.toon }),
        {
          command: 'elements',
          json: opts.json === true,
          machineReadable: opts.json === true || opts.toon === true,
          allowProtocolInjection: opts.json === true && opts.toon !== true,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('patch <screen> [patches]')
  .description('Apply RFC 6902 JSON patches to a screen spec (from argument, stdin, or --from-file)')
  .option('--json', 'Output as JSON', false)
  .option('--toon', 'Output in TOON format (token-efficient)', false)
  .option('--author <name>', 'Author name for version history')
  .option('--description <text>', 'Description for version history')
  .option('--from-file <path>', 'Read patches from file (use "-" for stdin)')
  .option('--allow-unversioned', 'Allow persisted write without version history', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string, patchesArg: string | undefined, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      let store: import('mythik').SpecStore;
      if (opts.author && opts.allowUnversioned !== true) {
        const { store: vStore } = resolveVersionedStore(config);
        store = vStore;
      } else {
        store = resolveStore(config);
      }

      const input = await resolveInput({
        fromFile: opts.fromFile,
        positional: patchesArg,
        stdin: process.stdin,
        stdinIsTTY: process.stdin.isTTY === true,
      });

      const patches = parsePatchInput(input);
      const result = await applySentinel(
        await runPatch(screen, patches, {
          store,
          json: opts.json,
          toon: opts.toon,
          author: opts.author,
          description: opts.description,
          allowUnversioned: opts.allowUnversioned === true,
        }),
        {
          command: 'patch',
          json: opts.json === true,
          machineReadable: opts.json === true || opts.toon === true,
          allowProtocolInjection: opts.json === true && opts.toon !== true,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('validate <screen>')
  .description('Validate a screen spec for errors')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const store = resolveStore(config);
      const result = await applySentinel(
        await runValidate(screen, { store, json: opts.json }),
        {
          command: 'validate',
          json: opts.json === true,
          machineReadable: opts.json === true,
          allowProtocolInjection: opts.json === true,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('init')
  .description('Initialize Mythik CLI configuration')
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (opts) => {
    try {
      const result = await runInit(opts, process.cwd());
      if (result.output) {
        process.stdout.write(result.output + '\n');
      }
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('init-store')
  .description('Initialize Mythik-managed SQL store tables')
  .requiredOption('--dialect <dialect>', 'SQL dialect (sqlserver, postgres, mysql, sqlite)')
  .option('--target <file>', 'SQLite database file target')
  .option('--url <url>', 'Database URL for PostgreSQL, MySQL, or SQL Server')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL Server user')
  .option('--password <password>', 'SQL Server password')
  .option('--port <port>', 'SQL Server port')
  .option('--encrypt <value>', 'SQL Server encrypt option (true or false)')
  .option('--trust-server-certificate', 'Trust SQL Server self-signed certificates')
  .option('--dry-run', 'Print canonical DDL without connecting', false)
  .action(async (opts) => {
    try {
      const result = await runInitStore({
        dialect: opts.dialect,
        target: opts.target,
        url: opts.url,
        server: opts.server,
        database: opts.database,
        user: opts.user,
        password: opts.password,
        port: opts.port,
        encrypt: opts.encrypt,
        trustServerCertificate: opts.trustServerCertificate === true,
        dryRun: opts.dryRun === true,
      });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('push [screen]')
  .description('Create or replace screen spec(s) from stdin, --from-file, or --from-dir')
  .option('--json', 'Output as JSON', false)
  .option('--force', 'Overwrite existing screen even with validation errors', false)
  .option('--replace', 'Replace an existing spec intentionally', false)
  .option('--author <name>', 'Author name for version history')
  .option('--description <text>', 'Description for version history')
  .option('--from-file <path>', 'Read spec from file (use "-" for stdin)')
  .option('--from-dir <folder>', 'Push every *.json file in <folder> (filename stem = spec id)')
  .option('--allow-unversioned', 'Allow persisted write without version history', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string | undefined, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      let store: import('mythik').SpecStore;
      if (opts.author && opts.allowUnversioned !== true) {
        const { store: vStore } = resolveVersionedStore(config);
        store = vStore;
      } else {
        store = resolveStore(config);
      }

      // Dispatch: bulk path
      if (opts.fromDir) {
        if (screen !== undefined) {
          console.error('Cannot pass <screen> argument with --from-dir. Use one or the other.');
          process.exit(1);
        }
        if (opts.fromFile !== undefined) {
          console.error('Cannot pass --from-file with --from-dir. Use one or the other.');
          process.exit(1);
        }
        const bulkResult = await applySentinel(
          await runPushBulk(opts.fromDir, {
            store,
            json: opts.json,
            force: opts.force,
            replace: opts.replace === true,
            author: opts.author,
            description: opts.description,
            allowUnversioned: opts.allowUnversioned === true,
          }),
          {
            command: 'push-bulk',
            json: opts.json === true,
            machineReadable: opts.json === true,
            allowProtocolInjection: opts.json === true,
            replace: opts.replace === true,
          },
        );
        process.stdout.write(bulkResult.output + '\n');
        process.exit(bulkResult.exitCode);
      }

      // Dispatch: single-spec path
      if (screen === undefined) {
        console.error('Missing required argument: <screen>. (Use --from-dir for bulk push.)');
        process.exit(1);
      }

      const input = await resolveInput({
        fromFile: opts.fromFile,
        stdin: process.stdin,
        stdinIsTTY: process.stdin.isTTY === true,
      });

      const result = await applySentinel(
        await runPush(screen, input, {
          store,
          json: opts.json,
          force: opts.force,
          replace: opts.replace === true,
          author: opts.author,
          description: opts.description,
          allowUnversioned: opts.allowUnversioned === true,
        }),
        {
          command: 'push',
          json: opts.json === true,
          machineReadable: opts.json === true,
          allowProtocolInjection: opts.json === true,
          replace: opts.replace === true,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('pull <screen>')
  .description('Export a full screen spec to stdout')
  .option('--json', 'Wrap output in JSON object', false)
  .option('--toon', 'Output in TOON format', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const store = resolveStore(config);
      const result = await runPull(screen, { store, json: opts.json, toon: opts.toon });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('delete <screen>')
  .description('Delete a screen spec from the store')
  .option('--confirm', 'Actually delete (without this flag, preview only)', false)
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (screen: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const store = resolveStore(config);
      const result = await runDelete(screen, { store, json: opts.json, confirm: opts.confirm });
      process.stdout.write(result.output + '\n');
      if (opts.confirm && result.exitCode === 0 && !opts.json) {
        process.stderr.write(`Deleted "${screen}"\n`);
      }
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('contract')
  .description('Cross-validate frontend specs against backend api-specs')
  .requiredOption('--app <id>', 'App spec ID')
  .requiredOption('--api <ids>', 'Api spec ID(s), comma-separated')
  .option('--base-url <url>', 'Base URL to strip from fetch URLs')
  .option('--api-table <table>', 'Table name for api-specs (when stored separately)')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--url <url>', 'Supabase URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const store = resolveStore(config);
      const apiIds = (opts.api as string).split(',').map((s: string) => s.trim());

      // If --api-table is provided, create a separate store for api-specs
      let apiStore: import('mythik').SpecStore | undefined;
      if (opts.apiTable) {
        apiStore = resolveStore(withStoreTableOverride(config, opts.apiTable));
      }

      const result = await runContractCommand({
        store,
        apiStore,
        appId: opts.app,
        apiIds,
        baseUrl: opts.baseUrl,
        json: opts.json,
      });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

// --- Versioning commands ---

program
  .command('history <specId>')
  .description('Show version history for a spec')
  .option('--limit <n>', 'Limit number of versions shown', parseInt)
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--versions-table <name>', 'SQL version history table name')
  .option('--environments-table <name>', 'SQL environment pointer table name')
  .option('--snapshot-interval <n>', 'SQL version snapshot interval')
  .option('--url <url>', 'Database URL')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--filename <file>', 'SQLite database file')
  .action(async (specId: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const { store, envStore } = resolveVersionedStore(config);
      const result = await runHistory(specId, { store, envStore, json: opts.json, limit: opts.limit });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('diff <specId> <from> [to]')
  .description('Show structural diff between two versions or environments')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--versions-table <name>', 'SQL version history table name')
  .option('--environments-table <name>', 'SQL environment pointer table name')
  .option('--snapshot-interval <n>', 'SQL version snapshot interval')
  .option('--url <url>', 'Database URL')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--filename <file>', 'SQLite database file')
  .action(async (specId: string, from: string, to: string | undefined, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const { store, envStore } = resolveVersionedStore(config);
      const result = await runDiff(specId, { store, envStore, from, to, json: opts.json });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('envs <specId>')
  .description('List or set environment pointers for a spec')
  .option('--set <env=version>', 'Set environment pointer (e.g., --set dev=12)')
  .option('--author <name>', 'Author for set operation')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--versions-table <name>', 'SQL version history table name')
  .option('--environments-table <name>', 'SQL environment pointer table name')
  .option('--snapshot-interval <n>', 'SQL version snapshot interval')
  .option('--url <url>', 'Database URL')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--filename <file>', 'SQLite database file')
  .action(async (specId: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const { store, envStore } = resolveVersionedStore(config);
      const result = await runEnvs(specId, { store, envStore, json: opts.json, set: opts.set, author: opts.author });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('rollback <specId>')
  .description('Rollback a spec to a previous version')
  .requiredOption('--to <version>', 'Target version number', parseInt)
  .option('--confirm', 'Execute rollback (without this, preview only)', false)
  .option('--author <name>', 'Author name', 'system')
  .option('--description <text>', 'Description for the rollback version')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--versions-table <name>', 'SQL version history table name')
  .option('--environments-table <name>', 'SQL environment pointer table name')
  .option('--snapshot-interval <n>', 'SQL version snapshot interval')
  .option('--url <url>', 'Database URL')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--filename <file>', 'SQLite database file')
  .action(async (specId: string, opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const { store, envStore } = resolveVersionedStore(config);
      const result = await runRollbackCommand(specId, {
        store, envStore, toVersion: opts.to, confirm: opts.confirm, json: opts.json, author: opts.author, description: opts.description,
      });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('promote [specIds...]')
  .description('Promote specs between environments with validation gate')
  .requiredOption('--from <env>', 'Source environment')
  .requiredOption('--to <env>', 'Destination environment')
  .option('--app <id>', 'Promote entire app (all screens)')
  .option('--api <ids>', 'Api spec ID(s) for contract validation, comma-separated')
  .option('--confirm', 'Execute promotion (without this, preview only)', false)
  .option('--author <name>', 'Author name', 'system')
  .option('--json', 'Output as JSON', false)
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override (e.g., api_specs)')
  .option('--versions-table <name>', 'SQL version history table name')
  .option('--environments-table <name>', 'SQL environment pointer table name')
  .option('--snapshot-interval <n>', 'SQL version snapshot interval')
  .option('--url <url>', 'Database URL')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL Server database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--filename <file>', 'SQLite database file')
  .action(async (specIds: string[], opts) => {
    try {
      const config = loadConfig({ flags: opts });
      const { store, envStore } = resolveVersionedStore(config);

      let ids: string[] = specIds ?? [];
      if (opts.app) {
        const appDoc = await store.load(opts.app);
        if (appDoc && typeof appDoc === 'object') {
          const app = appDoc as Record<string, unknown>;
          const screens = app.screens as Record<string, unknown> | undefined;
          if (screens) ids = [opts.app, ...Object.keys(screens)];
        }
      }

      if (ids.length === 0) {
        console.error('No specs to promote. Provide spec IDs or use --app <id>');
        process.exit(1);
      }

      const apiIds = opts.api ? (opts.api as string).split(',').map((s: string) => s.trim()) : undefined;

      const result = await runPromoteCommand({
        store, envStore, specIds: ids, fromEnv: opts.from, toEnv: opts.to,
        apiIds, confirm: opts.confirm, json: opts.json, author: opts.author,
      });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('tokens')
  .description('Resolve deep design tokens from DNA seed or explicit values')
  .option('--dna <json>', 'DNA seed as JSON (e.g., \'{"primary":"#0D9488","roundness":0.7}\')')
  .option('--tokens <json>', 'Full tokens object as JSON')
  .option('--json', 'Output as JSON', false)
  .action(async (opts) => {
    try {
      const result = await runTokensResolve({ dna: opts.dna, tokens: opts.tokens, json: opts.json });
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('docs <action> [target]')
  .description('Locate or copy bundled Mythik AI documentation (actions: path, copy)')
  .option('--json', 'Output as JSON', false)
  .option('--force', 'Replace target directory when using docs copy', false)
  .action(async (action: string, target: string | undefined, opts) => {
    const result = await runDocsCommand({
      action,
      target,
      json: opts.json === true,
      force: opts.force === true,
    });
    process.stdout.write(result.output + '\n');
    process.exit(result.exitCode);
  });

const reveal = program
  .command('reveal')
  .description('Inspect live Mythik runtime context through a local Reveal Bridge');

reveal.command('start')
  .description('Start the local Reveal Bridge')
  .option('--port <port>', 'Bridge port', (value) => Number(value))
  .option('--token <token>', 'Bridge token')
  .action(async (opts) => {
    try {
      await runRevealCommand({ action: 'start', port: opts.port, token: opts.token });
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

reveal.command('stop')
  .description('Stop the local Reveal Bridge recorded in the session file')
  .action(async () => {
    try {
      const result = await runRevealCommand({ action: 'stop' });
      process.stdout.write(result.output + '\n');
      process.exitCode = result.exitCode;
    } catch (err) {
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  });

reveal.command('apps')
  .description('List apps connected to the Reveal Bridge')
  .option('--bridge-url <url>')
  .option('--token <token>')
  .option('--json', 'Output JSON', false)
  .action(async (opts) => {
    try {
      const result = await runRevealCommand({ action: 'apps', bridgeUrl: opts.bridgeUrl, token: opts.token, json: opts.json });
      process.stdout.write(result.output + '\n');
      process.exitCode = result.exitCode;
    } catch (err) {
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  });

reveal.command('current')
  .description('Request context for the current screen from a connected app')
  .option('--bridge-url <url>')
  .option('--token <token>')
  .option('--app <app>', 'App name or session id')
  .option('--session-id <sessionId>')
  .action(async (opts) => {
    try {
      const result = await runRevealCommand({ action: 'current', bridgeUrl: opts.bridgeUrl, token: opts.token, app: opts.app, sessionId: opts.sessionId, json: true });
      process.stdout.write(result.output + '\n');
      process.exitCode = result.exitCode;
    } catch (err) {
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  });

reveal.command('context')
  .description('Request full Reveal context from a connected app')
  .option('--bridge-url <url>')
  .option('--token <token>')
  .option('--app <app>', 'App name or session id')
  .option('--session-id <sessionId>')
  .action(async (opts) => {
    try {
      const result = await runRevealCommand({ action: 'context', bridgeUrl: opts.bridgeUrl, token: opts.token, app: opts.app, sessionId: opts.sessionId, json: true });
      process.stdout.write(result.output + '\n');
      process.exitCode = result.exitCode;
    } catch (err) {
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  });

reveal.command('screen <screenId>')
  .description('Request Reveal context scoped to one screen')
  .option('--bridge-url <url>')
  .option('--token <token>')
  .option('--app <app>', 'App name or session id')
  .option('--session-id <sessionId>')
  .action(async (screenId: string, opts) => {
    try {
      const result = await runRevealCommand({ action: 'screen', screenId, bridgeUrl: opts.bridgeUrl, token: opts.token, app: opts.app, sessionId: opts.sessionId });
      process.stdout.write(result.output + '\n');
      process.exitCode = result.exitCode;
    } catch (err) {
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  });

reveal.command('element <elementId>')
  .description('Request Reveal context scoped to one element')
  .option('--screen-id <screenId>')
  .option('--bridge-url <url>')
  .option('--token <token>')
  .option('--app <app>', 'App name or session id')
  .option('--session-id <sessionId>')
  .action(async (elementId: string, opts) => {
    try {
      const result = await runRevealCommand({ action: 'element', elementId, screenId: opts.screenId, bridgeUrl: opts.bridgeUrl, token: opts.token, app: opts.app, sessionId: opts.sessionId });
      process.stdout.write(result.output + '\n');
      process.exitCode = result.exitCode;
    } catch (err) {
      console.error((err as Error).message);
      process.exitCode = 1;
    }
  });

const agent = program
  .command('agent')
  .description('Generate and install Mythik AI agent context');

agent.command('context')
  .description('Generate Mythik Agent Context')
  .option('--spec <id>', 'Stored screen/app/api spec id')
  .option('--app <id>', 'Stored AppSpec id')
  .option('--api <ids>', 'Comma-separated ApiSpec ids')
  .option('--from-file <path>', 'Read a local screen/app/api document')
  .option('--include-screens', 'Include AppSpec referenced screen specs', false)
  .option('--target <target>', 'codex, claude, or generic', 'generic')
  .option('--json', 'Output JSON', false)
  .option('--out <file>', 'Write output to file')
  .option('--store <type>', STORE_HELP)
  .option('--table <name>', 'Table name override')
  .option('--url <url>', 'Store URL')
  .option('--key <key>', 'Supabase API key')
  .option('--server <host>', 'SQL Server host')
  .option('--database <name>', 'SQL database name')
  .option('--user <user>', 'SQL database user')
  .option('--password <password>', 'SQL database password')
  .option('--port <port>', 'SQL database port')
  .option('--dir <dir>', 'File store directory')
  .option('--filename <file>', 'SQLite database file')
  .action(async (opts) => {
    try {
      const store = opts.fromFile ? undefined : resolveStore(loadConfig({ flags: opts }));
      const result = await applySentinel(
        await runAgentContextCommand({
          store,
          spec: opts.spec,
          app: opts.app,
          api: opts.api ? String(opts.api).split(',').map((id) => id.trim()).filter(Boolean) : undefined,
          fromFile: opts.fromFile,
          includeScreens: opts.includeScreens === true,
          target: opts.target,
          format: opts.json === true ? 'json' : 'markdown',
          out: opts.out,
        }),
        {
          command: 'agent-context',
          json: opts.json === true,
          machineReadable: opts.json === true,
          allowProtocolInjection: false,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

agent.command('init <target>')
  .description('Install Mythik agent instructions for codex, claude, or all')
  .option('--dry-run', 'Print planned files without writing', false)
  .option('--json', 'Output JSON', false)
  .action(async (target: string, opts) => {
    try {
      if (!['codex', 'claude', 'all'].includes(target)) {
        throw new Error('agent init target must be codex, claude, or all');
      }
      const result = await applySentinel(
        await runAgentInitCommand({
          cwd: process.cwd(),
          target: target as 'codex' | 'claude' | 'all',
          dryRun: opts.dryRun === true,
          json: opts.json === true,
        }),
        {
          command: 'agent-init',
          json: opts.json === true,
          machineReadable: opts.json === true,
          allowProtocolInjection: false,
        },
      );
      process.stdout.write(result.output + '\n');
      process.exit(result.exitCode);
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
  });

program
  .command('lint [target]')
  .description('Lint specs and consumer code for known anti-patterns')
  .option('--from-file <path>', 'Lint single file (auto-detect by extension: .json → spec, .ts/.tsx/.js/.jsx → code)')
  .option('--from-dir <folder>', 'Lint all files in folder (recursive)')
  .option('--specs-only', 'Skip code rules')
  .option('--code-only', 'Skip spec rules')
  .option('--code-dir <path>', 'Code scan root (default: ./src)')
  .option('--json', 'JSON output')
  .action(async (target, opts) => {
    // Mutual exclusivity: --from-dir is bulk; positional target and --from-file are single-target.
    // Mirrors `mythik push` conflict handling (cli.ts §push).
    if (opts.fromDir) {
      if (target !== undefined) {
        console.error('Cannot pass <target> argument with --from-dir. Use one or the other.');
        process.exit(1);
      }
      if (opts.fromFile !== undefined) {
        console.error('Cannot pass --from-file with --from-dir. Use one or the other.');
        process.exit(1);
      }
    }

    // target is positional — treat as fromFile if provided, otherwise honor flags
    const cmd = await runLintCommand({
      fromFile: opts.fromFile ?? (target as string | undefined),
      fromDir: opts.fromDir,
      specsOnly: opts.specsOnly === true,
      codeOnly: opts.codeOnly === true,
      codeDir: opts.codeDir,
      json: opts.json === true,
    });
    process.stdout.write(cmd.output);
    process.exit(cmd.exitCode);
  });

program.parse();
