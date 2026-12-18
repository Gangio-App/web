// stoat-api throws the response text on non-2xx. Older clients throw an
// object or an Axios envelope. Never display raw bodies or proxy HTML.
export function loginErrorType(raw: unknown): string {
  let value = raw;
  for (let depth = 0; depth < 5; depth++) {
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch { return "Unknown"; }
    } else if (value && typeof value === "object") {
      const body = value as { type?: unknown; response?: { data?: unknown }; error?: unknown };
      if (typeof body.type === "string") return body.type;
      value = body.response?.data ?? body.error;
    } else break;
  }
  return "Unknown";
}
