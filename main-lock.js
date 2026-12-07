/**
 * @fileoverview Main-world synchronous title interceptor for EZ Tab Renamer.
 * Neutralizes page title setters at document_start to eliminate tab title flicker.
 */

(() => {
  if (window.__EZ_TAB_RENAMER_MAIN__) return;
  window.__EZ_TAB_RENAMER_MAIN__ = true;

  const UPDATE_EVENT = "__EZ_TAB_RENAMER_UPDATE__";
  const READY_EVENT = "__EZ_TAB_RENAMER_READY__";
  const NAV_EVENT = "__EZ_TAB_RENAMER_NAV__";
  const NativeCustomEvent = window.CustomEvent;
  const PENDING_PLACEHOLDER = "\u200B";

  /** @type {"pending" | "locked" | "unlocked"} */
  let mode = "pending";
  /** @type {string | null} */
  let lockedTitle = null;
  /** @type {string | null} */
  let lastPageTitle = null;
  /** @type {HTMLTitleElement | null} */
  let createdTitleEl = null;
  let observingHead = false;

  const nativeDocTitleDesc = Object.getOwnPropertyDescriptor(Document.prototype, "title");
  const textContentDesc = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");

  /**
   * Saves the page's intended title so it can be restored if unlocked later.
   * @param {unknown} val
   * @returns {void}
   */
  function captureTitleAttempt(val) {
    if (val === null || val === undefined) return;
    const str = String(val);
    if (str !== PENDING_PLACEHOLDER && str !== lockedTitle) {
      lastPageTitle = str;
    }
  }

  /**
   * Ensures `<head><title>` matches the current locked/pending state using native setters.
   * @returns {void}
   */
  function applyLockedTitle() {
    if (mode === "unlocked") return;
    const head = document.head;
    if (!head) return;

    let titleEl = head.querySelector("title");
    if (!titleEl) {
      if (mode !== "locked") return;
      titleEl = document.createElement("title");
      createdTitleEl = titleEl;
      head.prepend(titleEl);
    }

    const currentText = textContentDesc?.get ? textContentDesc.get.call(titleEl) : "";
    if (lastPageTitle === null && currentText) {
      captureTitleAttempt(currentText);
    }

    const targetText =
      mode === "locked" ? /** @type {string} */ (lockedTitle) : PENDING_PLACEHOLDER;
    if (textContentDesc?.set && currentText !== targetText) {
      textContentDesc.set.call(titleEl, targetText);
    }
  }

  /**
   * Wraps a DOM title property to freeze reads/writes while locked or pending.
   * @param {object} proto
   * @param {string} prop
   * @param {(ctx: unknown) => boolean} isTarget
   * @returns {void}
   */
  function interceptTitleProperty(proto, prop, isTarget) {
    const desc = Object.getOwnPropertyDescriptor(proto, prop);
    if (!desc?.configurable || !desc.get || !desc.set) return;

    Object.defineProperty(proto, prop, {
      get() {
        if (isTarget(this)) {
          if (mode === "locked") return lockedTitle;
          if (mode === "pending") return lastPageTitle ?? "";
        }
        return desc.get.call(this);
      },
      set(val) {
        if (mode !== "unlocked" && isTarget(this)) {
          captureTitleAttempt(val);
          return;
        }
        desc.set.call(this, val);
      },
      configurable: true
    });
  }

  const headObserverOptions = { childList: true, subtree: true, characterData: true };

  const observer = new MutationObserver(() => {
    if (mode === "unlocked") return;
    if (!observingHead && document.head) {
      observingHead = true;
      observer.disconnect();
      observer.observe(document.head, headObserverOptions);
    }
    applyLockedTitle();
  });

  /**
   * Attaches the observer to `<head>` if available, or `document` until `<head>` is parsed.
   * @returns {void}
   */
  function startObserving() {
    observer.disconnect();
    observingHead = Boolean(document.head);

    if (document.head) {
      observer.observe(document.head, headObserverOptions);
      applyLockedTitle();
    } else {
      observer.observe(document, { childList: true, subtree: true });
    }
  }

  /**
   * Locks the tab title to the provided string.
   * @param {string} title
   * @returns {void}
   */
  function lockWithTitle(title) {
    mode = "locked";
    lockedTitle = title;
    startObserving();
  }

  /**
   * Unlocks the tab and restores the last page-provided title.
   * @returns {void}
   */
  function unlockAndRestore() {
    mode = "unlocked";
    lockedTitle = null;
    observer.disconnect();
    observingHead = false;

    if (createdTitleEl?.parentNode) {
      createdTitleEl.remove();
      createdTitleEl = null;
    }

    const fallbackEl = document.head?.querySelector("title");
    const restoreText =
      lastPageTitle ??
      (fallbackEl && textContentDesc?.get ? textContentDesc.get.call(fallbackEl) : null);

    if (restoreText !== null && nativeDocTitleDesc?.set) {
      nativeDocTitleDesc.set.call(document, restoreText);
    }
  }

  // 1. Intercept document.title
  try {
    Object.defineProperty(document, "title", {
      get() {
        if (mode === "locked") return lockedTitle;
        if (mode === "pending") return lastPageTitle ?? "";
        return nativeDocTitleDesc?.get ? nativeDocTitleDesc.get.call(document) : "";
      },
      set(val) {
        if (mode !== "unlocked") {
          captureTitleAttempt(val);
          return;
        }
        nativeDocTitleDesc?.set?.call(document, val);
      },
      configurable: true
    });
  } catch {}

  // 2. Intercept <title> element and child text-node properties
  const isTitleEl = (ctx) => ctx instanceof HTMLTitleElement;
  const isTitleText = (ctx) => ctx?.parentNode instanceof HTMLTitleElement;

  interceptTitleProperty(HTMLTitleElement.prototype, "text", isTitleEl);
  interceptTitleProperty(Node.prototype, "textContent", isTitleEl);
  interceptTitleProperty(CharacterData.prototype, "data", isTitleText);
  interceptTitleProperty(Node.prototype, "nodeValue", isTitleText);

  // 3. Notify bridge.js on SPA route changes
  for (const fnName of ["pushState", "replaceState"]) {
    const orig = history[fnName];
    if (typeof orig === "function") {
      history[fnName] = function (...args) {
        const result = orig.apply(this, args);
        window.dispatchEvent(new NativeCustomEvent(NAV_EVENT));
        return result;
      };
    }
  }

  window.addEventListener(UPDATE_EVENT, (event) => {
    const nextTitle = typeof event.detail === "string" ? event.detail : "";
    if (nextTitle.length > 0) {
      lockWithTitle(nextTitle);
    } else {
      unlockAndRestore();
    }
  });

  startObserving();

  // Safety fallback if bridge never replies
  setTimeout(() => {
    if (mode === "pending") unlockAndRestore();
  }, 500);

  window.dispatchEvent(new NativeCustomEvent(READY_EVENT));
})();
