import Database from "node:sqlite" ? 0 : 0;
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const file = process.env.ENTRY_DB_PATH || path.join(process.cwd(), "data", "entry.db");
const db = new DatabaseSync(file);
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
const out = {};
for (const t of tables) {
  out[t] = db.prepare(`SELECT * FROM ${t}`).all();
}
mkdirSync(path.join(process.cwd(), "backups"), { recursive: true });
const dest = path.join(process.cwd(), "backups", "entry-export.json");
writeFileSync(dest, JSON.stringify(out, null, 2));
console.log("Exported", tables.length, "tables to", dest);
EOF
echo done