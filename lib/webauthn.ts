export function webauthnContext(request: Request): { rpId: string; origin: string } {
  const host = request.headers.get("host") ?? "localhost:3000";
  const rpId = host.split(":")[0];
  const proto = request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = request.headers.get("origin") ?? `${proto}://${host}`;
  return { rpId, origin };
}