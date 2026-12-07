/**
 * @fileoverview Isolated-world bridge for EZ Tab Renamer.
 * Reads user rules from chrome.storage.local and pushes the active title to main-lock.js.
 */

(() => {
  if (window.__EZ_TAB_RENAMER_BRIDGE__) return;
  window.__EZ_TAB_RENAMER_BRIDGE__ = true;

  const STORAGE_KEY = "rules";
  const UPDATE_EVENT = "__EZ_TAB_RENAMER_UPDATE__";
  const READY_EVENT = "__EZ_TAB_RENAMER_READY__";
  const NAV_EVENT = "__EZ_TAB_RENAMER_NAV__";

  /** @type {import("./matcher.js").TabRule[]} */
  let rules = [];
  let initialized = false;

  /**
   * Computes the locked title for the current URL and notifies the MAIN world script.
   * Sends an empty string when no rule matches to restore native title behavior.
   * @returns {void}
   */
  function sendLockState() {
    if (!initialized) return;
    const matched = globalThis.EZTabMatcher.findMatchingRule(location.href, rules);
    const title = matched ? matched.title : "";
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: title }));
  }

  /**
   * Loads saved rules from storage and applies the current state.
   * @returns {void}
   */
  function loadAndApply() {
    if (!chrome.runtime?.id) return;
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      if (chrome.runtime.lastError) return;
      rules = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
      initialized = true;
      sendLockState();
    });
  }

  window.addEventListener(READY_EVENT, sendLockState);
  window.addEventListener(NAV_EVENT, sendLockState);
  window.addEventListener("popstate", sendLockState);
  window.addEventListener("hashchange", sendLockState);

  if (chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes[STORAGE_KEY]) {
        rules = Array.isArray(changes[STORAGE_KEY].newValue) ? changes[STORAGE_KEY].newValue : [];
        initialized = true;
        sendLockState();
      }
    });
  }

  loadAndApply();
})();
