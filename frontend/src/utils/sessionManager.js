// Session Expiry & Inactivity Auto-Logout Manager
// - Standard login (Stay signed in UNCHECKED): expires after 2 hours max OR 1 hour of inactivity
// - Stay signed in CHECKED: fixed 24-hour session expiry

const SESSION_META_KEY = "lumina_session_meta";
const STANDARD_SESSION_MS = 2 * 60 * 60 * 1000;      // 2 hours max
const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000;         // 1 hour inactivity
const STAY_SIGNED_IN_MS = 24 * 60 * 60 * 1000;        // 24 hours fixed

let lastTouchWrite = 0;

export function startSession(staySignedIn = false, serverExpiresInMs = null) {
  const now = Date.now();
  const duration = staySignedIn
    ? STAY_SIGNED_IN_MS
    : (typeof serverExpiresInMs === "number" && serverExpiresInMs > 0 ? Math.min(serverExpiresInMs, STANDARD_SESSION_MS) : STANDARD_SESSION_MS);

  const meta = {
    loginAt: now,
    expiresAt: now + duration,
    lastActiveAt: now,
    staySignedIn: !!staySignedIn,
  };
  try {
    localStorage.setItem(SESSION_META_KEY, JSON.stringify(meta));
  } catch (e) {
    console.error("Failed to save session meta:", e);
  }
}

export function ensureSessionMeta() {
  try {
    const token = localStorage.getItem("token");
    if (!token || token === "undefined" || token === "null") return null;

    const raw = localStorage.getItem(SESSION_META_KEY);
    if (!raw) {
      // Backfill for already-logged-in sessions with standard 2-hour window
      startSession(false);
      return JSON.parse(localStorage.getItem(SESSION_META_KEY));
    }
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

export function touchSessionActivity() {
  const now = Date.now();
  if (now - lastTouchWrite < 30000) return; // Throttle writes to once per 30s
  lastTouchWrite = now;

  try {
    const raw = localStorage.getItem(SESSION_META_KEY);
    if (!raw) return;
    const meta = JSON.parse(raw);
    meta.lastActiveAt = now;
    localStorage.setItem(SESSION_META_KEY, JSON.stringify(meta));
  } catch (e) {}
}

export function checkSessionValidity() {
  try {
    const token = localStorage.getItem("token");
    if (!token || token === "undefined" || token === "null") {
      return { valid: true, authenticated: false };
    }

    const meta = ensureSessionMeta();
    if (!meta) return { valid: true, authenticated: true };

    const now = Date.now();

    // Fixed expiry check (24h for staySignedIn, 2h for standard)
    if (now >= meta.expiresAt) {
      return {
        valid: false,
        authenticated: true,
        reason: meta.staySignedIn
          ? "Your 24-hour session has expired. Please sign in again."
          : "Your session has expired. Please sign in again.",
      };
    }

    // Inactivity check only when "Stay signed in" was NOT checked
    if (!meta.staySignedIn && meta.lastActiveAt && (now - meta.lastActiveAt) >= INACTIVITY_TIMEOUT_MS) {
      return {
        valid: false,
        authenticated: true,
        reason: "You were signed out due to inactivity. Please sign in again.",
      };
    }

    return { valid: true, authenticated: true };
  } catch (e) {
    return { valid: true, authenticated: false };
  }
}

export function clearSession() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem(SESSION_META_KEY);
    sessionStorage.clear();
  } catch (e) {}
}
