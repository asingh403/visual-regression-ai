import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';

export class TempFileService {
  constructor(private readonly directory: string, private readonly ttlMs: number) {}

  async cleanupExpired(now = Date.now()): Promise<number> {
    const entries = await readdir(this.directory, { withFileTypes: true });
    let removed = 0;
    await Promise.all(entries.filter((entry) => entry.isFile()).map(async (entry) => {
      const path = join(this.directory, entry.name);
      const metadata = await stat(path);
      if (now - metadata.mtimeMs > this.ttlMs) {
        await unlink(path);
        removed += 1;
      }
    }));
    return removed;
  }
}
