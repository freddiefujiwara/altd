const REQUEST_LINE_REGEX =
  /\b(GET|POST|PUT|DELETE|HEAD|OPTIONS)\s+(\S+)\s+HTTP\/\d(?:\.\d)?\b/i;

/**
 * Extract a raw request target from an access log line.
 * @param {string} line
 * @returns {string}
 */
export const parseRequestTarget = (line) => {
  if (typeof line !== "string") return "";
  const match = line.match(REQUEST_LINE_REGEX);
  return match ? match[2] : "";
};

/**
 * Extract the path portion of a raw request target exactly as written,
 * before any URL normalization: strips an absolute-form scheme/authority
 * prefix and any query or fragment suffix.
 * @param {string} rawTarget
 * @returns {string}
 */
const rawPathPortion = (rawTarget) => {
  let rest = rawTarget;
  const scheme = rest.match(/^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]*/);
  if (scheme) rest = rest.slice(scheme[0].length);
  const cut = rest.search(/[?#]/);
  return cut === -1 ? rest : rest.slice(0, cut);
};

/**
 * Normalize a raw request target into a safe pathname.
 * @param {string} rawTarget
 * @param {number} maxPathLength
 * @returns {string}
 */
export const toSafePathname = (rawTarget, maxPathLength) => {
  if (!rawTarget) return "";
  try {
    const base = rawTarget.startsWith("http://")
      || rawTarget.startsWith("https://")
      ? undefined
      : "http://localhost";
    const url = base ? new URL(rawTarget, base) : new URL(rawTarget);
    const { pathname } = url;
    if (!pathname || pathname.length > maxPathLength) return "";
    // Reject targets that URL parsing rewrote (dot segments such as ".."
    // or "%2e%2e", backslash separators, and similar): dispatching on the
    // normalized path could run a different command than the one the
    // request actually named.
    if (pathname !== rawPathPortion(rawTarget)) return "";
    return pathname;
  } catch {
    return "";
  }
};

/**
 * Decode a path into command/args with size limits.
 * @param {string} pathname
 * @param {number} maxParts
 * @param {number} maxPartLength
 * @returns {string[]}
 */
export const decodePathParts = (pathname, maxParts, maxPartLength) => {
  if (typeof pathname !== "string" || pathname === "") return [];
  if (!pathname.startsWith("/")) return [];

  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > maxParts) return [];

  const decoded = [];
  for (const part of parts) {
    try {
      const value = decodeURIComponent(part);
      // A NUL byte would make spawn() throw synchronously; reject the
      // whole path instead of letting it reach a command argument.
      if (value.includes("\0")) return [];
      if (value.length > maxPartLength) return [];
      if (part.length > maxPartLength) return [];
      decoded.push(value);
    } catch {
      return [];
    }
  }
  return decoded;
};
