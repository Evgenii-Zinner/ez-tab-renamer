/**
 * @fileoverview Shared URL pattern parser and matcher for EZ Tab Renamer.
 */

/**
 * @typedef {Object} TabRule
 * @property {string} id - Unique identifier for the rule.
 * @property {string} pattern - User-entered domain, URL, or wildcard pattern.
 * @property {string} title - Locked tab title to display.
 * @property {boolean} [enabled=true] - Whether the rule is active.
 */

/**
 * @typedef {Object} ParsedPattern
 * @property {boolean} isAllUrls - True if pattern matches all HTTP/HTTPS pages.
 * @property {boolean} hasScheme - True if user specified an explicit scheme.
 * @property {"*"|"http"|"https"} scheme - Normalized URL scheme.
 * @property {string} host - Lowercased host specification (may include port or `*.`).
 * @property {string} path - Path/query/hash portion starting with `/`, or empty.
 */

(() => {
  if (globalThis.EZTabMatcher) return;

  /**
   * Checks whether a URL uses HTTP or HTTPS.
   * @param {string} href
   * @returns {boolean}
   */
  function isHttpUrl(href) {
    return typeof href === "string" && (href.startsWith("http://") || href.startsWith("https://"));
  }

  /**
   * Checks whether a rule is valid and enabled.
   * @param {TabRule | null | undefined} rule
   * @returns {rule is TabRule}
   */
  function isActiveRule(rule) {
    return Boolean(rule && rule.enabled !== false && rule.pattern && rule.title);
  }

  /**
   * Converts a glob string with `*` wildcards into a case-insensitive RegExp.
   * @param {string} glob
   * @returns {RegExp}
   */
  function globToRegex(glob) {
    const escaped = glob
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    return new RegExp(`^${escaped}$`, "i");
  }

  /**
   * Parses and validates a user-entered rule pattern.
   * Returns `null` for unsupported schemes or invalid host wildcards.
   * @param {string} rawPattern
   * @returns {ParsedPattern | null}
   */
  function parsePattern(rawPattern) {
    const p = (rawPattern || "").trim();
    if (!p) return null;

    if (p === "*" || p === "<all_urls>" || p === "*://*/*") {
      return { isAllUrls: true, hasScheme: true, scheme: "*", host: "*", path: "/*" };
    }

    // Reject non-HTTP(S) schemes (chrome://, about:, file://, javascript:) while allowing host:port
    const isHostPort = /^[a-z0-9.-]+:\d+(?:[/?#]|$)/i.test(p);
    if (!isHostPort && /^[a-z][a-z0-9+.-]*:/i.test(p) && !/^(\*|https?):\/\//i.test(p)) {
      return null;
    }

    const hasScheme = p.includes("://");
    let scheme = /** @type {"*"|"http"|"https"} */ ("*");
    let rest = p;

    if (hasScheme) {
      const idx = p.indexOf("://");
      const rawScheme = p.slice(0, idx).toLowerCase();
      if (rawScheme !== "http" && rawScheme !== "https" && rawScheme !== "*") return null;
      scheme = rawScheme;
      rest = p.slice(idx + 3);
    }

    const sepIdx = rest.search(/[/?#]/);
    const host = (sepIdx === -1 ? rest : rest.slice(0, sepIdx)).toLowerCase();
    let path = sepIdx === -1 ? "" : rest.slice(sepIdx);

    if (!host) return null;

    // Chrome match patterns only allow `*` or `*.domain` in the host segment
    const hostNoPort = host.replace(/:\d+$/, "");
    if (!/^(\*|(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*)$/i.test(hostNoPort)) {
      return null;
    }

    if (path && !path.startsWith("/")) {
      path = `/${path}`;
    }

    return { isAllUrls: false, hasScheme, scheme, host, path };
  }

  /**
   * Checks whether a parsed URL matches a parsed rule pattern.
   * @param {URL} url
   * @param {ParsedPattern} parsed
   * @returns {boolean}
   */
  function matchesParsed(url, parsed) {
    if (parsed.isAllUrls) return true;

    if (parsed.scheme !== "*" && url.protocol !== `${parsed.scheme}:`) {
      return false;
    }

    const actualHost = parsed.host.includes(":")
      ? url.host.toLowerCase()
      : url.hostname.toLowerCase();

    if (parsed.host !== "*") {
      if (parsed.host.startsWith("*.")) {
        const base = parsed.host.slice(2);
        if (actualHost !== base && !actualHost.endsWith(`.${base}`)) return false;
      } else if (!parsed.hasScheme && !parsed.host.includes(":")) {
        if (actualHost !== parsed.host && !actualHost.endsWith(`.${parsed.host}`)) return false;
      } else if (actualHost !== parsed.host) {
        return false;
      }
    }

    if (!parsed.path || parsed.path === "/" || parsed.path === "/*") return true;

    const actualPath = url.pathname + url.search + url.hash;
    if (parsed.path.includes("*")) {
      return globToRegex(parsed.path).test(actualPath);
    }

    const prefix = parsed.path.replace(/\/+$/, "");
    if (!prefix) return true;
    if (actualPath === prefix) return true;
    if (!actualPath.startsWith(prefix)) return false;

    const next = actualPath.charAt(prefix.length);
    return next === "/" || next === "?" || next === "#" || next === "&";
  }

  /**
   * Finds the most specific enabled rule matching a page URL.
   * @param {string} href
   * @param {TabRule[]} rules
   * @returns {TabRule | null}
   */
  function findMatchingRule(href, rules) {
    if (!isHttpUrl(href) || !Array.isArray(rules) || rules.length === 0) return null;

    let url;
    try {
      url = new URL(href);
    } catch {
      return null;
    }

    const matches = rules.filter((rule) => {
      if (!isActiveRule(rule)) return false;
      const parsed = parsePattern(rule.pattern);
      return parsed ? matchesParsed(url, parsed) : false;
    });

    if (matches.length === 0) return null;
    matches.sort((a, b) => b.pattern.trim().length - a.pattern.trim().length);
    return matches[0];
  }

  /**
   * Converts a user pattern into valid Chrome `matches` / `origins` patterns.
   * @param {string} rawPattern
   * @returns {string[]}
   */
  function toChromeMatchPatterns(rawPattern) {
    const parsed = parsePattern(rawPattern);
    if (!parsed) return [];
    if (parsed.isAllUrls) return ["*://*/*"];

    const hostNoPort = parsed.host.replace(/:\d+$/, "");
    if (hostNoPort === "*") return [`${parsed.scheme}://*/*`];
    if (hostNoPort.startsWith("*.")) return [`${parsed.scheme}://${hostNoPort}/*`];

    const isIpv4 = /^\d+\.\d+\.\d+\.\d+$/.test(hostNoPort);
    if (!parsed.hasScheme && hostNoPort.includes(".") && !parsed.host.includes(":") && !isIpv4) {
      return [`*://${hostNoPort}/*`, `*://*.${hostNoPort}/*`];
    }

    return [`${parsed.scheme}://${hostNoPort}/*`];
  }

  /**
   * Collects deduplicated Chrome match patterns across all active rules.
   * @param {TabRule[]} rules
   * @returns {string[]}
   */
  function collectChromeMatchPatterns(rules) {
    const set = new Set();
    for (const rule of rules) {
      if (!isActiveRule(rule)) continue;
      for (const mp of toChromeMatchPatterns(rule.pattern)) {
        if (mp === "*://*/*") return ["*://*/*"];
        set.add(mp);
      }
    }
    return Array.from(set);
  }

  globalThis.EZTabMatcher = {
    isHttpUrl,
    isActiveRule,
    parsePattern,
    findMatchingRule,
    toChromeMatchPatterns,
    collectChromeMatchPatterns
  };
})();
