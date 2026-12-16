export async function errorMessage(response: Response, fallback = "Something went wrong. Try again."): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null && "error" in data) {
      const value = (data as { error?: unknown }).error;
      if (typeof value === "string" && value.trim()) return value;
    }
  } catch {
    // Response was not JSON.
  }
  return fallback;
}
