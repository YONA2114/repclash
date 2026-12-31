const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const CALLSIGN_RE = /^[a-zA-Z0-9 _.-]{2,22}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

export function isRoomCode(value: unknown): value is string {
  return typeof value === "string" && ROOM_CODE_RE.test(value.trim().toUpperCase());
}

export function sanitizeRoomCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

/**
 * Strips all PostgREST filter control characters (commas, parens, quotes, wildcards)
 * so user input can never alter `.or(...)` filter structure.
 */
export function sanitizeSearchQuery(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9 _.-]/g, "").trim().slice(0, 32);
}

export function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== "string") return "Athlete";
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 22);
  if (CALLSIGN_RE.test(cleaned)) return cleaned;
  const fallback = cleaned.replace(/[^a-zA-Z0-9 _.-]/g, "").trim().slice(0, 22);
  return fallback.length >= 2 ? fallback : "Athlete";
}

export function sanitizeHexColor(raw: unknown, fallback = "#C8FF00"): string {
  return typeof raw === "string" && HEX_COLOR_RE.test(raw.trim()) ? raw.trim() : fallback;
}

export function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed.startsWith("https://")) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}
