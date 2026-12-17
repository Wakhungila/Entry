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
    logBackup("ok", dest);
    return NextResponse.json({ ok: true, path: dest });
  } catch (error) {
    logBackup("failed", "", String(error));
    return NextResponse.json({ ok: false, error: String(error) }, { status: 500 });
  }
}