import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, parse, resolve } from 'node:path';
import type { SentinelState } from './sentinel.js';

export interface FilesystemSentinelStoreOptions {
  cacheRoot?: string;
}

export interface FilesystemSentinelStore {
  pathForProject(projectRoot: string): Promise<string>;
  read(projectRoot: string): Promise<SentinelState | null>;
  write(state: SentinelState): Promise<void>;
}

export async function resolveSentinelProjectRoot(cwd: string): Promise<string> {
  const start = resolve(cwd);
  return await findUp(start, '.mythikrc')
    ?? await findUp(start, 'package.json')
    ?? await findUp(start, '.git')
    ?? start;
}

export function createFilesystemSentinelStore(
  options: FilesystemSentinelStoreOptions = {},
): FilesystemSentinelStore {
  const cacheRoot = options.cacheRoot ?? defaultCacheRoot();
  return {
    async pathForProject(projectRoot: string): Promise<string> {
      const hash = createHash('sha256').update(resolve(projectRoot)).digest('hex').slice(0, 24);
      return join(cacheRoot, `${hash}.json`);
    },
    async read(projectRoot: string): Promise<SentinelState | null> {
      try {
        return JSON.parse(await readFile(await this.pathForProject(projectRoot), 'utf-8')) as SentinelState;
      } catch {
        return null;
      }
    },
    async write(state: SentinelState): Promise<void> {
      const file = await this.pathForProject(state.projectRoot);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(state, null, 2), { encoding: 'utf-8', mode: 0o600 });
    },
  };
}

async function findUp(start: string, marker: string): Promise<string | null> {
  let current = start;
  const root = parse(start).root;
  while (true) {
    try {
      await stat(join(current, marker));
      return current;
    } catch {
      if (current === root) return null;
      current = dirname(current);
    }
  }
}

function defaultCacheRoot(): string {
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) return join(localAppData, 'mythik', 'sentinel');
  return join(tmpdir(), 'mythik-sentinel');
}
