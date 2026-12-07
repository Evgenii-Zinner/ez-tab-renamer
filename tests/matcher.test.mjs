import { describe, expect, it } from "bun:test";
import vm from "node:vm";

const matcherCode = await Bun.file(new URL("../matcher.js", import.meta.url)).text();

function loadMatcher() {
  const sandbox = { globalThis: null, URL, RegExp, Set, Array, Boolean };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(matcherCode, sandbox, { filename: "matcher.js" });
  return sandbox.EZTabMatcher;
}

const EZTabMatcher = loadMatcher();

describe("EZTabMatcher", () => {
  it("validates HTTP/HTTPS URLs and active rules", () => {
    expect(EZTabMatcher.isHttpUrl("https://discord.com")).toBe(true);
    expect(EZTabMatcher.isHttpUrl("http://localhost:3000")).toBe(true);
    expect(EZTabMatcher.isHttpUrl("chrome://extensions")).toBe(false);
    expect(EZTabMatcher.isHttpUrl("file:///etc/hosts")).toBe(false);

    expect(
      EZTabMatcher.isActiveRule({ id: "1", pattern: "discord.com", title: "Chat", enabled: true })
    ).toBe(true);
    expect(
      EZTabMatcher.isActiveRule({ id: "2", pattern: "discord.com", title: "Chat", enabled: false })
    ).toBe(false);
    expect(EZTabMatcher.isActiveRule({ id: "3", pattern: "", title: "Chat" })).toBe(false);
  });

  it("rejects browser-internal schemes and invalid host wildcards", () => {
    expect(EZTabMatcher.parsePattern("")).toBeNull();
    expect(EZTabMatcher.parsePattern("chrome://settings")).toBeNull();
    expect(EZTabMatcher.parsePattern("edge://flags")).toBeNull();
    expect(EZTabMatcher.parsePattern("about:blank")).toBeNull();
    expect(EZTabMatcher.parsePattern("file:///tmp/test.html")).toBeNull();
    expect(EZTabMatcher.parsePattern("javascript:alert(1)")).toBeNull();
    expect(EZTabMatcher.parsePattern("foo*bar.com")).toBeNull();
    expect(EZTabMatcher.parsePattern("https://")).toBeNull();
  });

  it("matches domains, subdomains, ports, and path boundaries", () => {
    const rules = [
      { id: "r1", pattern: "discord.com", title: "Chat", enabled: true },
      { id: "r2", pattern: "*.atlassian.net", title: "Jira", enabled: true },
      { id: "r3", pattern: "localhost:3000", title: "Dev", enabled: true },
      { id: "r4", pattern: "https://app.com/chat", title: "Team Chat", enabled: true }
    ];

    expect(EZTabMatcher.findMatchingRule("https://discord.com/channels/1", rules)?.title).toBe(
      "Chat"
    );
    expect(EZTabMatcher.findMatchingRule("https://ptb.discord.com/app", rules)?.title).toBe("Chat");
    expect(EZTabMatcher.findMatchingRule("https://notdiscord.com/", rules)).toBeNull();

    expect(EZTabMatcher.findMatchingRule("https://team.atlassian.net/browse/1", rules)?.title).toBe(
      "Jira"
    );
    expect(EZTabMatcher.findMatchingRule("https://atlassian.net/", rules)?.title).toBe("Jira");
    expect(EZTabMatcher.findMatchingRule("https://evil-atlassian.net/", rules)).toBeNull();

    expect(EZTabMatcher.findMatchingRule("http://localhost:3000/app", rules)?.title).toBe("Dev");
    expect(EZTabMatcher.findMatchingRule("http://localhost:8080/app", rules)).toBeNull();

    expect(EZTabMatcher.findMatchingRule("https://app.com/chat/123?x=1", rules)?.title).toBe(
      "Team Chat"
    );
    expect(EZTabMatcher.findMatchingRule("https://app.com/chatroom", rules)).toBeNull();
    expect(EZTabMatcher.findMatchingRule("http://app.com/chat", rules)).toBeNull();
  });

  it("prefers the longest matching rule and ignores disabled rules", () => {
    const rules = [
      { id: "base", pattern: "github.com", title: "GitHub", enabled: true },
      { id: "org", pattern: "github.com/myorg/*", title: "Org Repos", enabled: true },
      { id: "off", pattern: "github.com/myorg/secret", title: "Secret", enabled: false }
    ];

    expect(EZTabMatcher.findMatchingRule("https://github.com/myorg/secret", rules)?.title).toBe(
      "Org Repos"
    );
    expect(EZTabMatcher.findMatchingRule("https://github.com/explore", rules)?.title).toBe(
      "GitHub"
    );
  });

  it("generates and deduplicates Chrome match patterns cleanly", () => {
    const { toChromeMatchPatterns, collectChromeMatchPatterns } = EZTabMatcher;

    expect(Array.from(toChromeMatchPatterns("discord.com"))).toEqual([
      "*://discord.com/*",
      "*://*.discord.com/*"
    ]);
    expect(Array.from(toChromeMatchPatterns("127.0.0.1"))).toEqual(["*://127.0.0.1/*"]);
    expect(Array.from(toChromeMatchPatterns("localhost:3000"))).toEqual(["*://localhost/*"]);
    expect(Array.from(toChromeMatchPatterns("*.slack.com/client/*"))).toEqual([
      "*://*.slack.com/*"
    ]);

    expect(
      Array.from(
        collectChromeMatchPatterns([
          { id: "1", pattern: "discord.com", title: "A", enabled: true },
          { id: "2", pattern: "*", title: "All", enabled: true }
        ])
      )
    ).toEqual(["*://*/*"]);
  });
});
