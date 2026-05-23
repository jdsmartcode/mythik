import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const DEFAULT_REVEAL_SESSION_FILE = join(tmpdir(), 'mythik-reveal.json');

export interface RevealSessionFile {
  port: number;
  bridgeUrl: string;
  token: string;
  pid: number;
}

export function revealSessionPath(): string {
  return DEFAULT_REVEAL_SESSION_FILE;
}

export async function readRevealSession(path = revealSessionPath()): Promise<RevealSessionFile | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as RevealSessionFile;
  } catch {
    return null;
  }
}

export async function writeRevealSession(session: RevealSessionFile, path = revealSessionPath()): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(session, null, 2), { mode: 0o600 });
}

export async function clearRevealSession(path = revealSessionPath()): Promise<void> {
  await rm(path, { force: true });
}

export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
