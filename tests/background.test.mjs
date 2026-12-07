import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const matcherCode = fs.readFileSync(path.join(ROOT, "matcher.js"), "utf8");
const backgroundCode = fs.readFileSync(path.join(ROOT, "background.js"), "utf8");

function createBackgroundHarness({ initialStorage = {}, grantedOrigins = [] } = {}) {
  const store = { ...initialStorage };
  const granted = new Set(grantedOrigins);
  const listeners = {
    onInstalled: [],
    onStartup: [],
    storageChanged: [],
    permAdded: [],
    permRemoved: []
  };
  const registeredScripts = [];
  const executedScripts = [];
  let queryTabs = [];

  const sandbox = {
    URL,
    RegExp,
    Set,
    Array,
    Boolean,
    Promise,
    console,
    globalThis: null,
    importScripts(file) {
      if (file === "matcher.js") {
        vm.runInContext(matcherCode, context, { filename: "matcher.js" });
      }
    },
    chrome: {
      storage: {
        local: {
          async get(keys) {
            const list = Array.isArray(keys) ? keys : [keys];
            const out = {};
            for (const k of list) out[k] = store[k];
            return out;
          },
          async set(entries) {
            Object.assign(store, entries);
          },
          async remove(key) {
            delete store[key];
          }
        },
        onChanged: {
          addListener: (fn) => listeners.storageChanged.push(fn)
        }
      },
      permissions: {
        async contains({ origins }) {
          return origins.every((o) => granted.has(o));
        },
        onAdded: {
          addListener: (fn) => listeners.permAdded.push(fn)
        },
        onRemoved: {
          addListener: (fn) => listeners.permRemoved.push(fn)
        }
      },
      scripting: {
        async unregisterContentScripts() {
          registeredScripts.length = 0;
        },
        async registerContentScripts(scripts) {
          registeredScripts.push(...scripts);
        },
        async executeScript(details) {
          executedScripts.push(details);
        }
      },
      tabs: {
        async query() {
          return queryTabs;
        }
      },
      runtime: {
        onInstalled: { addListener: (fn) => listeners.onInstalled.push(fn) },
        onStartup: { addListener: (fn) => listeners.onStartup.push(fn) }
      }
    }
  };

  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  vm.runInContext(backgroundCode, context, { filename: "background.js" });

  return {
    store,
    granted,
    listeners,
    registeredScripts,
    executedScripts,
    setTabs(tabs) {
      queryTabs = tabs;
    },
    flush() {
      return new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
}

describe("background.js", () => {
  it("registers content scripts only for granted origins", async () => {
    const h = createBackgroundHarness({
      initialStorage: {
        rules: [
          { id: "1", pattern: "discord.com", title: "Chat", enabled: true },
          { id: "2", pattern: "slack.com", title: "Slack", enabled: true }
        ]
      },
      grantedOrigins: ["*://discord.com/*", "*://*.discord.com/*"]
    });

    h.listeners.onInstalled[0]();
    await h.flush();

    assert.equal(h.registeredScripts.length, 2);
    assert.deepEqual(h.registeredScripts[0].matches, ["*://discord.com/*", "*://*.discord.com/*"]);
    assert.equal(h.registeredScripts[0].world, "MAIN");
    assert.equal(h.registeredScripts[1].world, "ISOLATED");
  });

  it("promotes pendingRule on permissions.onAdded and injects into matching HTTP tabs", async () => {
    const h = createBackgroundHarness({
      initialStorage: {
        rules: [],
        pendingRule: {
          rule: { id: "new-1", pattern: "discord.com", title: "Work Chat", enabled: true },
          origins: ["*://discord.com/*", "*://*.discord.com/*"]
        }
      }
    });

    h.setTabs([
      { id: 10, url: "https://discord.com/channels/1" },
      { id: 11, url: "chrome://extensions" },
      { id: 12, url: "https://example.com" }
    ]);

    h.granted.add("*://discord.com/*");
    h.granted.add("*://*.discord.com/*");
    h.listeners.permAdded[0]();
    await h.flush();

    assert.equal(h.store.pendingRule, undefined);
    assert.equal(h.store.rules.length, 1);
    assert.equal(h.store.rules[0].title, "Work Chat");

    assert.equal(h.executedScripts.length, 2);
    assert.equal(h.executedScripts[0].target.tabId, 10);
    assert.equal(h.executedScripts[0].injectImmediately, true);
    assert.equal(h.executedScripts[0].world, "MAIN");
    assert.equal(h.executedScripts[1].world, "ISOLATED");
  });
});
