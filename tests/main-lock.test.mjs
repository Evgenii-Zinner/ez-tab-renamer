import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mainLockCode = fs.readFileSync(path.join(ROOT, "main-lock.js"), "utf8");

function createDomSandbox() {
  const listeners = new Map();
  const timers = [];

  class FakeCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  class FakeNode {
    constructor() {
      this.parentNode = null;
      this.childNodes = [];
      this._text = "";
    }
    prepend(child) {
      child.parentNode = this;
      this.childNodes.unshift(child);
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.childNodes = this.parentNode.childNodes.filter((n) => n !== this);
      this.parentNode = null;
    }
  }

  Object.defineProperty(FakeNode.prototype, "textContent", {
    get() {
      return this._text;
    },
    set(val) {
      this._text = String(val);
    },
    configurable: true
  });

  Object.defineProperty(FakeNode.prototype, "nodeValue", {
    get() {
      return this._text;
    },
    set(val) {
      this._text = String(val);
    },
    configurable: true
  });

  class FakeCharacterData extends FakeNode {}
  Object.defineProperty(FakeCharacterData.prototype, "data", {
    get() {
      return this._text;
    },
    set(val) {
      this._text = String(val);
    },
    configurable: true
  });

  class FakeElement extends FakeNode {}

  class FakeHTMLTitleElement extends FakeElement {
    constructor() {
      super();
      this.textNode = new FakeCharacterData();
      this.textNode.parentNode = this;
      this.childNodes.push(this.textNode);
    }
  }

  Object.defineProperty(FakeHTMLTitleElement.prototype, "text", {
    get() {
      return this._text;
    },
    set(val) {
      this._text = String(val);
    },
    configurable: true
  });

  class FakeHead extends FakeElement {
    querySelector(selector) {
      if (selector === "title") {
        return this.childNodes.find((n) => n instanceof FakeHTMLTitleElement) ?? null;
      }
      return null;
    }
  }

  class FakeDocument {
    constructor() {
      this.head = new FakeHead();
      this._nativeTitle = "";
    }
    createElement(tag) {
      if (tag === "title") return new FakeHTMLTitleElement();
      return new FakeElement();
    }
  }

  Object.defineProperty(FakeDocument.prototype, "title", {
    get() {
      const el = this.head.querySelector("title");
      return el
        ? Object.getOwnPropertyDescriptor(FakeNode.prototype, "textContent").get.call(el)
        : this._nativeTitle;
    },
    set(val) {
      this._nativeTitle = String(val);
      const el = this.head.querySelector("title");
      if (el) el._text = String(val);
    },
    configurable: true
  });

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observing = false;
    }
    observe() {
      this.observing = true;
    }
    disconnect() {
      this.observing = false;
    }
  }

  const document = new FakeDocument();
  const initialTitle = new FakeHTMLTitleElement();
  initialTitle._text = "Original Site";
  document.head.prepend(initialTitle);

  const sandbox = {
    document,
    Document: FakeDocument,
    HTMLTitleElement: FakeHTMLTitleElement,
    Node: FakeNode,
    CharacterData: FakeCharacterData,
    MutationObserver: FakeMutationObserver,
    CustomEvent: FakeCustomEvent,
    history: {
      pushState: () => {},
      replaceState: () => {}
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      for (const fn of listeners.get(event.type) ?? []) fn(event);
    },
    setTimeout(fn, delay) {
      timers.push({ fn, delay });
      return timers.length;
    },
    Object,
    String
  };

  sandbox.window = sandbox;
  vm.runInNewContext(mainLockCode, sandbox, { filename: "main-lock.js" });

  return {
    sandbox,
    document,
    initialTitle,
    timers,
    sendUpdate(title) {
      sandbox.dispatchEvent(new FakeCustomEvent("__EZ_TAB_RENAMER_UPDATE__", { detail: title }));
    }
  };
}

describe("main-lock.js", () => {
  it("neutralizes page title setters while locked and restores on unlock", () => {
    const { document, initialTitle, sendUpdate } = createDomSandbox();

    sendUpdate("Work Chat");
    assert.equal(document.title, "Work Chat");
    assert.equal(initialTitle._text, "Work Chat");

    // Attempt all common title overwrite paths in strict mode
    (() => {
      document.title = "(99) Alert!";
      initialTitle.text = "(99) Text";
      initialTitle.textContent = "(99) Content";
      initialTitle.textNode.data = "(99) React";
      initialTitle.textNode.nodeValue = "(99) NodeVal";
    })();

    assert.equal(document.title, "Work Chat");
    assert.equal(initialTitle._text, "Work Chat");

    // Unlocking restores the last attempted page title
    sendUpdate("");
    assert.equal(document.title, "(99) NodeVal");

    // Subsequent native writes pass through normally
    document.title = "Back to Normal";
    assert.equal(document.title, "Back to Normal");
  });

  it("notifies bridge on SPA history navigation", () => {
    const { sandbox } = createDomSandbox();
    let navCount = 0;
    sandbox.addEventListener("__EZ_TAB_RENAMER_NAV__", () => {
      navCount += 1;
    });

    sandbox.history.pushState({}, "", "/room/2");
    sandbox.history.replaceState({}, "", "/room/3");
    assert.equal(navCount, 2);
  });

  it("unlocks automatically if bridge never answers within 500ms", () => {
    const { document, timers } = createDomSandbox();
    assert.equal(timers.length, 1);
    assert.equal(timers[0].delay, 500);

    timers[0].fn();
    document.title = "Native Update";
    assert.equal(document.title, "Native Update");
  });
});
