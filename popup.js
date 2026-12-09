/**
 * @fileoverview Popup UI controller for EZ Tab Renamer.
 */

const STORAGE_KEY = "rules";
const PENDING_KEY = "pendingRule";

const ruleForm = /** @type {HTMLFormElement} */ (document.getElementById("rule-form"));
const patternInput = /** @type {HTMLInputElement} */ (document.getElementById("pattern-input"));
const titleInput = /** @type {HTMLInputElement} */ (document.getElementById("title-input"));
const submitBtn = /** @type {HTMLButtonElement} */ (document.getElementById("submit-btn"));
const cancelBtn = /** @type {HTMLButtonElement} */ (document.getElementById("cancel-btn"));
const formError = /** @type {HTMLElement} */ (document.getElementById("form-error"));
const rulesList = /** @type {HTMLElement} */ (document.getElementById("rules-list"));
const emptyState = /** @type {HTMLElement} */ (document.getElementById("empty-state"));
const ruleCount = /** @type {HTMLElement} */ (document.getElementById("rule-count"));
const tabStatus = /** @type {HTMLElement} */ (document.getElementById("tab-status"));
const quickFills = /** @type {HTMLElement} */ (document.getElementById("quick-fills"));

/** @type {import("./matcher.js").TabRule[]} */
let rules = [];
/** @type {string | null} */
let editingId = null;
let currentTabUrl = "";
let quickValues = { domain: "", path: "", exact: "" };

/**
 * Displays a validation error banner in the form.
 * @param {string} msg
 * @returns {void}
 */
function showError(msg) {
  formError.textContent = msg;
  formError.hidden = false;
}

/**
 * Hides any active form error banner.
 * @returns {void}
 */
function clearError() {
  formError.textContent = "";
  formError.hidden = true;
}

/**
 * Toggles between Add mode and Edit mode for a rule.
 * @param {import("./matcher.js").TabRule | null} rule
 * @returns {void}
 */
function setEditMode(rule) {
  editingId = rule ? rule.id : null;
  if (rule) {
    patternInput.value = rule.pattern;
    titleInput.value = rule.title;
    submitBtn.textContent = "Save Changes";
    cancelBtn.hidden = false;
    titleInput.focus();
  } else {
    submitBtn.textContent = "Add Rule";
    cancelBtn.hidden = true;
    titleInput.value = "";
    patternInput.value = quickValues.domain || "";
  }
  clearError();
}

/**
 * Inserts or updates a rule in an array of rules.
 * @param {import("./matcher.js").TabRule[]} list
 * @param {import("./matcher.js").TabRule} rule
 * @returns {import("./matcher.js").TabRule[]}
 */
function upsertRuleInList(list, rule) {
  const exists = list.some((r) => r.id === rule.id);
  return exists ? list.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...list];
}

/**
 * Persists the updated rule array and re-renders the UI.
 * @param {import("./matcher.js").TabRule[]} nextRules
 * @returns {Promise<void>}
 */
async function saveRules(nextRules) {
  rules = nextRules;
  await chrome.storage.local.set({ [STORAGE_KEY]: rules });
  render();
}

/**
 * Saves a rule after ensuring host permission is granted.
 * Calls chrome.permissions.request() synchronously inside the user gesture
 * and uses `pendingRule` so background.js finishes saving if the popup closes.
 * @param {import("./matcher.js").TabRule} nextRule
 * @param {string[]} origins
 * @param {() => void} onSuccess
 * @param {() => void} onDenied
 * @returns {void}
 */
function requestAndSaveRule(nextRule, origins, onSuccess, onDenied) {
  // Fire-and-forget write keeps the user gesture intact for permissions.request()
  chrome.storage.local.set({ [PENDING_KEY]: { rule: nextRule, origins } });

  try {
    chrome.permissions.request({ origins }, async (granted) => {
      if (chrome.runtime.lastError || !granted) {
        await chrome.storage.local.remove(PENDING_KEY);
        onDenied();
        return;
      }

      const data = await chrome.storage.local.get(STORAGE_KEY);
      const latest = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : rules;
      await chrome.storage.local.remove(PENDING_KEY);
      await saveRules(upsertRuleInList(latest, nextRule));
      onSuccess();
    });
  } catch {
    chrome.storage.local.remove(PENDING_KEY);
    showError("Invalid URL pattern for browser site permissions.");
    onDenied();
  }
}

/**
 * Updates the current tab status bar.
 * @param {import("./matcher.js").TabRule | null} matchedRule
 * @returns {void}
 */
function renderStatus(matchedRule) {
  if (!currentTabUrl) {
    tabStatus.className = "status-bar";
    tabStatus.textContent = "No active webpage detected";
    return;
  }

  if (!globalThis.EZTabMatcher.isHttpUrl(currentTabUrl)) {
    tabStatus.className = "status-bar";
    tabStatus.textContent = "Browser internal page (cannot rename)";
    return;
  }

  if (matchedRule) {
    tabStatus.className = "status-bar is-locked";
    tabStatus.textContent = `Current tab locked → "${matchedRule.title}"`;
  } else {
    tabStatus.className = "status-bar";
    tabStatus.textContent = "Current tab has no active rule";
  }
}

/**
 * Builds the DOM card for a single saved rule.
 * @param {import("./matcher.js").TabRule} rule
 * @param {boolean} isMatched
 * @returns {HTMLDivElement}
 */
