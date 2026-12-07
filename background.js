/**
 * @fileoverview Background service worker for EZ Tab Renamer.
 * Keeps registered content scripts and active tabs synchronized with saved rules.
 */

importScripts("matcher.js");

const STORAGE_KEY = "rules";
const PENDING_KEY = "pendingRule";
const MAIN_SCRIPT_ID = "ez-tab-renamer-main";
const BRIDGE_SCRIPT_ID = "ez-tab-renamer-bridge";

/** @type {Promise<void>} */
let syncChain = Promise.resolve();

/**
 * Serializes sync operations to avoid duplicate-ID registration races.
 * @param {() => Promise<void>} [task]
 * @returns {Promise<void>}
 */
function enqueueTask(task = syncNow) {
  syncChain = syncChain.then(task).catch((err) => {
    console.error("EZ Tab Renamer sync error:", err);
  });
  return syncChain;
}

/**
 * Reads stored rules from local extension storage.
 * @returns {Promise<import("./matcher.js").TabRule[]>}
 */
async function getRules() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
}

/**
 * Filters candidate match patterns to only origins currently granted to the extension.
 * @param {string[]} patterns
 * @returns {Promise<string[]>}
 */
async function filterGrantedPatterns(patterns) {
  const checks = await Promise.all(
    patterns.map(async (origin) => {
      try {
        const has = await chrome.permissions.contains({ origins: [origin] });
        return has ? origin : null;
      } catch {
        return null;
      }
    })
  );
  return checks.filter((origin) => origin !== null);
}

/**
 * Unregisters stale dynamic scripts, re-registers granted patterns,
 * and injects scripts into currently matching open tabs.
 * @returns {Promise<void>}
 */
async function syncNow() {
  const rules = await getRules();
  const enabledRules = rules.filter(globalThis.EZTabMatcher.isActiveRule);
  const rawPatterns = globalThis.EZTabMatcher.collectChromeMatchPatterns(enabledRules);
  const grantedPatterns = await filterGrantedPatterns(rawPatterns);

  await chrome.scripting.unregisterContentScripts().catch(() => {});

  if (grantedPatterns.length > 0) {
    await chrome.scripting.registerContentScripts([
      {
        id: MAIN_SCRIPT_ID,
        js: ["main-lock.js"],
        matches: grantedPatterns,
        runAt: "document_start",
        world: "MAIN",
        persistAcrossSessions: true
      },
      {
        id: BRIDGE_SCRIPT_ID,
        js: ["matcher.js", "bridge.js"],
        matches: grantedPatterns,
        runAt: "document_start",
        world: "ISOLATED",
        persistAcrossSessions: true
      }
    ]);
  }

  if (enabledRules.length === 0) return;

  const tabs = await chrome.tabs.query({});
  const matchingTabs = tabs.filter(
    (tab) =>
      typeof tab.id === "number" &&
      typeof tab.url === "string" &&
      globalThis.EZTabMatcher.isHttpUrl(tab.url) &&
      globalThis.EZTabMatcher.findMatchingRule(tab.url, enabledRules) !== null
  );

  await Promise.allSettled(
    matchingTabs.map(async (tab) => {
      await chrome.scripting.executeScript({
        target: { tabId: /** @type {number} */ (tab.id) },
        files: ["main-lock.js"],
        world: "MAIN",
        injectImmediately: true
      });
      await chrome.scripting.executeScript({
        target: { tabId: /** @type {number} */ (tab.id) },
        files: ["matcher.js", "bridge.js"],
        world: "ISOLATED",
        injectImmediately: true
      });
    })
  );
}

/**
 * Promotes a pending rule after the browser grants host permissions
 * (handles cases where the native permission prompt closed the popup).
 * @returns {Promise<void>}
 */
async function promotePendingRule() {
  const data = await chrome.storage.local.get([STORAGE_KEY, PENDING_KEY]);
  const pending = data[PENDING_KEY];
  if (!pending?.rule || !Array.isArray(pending.origins)) return;

  const granted = await chrome.permissions
    .contains({ origins: pending.origins })
    .catch(() => false);
  if (!granted) return;

  const existing = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
  const idx = existing.findIndex((r) => r.id === pending.rule.id);
  const nextRules =
    idx >= 0 ? existing.map((r, i) => (i === idx ? pending.rule : r)) : [pending.rule, ...existing];

  await chrome.storage.local.set({ [STORAGE_KEY]: nextRules });
  await chrome.storage.local.remove(PENDING_KEY);
}

chrome.runtime.onInstalled.addListener(() => enqueueTask());
chrome.runtime.onStartup.addListener(() => enqueueTask());

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes[STORAGE_KEY]) {
    enqueueTask();
  }
});

chrome.permissions.onAdded.addListener(() => {
  enqueueTask(async () => {
    await promotePendingRule();
    await syncNow();
  });
});

chrome.permissions.onRemoved.addListener(() => enqueueTask());
