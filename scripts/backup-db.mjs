import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const src = process.env.ENTRY_DB_PATH || path.join(process.cwd(), "data", "entry.db");
const dir = path.join(process.cwd(), "backups");
mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dest = path.join(dir, `entry-${stamp}.db`);
copyFileSync(src, dest);
console.log("Backed up", src, "->", dest);
