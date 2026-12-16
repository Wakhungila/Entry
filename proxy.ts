import { NextResponse, type NextRequest } from "next/server";
import { findRequestBlock, getClientIp, logBlockHit } from "@/lib/access";
import type { AccessRule } from "@/lib/types";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function kindLabel(kind: AccessRule["kind"]): string {
  switch (kind) {
    case "ip":
      return "IP address";
    case "email":
      return "Email address";
    case "user":
      return "Account";
    default:
      return "Bot signature";
  }
}

function blockedPage(rule: AccessRule): string {
  const reason = rule.reason ? `<p class="reason"><span>Reason</span>${escapeHtml(rule.reason)}</p>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>403 · Access blocked · Entry</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 32px 20px;
    background: #f3f0e8; color: #151513;
    font-family: "Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { width: 100%; max-width: 720px; }
  .brand { font-weight: 760; font-size: 26px; letter-spacing: -0.05em; margin-bottom: 44px; }
  .brand i { color: #ff5a1f; font-style: normal; }
  .eyebrow { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; font-size: 11px;
    font-weight: 650; letter-spacing: 0.14em; text-transform: uppercase; color: #5d594f; }
  .eyebrow::before { content: ""; width: 22px; height: 2px; background: #ff5a1f; }
  .code { display: flex; align-items: flex-start; gap: 4px; font-size: clamp(92px, 22vw, 190px);
    font-weight: 760; letter-spacing: -0.075em; line-height: 0.8; margin: 0 0 26px; }
  .code i { width: 0.17em; height: 0.17em; border-radius: 50%; background: #ff5a1f; margin-top: 0.08em; }
  h1 { margin: 0 0 16px; font-size: clamp(34px, 6vw, 56px); font-weight: 680; letter-spacing: -0.05em; line-height: 0.98; }
  h1 em { font-family: "Instrument Serif", Georgia, serif; font-weight: 400; letter-spacing: -0.015em; }
  .copy { max-width: 480px; margin: 0 0 24px; font-size: 16.5px; line-height: 1.6; color: #5d594f; }
  .rule { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; padding: 14px 18px;
    border: 1px solid rgba(21,21,19,0.14); border-radius: 16px; background: #fbf9f4; font-size: 13px; }
  .rule span { font-size: 10.5px; font-weight: 650; letter-spacing: 0.12em; text-transform: uppercase; color: #8a8578; }
  .rule code { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 12.5px; overflow-wrap: anywhere; }
  .reason { margin: 12px 0 0; font-size: 14px; color: #5d594f; }
  .reason span { display: block; margin-bottom: 3px; font-size: 10.5px; font-weight: 650; letter-spacing: 0.12em;
    text-transform: uppercase; color: #8a8578; }
  .foot { margin-top: 34px; padding-top: 18px; border-top: 1px solid rgba(21,21,19,0.12);
    display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 12px; color: #8a8578; }
</style>
</head>
<body>
  <main>
    <div class="brand">entry<i>.</i></div>
    <p class="eyebrow">403 · Access blocked</p>
    <div class="code" aria-hidden="true">403<i></i></div>
    <h1>This door is <em>closed.</em></h1>
    <p class="copy">Access from this connection has been blocked by the site admin. If you think this is a mistake, contact the organizer or the site admin.</p>
    <div class="rule"><span>${escapeHtml(kindLabel(rule.kind))}</span><code>${escapeHtml(rule.value)}</code></div>
    ${reason}
    <div class="foot"><span>Entry · Access control</span><span>Reference ${escapeHtml(rule.id)}</span></div>
  </main>
</body>
</html>`;
}

export function proxy(request: NextRequest) {
  const start = Date.now();
  const ip = getClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "";
  const rule = findRequestBlock(ip, userAgent);
  if (!rule) {
    console.log(JSON.stringify({ ts: new Date().toISOString(), method: request.method, path: request.nextUrl.pathname, ip, ms: Date.now() - start }));
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  logBlockHit(rule, pathname, request.method, ip, userAgent);

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Access from this connection has been blocked.", code: "BLOCKED", rule: { kind: rule.kind, reason: rule.reason } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  return new NextResponse(blockedPage(rule), {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|icon.svg|sw\\.js).*)"],
};
