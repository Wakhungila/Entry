import { rmSync } from "node:fs";
import path from "node:path";

const dbPath = path.join(process.cwd(), "data", "test-entry.db");
process.env.ENTRY_DB_PATH = dbPath;
try {
  rmSync(dbPath, { force: true });
  rmSync(dbPath + "-wal", { force: true });
  rmSync(dbPath + "-shm", { force: true });
} catch {
  // ignore
}