function createRuleElement(rule, isMatched) {
  const item = document.createElement("div");
  item.className = "rule-item";
  if (isMatched) item.classList.add("is-active");
  if (rule.enabled === false) item.classList.add("is-disabled");

  const switchLabel = document.createElement("label");
  switchLabel.className = "switch";
  switchLabel.title = rule.enabled === false ? "Enable rule" : "Pause rule";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = rule.enabled !== false;
  checkbox.addEventListener("change", () => {
    const updatedRule = { ...rule, enabled: checkbox.checked };
    if (!checkbox.checked) {
      saveRules(upsertRuleInList(rules, updatedRule));
      return;
    }

    const origins = globalThis.EZTabMatcher.toChromeMatchPatterns(rule.pattern);
    if (origins.length === 0) {
      checkbox.checked = false;
      showError("Invalid pattern; please edit this rule.");
      return;
    }

    requestAndSaveRule(updatedRule, origins, clearError, () => {
      checkbox.checked = false;
      showError("Site permission is required to enable this rule.");
    });
  });

  const slider = document.createElement("span");
  slider.className = "slider";
  switchLabel.append(checkbox, slider);

  const info = document.createElement("div");
  info.className = "rule-info";

  const titleRow = document.createElement("div");
  titleRow.className = "rule-title-row";

  const titleEl = document.createElement("span");
  titleEl.className = "rule-title";
  titleEl.textContent = rule.title;
  titleEl.title = rule.title;
  titleRow.appendChild(titleEl);

  if (isMatched) {
    const badge = document.createElement("span");
    badge.className = "active-badge";
    badge.textContent = "This tab";
    titleRow.appendChild(badge);
  }

  const patternEl = document.createElement("span");
  patternEl.className = "rule-pattern";
  patternEl.textContent = rule.pattern;
  patternEl.title = rule.pattern;

  info.append(titleRow, patternEl);

  const actions = document.createElement("div");
  actions.className = "rule-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "icon-btn";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", () => setEditMode(rule));

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "icon-btn delete";
  delBtn.textContent = "✕";
  delBtn.title = "Delete rule";
  delBtn.addEventListener("click", () => {
    if (editingId === rule.id) setEditMode(null);
    saveRules(rules.filter((r) => r.id !== rule.id));
  });

  actions.append(editBtn, delBtn);
  item.append(switchLabel, info, actions);
  return item;
}

/**
 * Re-renders the status banner, rule count, and saved rules list.
 * @returns {void}
 */
function render() {
  const matchedRule = currentTabUrl
    ? globalThis.EZTabMatcher.findMatchingRule(currentTabUrl, rules)
    : null;

  renderStatus(matchedRule);

  const enabledCount = rules.filter((r) => r.enabled !== false).length;
  ruleCount.textContent = `${enabledCount} active / ${rules.length}`;

  rulesList.innerHTML = "";
  emptyState.hidden = rules.length > 0;

  for (const rule of rules) {
    const isMatched = Boolean(matchedRule && matchedRule.id === rule.id);
    rulesList.appendChild(createRuleElement(rule, isMatched));
  }
}

ruleForm.addEventListener("submit", (e) => {
  e.preventDefault();
  clearError();

  const pattern = patternInput.value.trim();
  const title = titleInput.value.trim();

  if (!pattern) {
    showError("Please enter a URL or domain pattern.");
    patternInput.focus();
    return;
  }

  const origins = globalThis.EZTabMatcher.toChromeMatchPatterns(pattern);
  if (origins.length === 0) {
    showError("Use a valid HTTP(S) domain or pattern (e.g. discord.com or *.slack.com).");
    patternInput.focus();
    return;
  }

  if (!title) {
    showError("Please enter the tab name you want to display.");
    titleInput.focus();
    return;
  }

  /** @type {import("./matcher.js").TabRule} */
  const nextRule = {
    id: editingId || crypto.randomUUID(),
    pattern,
    title,
    enabled: true
  };

  const wasEditing = Boolean(editingId);

  requestAndSaveRule(
    nextRule,
    origins,
    () => {
      if (wasEditing) {
        setEditMode(null);
      } else {
        titleInput.value = "";
        patternInput.value = quickValues.domain || "";
      }
    },
    () => {
      showError("Site permission is required to lock tabs on this URL.");
    }
  );
});

cancelBtn.addEventListener("click", () => setEditMode(null));

quickFills.addEventListener("click", (e) => {
  const target = /** @type {HTMLElement} */ (e.target);
  const btn = /** @type {HTMLButtonElement | null} */ (target.closest("button[data-fill]"));
  if (!btn) return;
  const fillKey = /** @type {"domain" | "path" | "exact"} */ (btn.dataset.fill);
  if (quickValues[fillKey]) {
    patternInput.value = quickValues[fillKey];
    titleInput.focus();
  }
});

/**
 * Initializes popup state, reconciles any pending permission rule, and renders the UI.
 * @returns {Promise<void>}
 */
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabUrl = tab?.url || "";

  if (globalThis.EZTabMatcher.isHttpUrl(currentTabUrl)) {
    try {
      const parsed = new URL(currentTabUrl);
      const cleanPath = parsed.pathname.replace(/\/+$/, "");
      quickValues = {
        domain: parsed.host,
        path: cleanPath ? `${parsed.origin}${cleanPath}/*` : `${parsed.origin}/*`,
        exact: currentTabUrl
      };
      quickFills.hidden = false;
      patternInput.value = quickValues.domain;
    } catch {}
  }

  const data = await chrome.storage.local.get([STORAGE_KEY, PENDING_KEY]);
  rules = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];

  // Reconcile any pending rule left over if the user denied or dismissed the prompt
  const pending = data[PENDING_KEY];
  if (pending?.rule && Array.isArray(pending.origins)) {
    const granted = await chrome.permissions
      .contains({ origins: pending.origins })
      .catch(() => false);
    if (granted) {
      rules = upsertRuleInList(rules, pending.rule);
      await chrome.storage.local.set({ [STORAGE_KEY]: rules });
    }
    await chrome.storage.local.remove(PENDING_KEY);
  }

  render();
}

init();
