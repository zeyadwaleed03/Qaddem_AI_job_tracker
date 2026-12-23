import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

@Injectable()
export class LocalObjectStorage {
  private readonly directory = process.env.DOCUMENT_STORAGE_DIR ?? "/workspace/objects";

  async put(id: string, bytes: Buffer) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temporary = join(this.directory, randomUUID() + ".pending");
    try {
      await writeFile(temporary, bytes, { mode: 0o600, flag: "wx" });
      await rename(temporary, join(this.directory, id));
    } finally {
      await unlink(temporary).catch(error => {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      });
    }
  }

  get(id: string) {
    return readFile(join(this.directory, id));
  }

  async delete(id: string) {
    await unlink(join(this.directory, id)).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    });
  }
}
