import { copyFileSync, existsSync } from "node:fs";
import path from "node:path";

const backup = process.argv[2];
if (!backup) {
  console.error("Usage: node scripts/restore-db.mjs <backup-file>");
  process.exit(1);
}
const src = path.resolve(backup);
if (!existsSync(src)) {
  console.error("Backup file not found:", src);
  process.exit(1);
}
const dest = process.env.ENTRY_DB_PATH || path.join(process.cwd(), "data", "entry.db");
copyFileSync(src, dest);
console.log("Restored", src, "->", dest);
EOF
echo done