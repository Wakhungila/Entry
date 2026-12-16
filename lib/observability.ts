export function logRequest(method: string, path: string, status: number, durationMs: number) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), method, path, status, durationMs }));
}

export function captureError(error: unknown, context?: Record<string, unknown>) {
  if (process.env.SENTRY_DSN) {
    // Placeholder: integrate @sentry/nextjs in production.
    console.error("[sentry]", error, context);
  } else {
    console.error("[error]", error, context);
  }
}
