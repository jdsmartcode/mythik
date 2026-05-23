import { beforeEach, describe, expect, it, vi } from 'vitest';

const mkdir = vi.fn();
const readFile = vi.fn();
const rm = vi.fn();
const writeFile = vi.fn();

vi.mock('node:fs/promises', () => ({
  default: { mkdir, readFile, rm, writeFile },
  mkdir,
  readFile,
  rm,
  writeFile,
}));

describe('Reveal session file', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('writes the bearer token session file with owner-only permissions', async () => {
    const { writeRevealSession } = await import('../../src/reveal/session-file.js');

    await writeRevealSession({
      port: 17373,
      bridgeUrl: 'http://127.0.0.1:17373',
      token: 'secret',
      pid: 123,
    }, '/tmp/mythik-reveal.json');

    expect(mkdir).toHaveBeenCalledWith('/tmp', { recursive: true });
    expect(writeFile).toHaveBeenCalledWith(
      '/tmp/mythik-reveal.json',
      expect.stringContaining('"token": "secret"'),
      { mode: 0o600 },
    );
  });
});
