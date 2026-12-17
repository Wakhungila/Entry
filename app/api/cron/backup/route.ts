import { NextResponse } from "next/server";
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { logBackup } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const src = process.env.ENTRY_DB_PATH || path.join(process.cwd(), "data", "entry.db");
    const dir = path.join(process.cwd(), "backups");
    mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, `entry-${Date.now()}.db`);
    copyFileSync(src, dest);
    // Drill: verify the backup opens and has tables.
    const { DatabaseSync } = await import("node:sqlite");
    const verify = new DatabaseSync(dest);
    const tables = verify.prepare("SELECT count(*) AS c FROM sqlite_master WHERE type='table'").get() as { c: number };
    verify.close();
    if (!tables || tables.c === 0) throw new Error("Backup verification failed.");
    logBackup("ok", dest);
    return NextResponse.json({ ok: true, path: dest, tables: tables.c });
  } catch (error) {
    logBackup("failed", "", String(error));
    return NextResponse.json({ ok: false, error: String(error) }, { status: 500 });
  }
}