// Accurate UTC-safe timestamp parsing and live relative/calendar formatting

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const SHORT_MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

/**
 * Parses backend LocalDateTime or ISO timestamps reliably.
 * Backend now emits UTC ISO strings ending in 'Z'. If an older cached/legacy
 * timestamp arrives without timezone suffix, treat it as UTC so Render (UTC)
 * timestamps match the browser's local timezone accurately.
 */
export function parseServerDate(timeStr) {
  if (!timeStr) return null;
  if (timeStr instanceof Date) return isNaN(timeStr.getTime()) ? null : timeStr;

  if (typeof timeStr === "number") {
    const d = new Date(timeStr);
    return isNaN(d.getTime()) ? null : d;
  }

  let str = String(timeStr).trim();
  if (!str) return null;

  // Convert space separator to 'T' if needed (e.g. "2026-12-01 11:15:00")
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)) {
    str = str.replace(" ", "T");
  }

  // If ISO datetime lacks 'Z' or +/-HH:MM offset, append 'Z' (UTC)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str) && !/[zZ]$|[+-]\d{2}:?\d{2}$/.test(str)) {
    str += "Z";
  }

  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Live relative time for posts, stories, and notifications:
 * Just now / 5 sec ago / 5 min ago / 1h ago / 2d ago / 24 Nov / 24 Nov 2025
 */
export function formatRelativeTime(timeStr, nowMs = Date.now()) {
  const date = parseServerDate(timeStr);
  if (!date) return "Just now";

  const diffSeconds = Math.max(0, Math.floor((nowMs - date.getTime()) / 1000));
  if (diffSeconds < 5) return "Just now";
  if (diffSeconds < 60) return `${diffSeconds} sec ago`;

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  const now = new Date(nowMs);
  const day = date.getDate();
  const shortMonth = SHORT_MONTH_NAMES[date.getMonth()];
  if (date.getFullYear() === now.getFullYear()) {
    return `${day} ${shortMonth}`;
  }
  return `${day} ${shortMonth} ${date.getFullYear()}`;
}

/**
 * Exact local clock time for chat message bubbles (e.g. "2:35 PM")
 */
export function formatMessageClockTime(timeStr) {
  const date = parseServerDate(timeStr);
  if (!date) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
}

/**
 * Calendar date key in user's local timezone for grouping messages by day
 */
export function getLocalDateKey(timeStr) {
  const date = parseServerDate(timeStr);
  if (!date) return "unknown";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Instagram / WhatsApp style date separator label:
 * - Same day: "Today"
 * - Previous day: "Yesterday"
 * - Same calendar year: "24 November"
 * - Different calendar year: "24 November 2025"
 */
export function formatMessageDateHeader(timeStr, nowDate = new Date()) {
  const date = parseServerDate(timeStr);
  if (!date) return "Today";

  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const msgStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((todayStart.getTime() - msgStart.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";

  const day = date.getDate();
  const monthName = MONTH_NAMES[date.getMonth()];
  if (date.getFullYear() === nowDate.getFullYear()) {
    return `${day} ${monthName}`;
  }
  return `${day} ${monthName} ${date.getFullYear()}`;
}

/**
 * Compact timestamp for conversation list preview
 */
export function formatConversationTime(timeStr) {
  const date = parseServerDate(timeStr);
  if (!date) return "";

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((todayStart.getTime() - msgStart.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) {
    return formatMessageClockTime(date);
  }
  if (diffDays === 1) {
    return "Yesterday";
  }
  const day = date.getDate();
  const shortMonth = SHORT_MONTH_NAMES[date.getMonth()];
  if (date.getFullYear() === now.getFullYear()) {
    return `${day} ${shortMonth}`;
  }
  return `${day} ${shortMonth} ${date.getFullYear()}`;
}
