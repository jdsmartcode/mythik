import type { RevealContextRequestSummary } from 'mythik';
import type { CommandResult } from './manifest.js';
import { startRevealBridgeServer } from '../reveal/bridge-server.js';
import { listRevealApps, requestRevealContext } from '../reveal/client.js';
import { clearRevealSession, isProcessAlive, readRevealSession, writeRevealSession } from '../reveal/session-file.js';

export interface RevealCommandOptions {
  action: 'start' | 'stop' | 'apps' | 'current' | 'context' | 'screen' | 'element';
  bridgeUrl?: string;
  token?: string;
  app?: string;
  sessionId?: string;
  screenId?: string;
  elementId?: string;
  json?: boolean;
  port?: number;
  dryRun?: boolean;
  sessionFile?: string;
}

function createToken(): string {
  return globalThis.crypto?.randomUUID?.() ?? `reveal-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function resolveBridge(options: RevealCommandOptions): Promise<{ bridgeUrl: string; token: string }> {
  const session = await readRevealSession(options.sessionFile);
  const bridgeUrl = options.bridgeUrl ?? process.env.MYTHIK_REVEAL_URL ?? session?.bridgeUrl ?? 'http://127.0.0.1:17373';
  const token = options.token ?? process.env.MYTHIK_REVEAL_TOKEN ?? session?.token;
  if (!token) throw new Error('Missing Reveal token. Set MYTHIK_REVEAL_TOKEN or pass --token.');
  return { bridgeUrl, token };
}

function renderStartInstructions(bridgeUrl: string, token: string): string {
  return [
    `MYTHIK_REVEAL_URL=${bridgeUrl}`,
    `MYTHIK_REVEAL_TOKEN=${token}`,
    '',
    'Pass these values to the MythikApp reveal config in development.',
    'Never put MYTHIK_REVEAL_TOKEN in production env files.',
  ].join('\n');
}

function renderApps(apps: Awaited<ReturnType<typeof listRevealApps>>, json: boolean | undefined): string {
  if (json === true) return JSON.stringify({ apps }, null, 2);
  if (apps.length === 0) return 'No apps are connected to the Reveal Bridge.';
  return apps
    .map((app) => `${app.sessionId}\t${app.appName ?? '(unnamed)'}\t${app.runtime?.renderer ?? 'unknown'}\t${app.environment?.id ?? 'default'}`)
    .join('\n');
}

function createRequest(options: RevealCommandOptions): RevealContextRequestSummary {
  if (options.action === 'element') {
    if (!options.elementId) throw new Error('Reveal element requests require an element id.');
    return { kind: 'element', screenId: options.screenId, elementId: options.elementId };
  }
  if (options.action === 'screen') {
    if (!options.screenId) throw new Error('Reveal screen requests require a screen id.');
    return { kind: 'screen', screenId: options.screenId };
  }
  if (options.action === 'current') {
    return { kind: 'current' };
  }
  return { kind: 'context' };
}

export async function runRevealCommand(options: RevealCommandOptions): Promise<CommandResult> {
  if (options.action === 'start') {
    const port = options.port ?? 17373;
    const existing = await readRevealSession(options.sessionFile);
    if (existing && isProcessAlive(existing.pid)) {
      throw new Error(`Reveal Bridge already running at ${existing.bridgeUrl} (pid ${existing.pid}). Run mythik reveal stop first.`);
    }
    const token = options.token ?? createToken();
    const bridgeUrl = `http://127.0.0.1:${port}`;
    if (options.dryRun === true) {
      return { exitCode: 0, output: renderStartInstructions(bridgeUrl, token) };
    }

    const server = await startRevealBridgeServer({ host: '127.0.0.1', port, token });
    await writeRevealSession({ port, bridgeUrl: server.url, token, pid: process.pid }, options.sessionFile);
    const output = renderStartInstructions(server.url, token);
    process.stdout.write(output + '\n');

    const shutdown = async () => {
      await clearRevealSession(options.sessionFile);
      await server.close();
      process.exit(0);
    };
    process.once('SIGINT', () => { void shutdown(); });
    process.once('SIGTERM', () => { void shutdown(); });
    await new Promise(() => undefined);
    return { exitCode: 0, output };
  }

  if (options.action === 'stop') {
    const session = await readRevealSession(options.sessionFile);
    if (session && isProcessAlive(session.pid)) {
      process.kill(session.pid, 'SIGTERM');
    }
    await clearRevealSession(options.sessionFile);
    return { exitCode: 0, output: 'Reveal Bridge stopped.' };
  }

  const { bridgeUrl, token } = await resolveBridge(options);

  if (options.action === 'apps') {
    const apps = await listRevealApps({ bridgeUrl, token });
    return { exitCode: 0, output: renderApps(apps, options.json) };
  }

  const apps = await listRevealApps({ bridgeUrl, token });
  const sessionId = options.sessionId
    ?? apps.find((app) => app.sessionId === options.app || app.appName === options.app)?.sessionId
    ?? apps[0]?.sessionId;
  if (!sessionId) throw new Error('Missing Reveal session. Pass --session-id or --app.');

  const context = await requestRevealContext({
    bridgeUrl,
    token,
    sessionId,
    request: createRequest(options),
    timeoutMs: 10_000,
  });
  return { exitCode: 0, output: JSON.stringify(context, null, 2) };
}
