import { describe, expect, it } from "bun:test";
import worker from "../worker.js";

describe("worker.js", () => {
  it("serves overview, privacy, and support pages with security headers", async () => {
    for (const [path, expectedSnippet] of [
      ["/", "Rename Any Tab."],
      ["/privacy", "Privacy Policy"],
      ["/privacy/", "Chrome Web Store Limited Use"],
      ["/support", "Support &amp; FAQ"],
      ["/support.html", "How To Use"]
    ]) {
      const res = await worker.fetch(new Request(`https://example.com${path}`));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("x-frame-options")).toBe("DENY");

      const html = await res.text();
      expect(html).toContain(expectedSnippet);
      expect(html).toContain("Evgenii-Zinner/ez-tab-renamer");
      if (path !== "/") {
        expect(html).toContain("ez@ezinner.com");
      }
    }
  });

  it("links to the published Chrome extension with a simplified responsive homepage", async () => {
    const res = await worker.fetch(new Request("https://example.com/"));
    const html = await res.text();

    expect(html).toContain(
      'href="https://chrome.google.com/webstore/detail/jmbppfodndghpmkeffgoljcngibpodkd"'
    );
    expect(html).toContain(">Add to Chrome</a>");
    expect(html).toContain(">Get it for Chrome</a>");
    expect(html).toContain("@media (max-width: 640px)");
    expect(html).not.toContain("#coming-soon");
    expect(html).not.toContain("MANIFEST V3");
    expect(html).not.toContain(">0MS</span>");
  });

  it("serves favicon.svg, robots.txt, and proper 404/405/HEAD responses", async () => {
    const iconRes = await worker.fetch(new Request("https://example.com/favicon.svg"));
    expect(iconRes.status).toBe(200);
    expect(iconRes.headers.get("content-type")).toContain("image/svg+xml");

    const robotsRes = await worker.fetch(new Request("https://example.com/robots.txt"));
    expect(robotsRes.status).toBe(200);
    expect(await robotsRes.text()).toContain("Allow: /");

    const headRes = await worker.fetch(new Request("https://example.com/", { method: "HEAD" }));
    expect(headRes.status).toBe(200);
    expect(await headRes.text()).toBe("");

    const notFoundRes = await worker.fetch(new Request("https://example.com/nope"));
    expect(notFoundRes.status).toBe(404);

    const postRes = await worker.fetch(new Request("https://example.com/", { method: "POST" }));
    expect(postRes.status).toBe(405);
  });
});
