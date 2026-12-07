/**
 * @fileoverview Cloudflare Worker serving the EZ Tab Renamer website,
 * Chrome Web Store Privacy Policy (/privacy), and Support page (/support).
 */

const CONFIG = {
  brand: "EZ Tab Renamer",
  tagline: "Rename any browser tab by URL and stop websites from changing it back.",
  storeUrl: "#coming-soon", // Replace with your Chrome Web Store listing URL after publishing
  githubUrl: "https://github.com/Evgenii-Zinner/ez-tab-renamer",
  supportEmail: "ez@ezinner.com",
  effectiveDate: "December 8, 2026"
};

/**
 * Escapes HTML special characters in config strings.
 * @param {string} str
 * @returns {string}
 */
function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Shared HTML shell with brutalist monochrome styling matching EZ Tab Renamer.
 * @param {{ title: string, description: string, activePath: string, body: string }} opts
 * @returns {string}
 */
function renderLayout({ title, description, activePath, body }) {
  const navLink = (href, label) => {
    const active = activePath === href ? ' class="is-active"' : "";
    return `<a href="${href}"${active}>${label}</a>`;
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #000000;
      --surface: #0a0a0c;
      --hairline: #222226;
      --border-strong: #383840;
      --text: #ffffff;
      --muted: #888890;
      --mono: ui-monospace, SFMono-Regular, "Space Mono", Menlo, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
    }
    html, body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      line-height: 1.6;
      min-height: 100vh;
    }
    body {
      background-image:
        linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px);
      background-size: 40px 40px;
    }
    a { color: var(--text); text-decoration: none; }
    code {
      font-family: var(--mono);
      font-size: 0.9em;
      background: #121216;
      border: 1px solid var(--hairline);
      padding: 1px 5px;
    }
    .wrap {
      max-width: 1040px;
      margin: 0 auto;
      padding: 0 20px;
    }
    .topbar {
      border-bottom: 1px solid var(--hairline);
      background: rgba(0, 0, 0, 0.92);
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .topbar-inner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding: 14px 20px;
      max-width: 1040px;
      margin: 0 auto;
      flex-wrap: wrap;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--mono);
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .badge {
      background: #ffffff;
      color: #000000;
      font-family: var(--mono);
      font-size: 9px;
      font-weight: 700;
      padding: 2px 6px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .nav {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .nav a {
      font-family: var(--mono);
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      border: 1px solid var(--hairline);
      background: var(--surface);
      padding: 6px 10px;
      transition: all 0.12s ease;
    }
    .nav a:hover,
    .nav a.is-active {
      background: #ffffff;
      color: #000000;
      border-color: #ffffff;
    }
    main { padding: 40px 0 64px; }
    .hero {
      border: 1px solid var(--hairline);
      background: var(--bg);
      padding: 36px 32px;
      margin-bottom: 28px;
    }
    .eyebrow {
      display: inline-block;
      font-family: var(--mono);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      padding: 4px 10px;
      margin-bottom: 18px;
    }
    h1 {
      font-size: clamp(30px, 5vw, 48px);
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.02em;
      margin-bottom: 14px;
      text-transform: uppercase;
    }
    h2 {
      font-family: var(--mono);
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin: 32px 0 14px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--hairline);
    }
    h3 {
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .lead {
      color: var(--muted);
      font-size: 16px;
      max-width: 660px;
      margin-bottom: 24px;
    }
    .cta-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 28px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: var(--mono);
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      padding: 11px 18px;
      border: 1px solid var(--hairline);
      background: var(--surface);
      color: var(--text);
      transition: all 0.12s ease;
    }
    .btn:hover { background: #ffffff; color: #000000; border-color: #ffffff; }
    .btn-primary { background: #ffffff; color: #000000; border-color: #ffffff; }
    .btn-primary:hover { background: #d4d4d8; border-color: #d4d4d8; }
    .demo-box {
      border: 1px solid var(--hairline);
      background: var(--surface);
      padding: 18px;
    }
    .demo-label {
      font-family: var(--mono);
      font-size: 10px;
      color: var(--muted);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    .demo-row {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 10px;
      align-items: center;
      margin-top: 8px;
    }
    .tab-pill {
      font-family: var(--mono);
      font-size: 11px;
      padding: 9px 12px;
      border: 1px solid var(--hairline);
      background: #000000;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tab-pill.noisy { color: #787882; text-decoration: line-through; }
    .tab-pill.clean { border-color: #ffffff; color: #ffffff; font-weight: 700; }
    .arrow { font-family: var(--mono); font-size: 12px; color: var(--muted); }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 14px;
    }
    .card {
      border: 1px solid var(--hairline);
      background: var(--surface);
      padding: 18px;
    }
    .card-num {
      font-family: var(--mono);
      font-size: 10px;
      color: var(--muted);
      margin-bottom: 8px;
    }
    .card p { font-size: 13px; color: #c8c8d0; }
    table {
      width: 100%;
      border-collapse: collapse;
      background: var(--surface);
      border: 1px solid var(--hairline);
      font-size: 13px;
    }
    th, td {
      text-align: left;
      padding: 10px 12px;
      border-bottom: 1px solid var(--hairline);
    }
    th {
      font-family: var(--mono);
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      background: #050507;
    }
    .prose-card {
      border: 1px solid var(--hairline);
      background: var(--surface);
      padding: 24px;
      margin-bottom: 16px;
    }
    .prose-card p, .prose-card li {
      font-size: 14px;
      color: #d4d4dc;
      margin-bottom: 10px;
    }
    .prose-card ul, .prose-card ol {
      padding-left: 20px;
      margin-bottom: 10px;
    }
    .prose-card a {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    footer {
      border-top: 1px solid var(--hairline);
      padding: 24px 0 40px;
      font-family: var(--mono);
      font-size: 11px;
      color: var(--muted);
    }
    .footer-inner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .footer-links { display: flex; gap: 16px; flex-wrap: wrap; }
    .footer-links a { color: var(--muted); }
    .footer-links a:hover { color: #ffffff; text-decoration: underline; }
    @media (max-width: 640px) {
      .hero { padding: 24px 18px; }
      .demo-row { grid-template-columns: 1fr; }
      .arrow { display: none; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a href="/" class="brand">
        <span>${esc(CONFIG.brand)}</span>
        <span class="badge">0MS</span>
      </a>
      <nav class="nav">
        ${navLink("/", "Overview")}
        ${navLink("/privacy", "Privacy Policy")}
        ${navLink("/support", "Support")}
      </nav>
    </div>
  </header>

  <main class="wrap">
    ${body}
  </main>

  <footer class="wrap">
    <div class="footer-inner">
      <span>${esc(CONFIG.brand.toUpperCase())} &bull; MANIFEST V3 &bull; MIT LICENSE</span>
      <div class="footer-links">
        <a href="/">Overview</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/support">Support</a>
        <a href="${esc(CONFIG.githubUrl)}" target="_blank" rel="noopener">GitHub</a>
        <a href="mailto:${esc(CONFIG.supportEmail)}">${esc(CONFIG.supportEmail)}</a>
      </div>
    </div>
  </footer>
</body>
</html>`;
}

/**
 * Renders the home page (/).
 * @returns {string}
 */
function renderHomePage() {
  const storeBtn = CONFIG.storeUrl.startsWith("http")
    ? `<a class="btn btn-primary" href="${esc(CONFIG.storeUrl)}" target="_blank" rel="noopener">Add to Chrome</a>`
    : `<a class="btn btn-primary" href="/support#install">Install Guide</a>`;

  const body = `
    <section class="hero">
      <span class="eyebrow">[ MANIFEST V3 &bull; ZERO FLICKER &bull; 100% LOCAL ]</span>
      <h1>Rename Any Tab.<br/>Stop The Flicker.</h1>
      <p class="lead">${esc(CONFIG.tagline)} Works synchronously at <code>document_start</code> so noisy notification flashes never appear in your tab bar.</p>

      <div class="cta-row">
        ${storeBtn}
        <a class="btn" href="${esc(CONFIG.githubUrl)}" target="_blank" rel="noopener">GitHub Source</a>
        <a class="btn" href="/privacy">Privacy Policy</a>
        <a class="btn" href="/support">Support &amp; FAQ</a>
      </div>

      <div class="demo-box">
        <div class="demo-label">BEFORE VS. AFTER — SYNCHRONOUS TITLE OVERRIDE (0MS DELAY)</div>
        <div class="demo-row">
          <div class="tab-pill noisy">(14) New Alert! — Discord</div>
          <div class="arrow">RENAME →</div>
          <div class="tab-pill clean">Work Chat</div>
        </div>
        <div class="demo-row">
          <div class="tab-pill noisy">● Compiling... localhost:3000</div>
          <div class="arrow">RENAME →</div>
          <div class="tab-pill clean">Dev App</div>
        </div>
        <div class="demo-row">
          <div class="tab-pill noisy">(9) Unread Messages — Inbox</div>
          <div class="arrow">RENAME →</div>
          <div class="tab-pill clean">Inbox</div>
        </div>
      </div>
    </section>

    <h2>Core Architecture</h2>
    <section class="grid-2">
      <article class="card">
        <div class="card-num">[ 01 ]</div>
        <h3>0ms Anti-Flicker</h3>
        <p>Injects at <code>document_start</code> in the page's <code>MAIN</code> world to neutralize <code>document.title</code> and <code>&lt;title&gt;</code> setters before Chrome repaints.</p>
      </article>
      <article class="card">
        <div class="card-num">[ 02 ]</div>
        <h3>React &amp; SPA Ready</h3>
        <p>Tracks <code>pushState</code>, <code>replaceState</code>, <code>popstate</code>, and <code>hashchange</code> navigation across modern single-page apps.</p>
      </article>
      <article class="card">
        <div class="card-num">[ 03 ]</div>
        <h3>Instant Pause &amp; Revert</h3>
        <p>Toggle any rule off in the popup to immediately restore the website's real tab title without reloading the page.</p>
      </article>
      <article class="card">
        <div class="card-num">[ 04 ]</div>
        <h3>Per-Site Permissions</h3>
        <p>Installs with zero access to your websites. Host permission is requested strictly for the individual domains you add.</p>
      </article>
    </section>

    <h2>Supported URL Pattern Formats</h2>
    <table>
      <thead>
        <tr>
          <th>Pattern Example</th>
          <th>What It Matches</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>discord.com</code></td>
          <td>Entire domain and its subdomains (both HTTP and HTTPS).</td>
        </tr>
        <tr>
          <td><code>*.atlassian.net</code></td>
          <td>Wildcard subdomains under a shared base domain.</td>
        </tr>
        <tr>
          <td><code>localhost:3000</code></td>
          <td>Local development servers with an explicit port.</td>
        </tr>
        <tr>
          <td><code>https://app.com/chat/*</code></td>
          <td>Specific path prefixes and wildcard routes (longest matching rule wins).</td>
        </tr>
      </tbody>
    </table>
  `;

  return renderLayout({
    title: `${CONFIG.brand} — Zero-Flicker Chrome Tab Renamer`,
    description: CONFIG.tagline,
    activePath: "/",
    body
  });
}

/**
 * Renders the Privacy Policy page (/privacy).
 * @returns {string}
 */
function renderPrivacyPage() {
  const body = `
    <section class="hero">
      <span class="eyebrow">[ PRIVACY POLICY &bull; EFFECTIVE ${esc(CONFIG.effectiveDate.toUpperCase())} ]</span>
      <h1>Privacy Policy</h1>
      <p class="lead">${esc(CONFIG.brand)} is designed for strict local privacy. We do not collect, transmit, sell, or share any personal data or browsing history.</p>
    </section>

    <div class="prose-card">
      <h3>1. Local On-Device Storage</h3>
      <p>The URL patterns and custom tab titles you create are stored exclusively on your own device using Chrome's <code>chrome.storage.local</code> API.</p>
      <p>Your rules are never uploaded to any developer server, analytics endpoint, or cloud database.</p>
    </div>

    <div class="prose-card">
      <h3>2. Extension Permissions &amp; Why They Are Used</h3>
      <ul>
        <li><strong><code>activeTab</code>:</strong> Used only when you click the extension icon to read the active tab's URL and pre-fill quick rule suggestions in the popup.</li>
        <li><strong><code>optional_host_permissions (*://*/*)</code>:</strong> Site access is never requested globally at install time. Chrome prompts for permission strictly for the specific domain you choose to add or enable.</li>
        <li><strong><code>scripting</code>:</strong> Registers and runs the title-override script strictly on domains you have explicitly added and granted permission for. The script modifies only tab titles and never reads page content, forms, credentials, or cookies.</li>
        <li><strong><code>storage</code>:</strong> Saves your URL-to-title rules locally across browser restarts.</li>
      </ul>
    </div>

    <div class="prose-card">
      <h3>3. Zero Network Requests &amp; Zero Telemetry</h3>
      <p>${esc(CONFIG.brand)} makes zero external network requests. There are no analytics SDKs, crash trackers, ads, remote scripts, or third-party data recipients.</p>
    </div>

    <div class="prose-card">
      <h3>4. Chrome Web Store Limited Use Compliance</h3>
      <p>The use and processing of information within ${esc(CONFIG.brand)} strictly adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements. Browser data is processed solely on-device to deliver the single disclosed user-facing feature of renaming tab titles on user-selected websites, with zero third-party transfers, zero human access, zero advertising use, and zero data sales.</p>
    </div>

    <div class="prose-card">
      <h3>5. Contact &amp; Updates</h3>
      <p>If this policy changes in a future update, the revised version will be posted at this URL before release. Source code is available at <a href="${esc(CONFIG.githubUrl)}" target="_blank" rel="noopener">${esc(CONFIG.githubUrl)}</a>. Questions can be sent to <a href="mailto:${esc(CONFIG.supportEmail)}">${esc(CONFIG.supportEmail)}</a>.</p>
    </div>
  `;

  return renderLayout({
    title: `Privacy Policy — ${CONFIG.brand}`,
    description: `Privacy Policy and Chrome Web Store Limited Use disclosure for ${CONFIG.brand}.`,
    activePath: "/privacy",
    body
  });
}

/**
 * Renders the Support & FAQ page (/support).
 * @returns {string}
 */
function renderSupportPage() {
  const body = `
    <section class="hero">
      <span class="eyebrow">[ SUPPORT &amp; TROUBLESHOOTING ]</span>
      <h1>Support &amp; FAQ</h1>
      <p class="lead">Need help setting up URL rules or troubleshooting a specific website? Check the quick answers below or reach out directly.</p>
      <div class="cta-row" style="margin-bottom: 0;">
        <a class="btn btn-primary" href="mailto:${esc(CONFIG.supportEmail)}">Email Support</a>
        <a class="btn" href="${esc(CONFIG.githubUrl)}/issues" target="_blank" rel="noopener">GitHub Issues</a>
      </div>
    </section>

    <div class="prose-card" id="install">
      <h3>How To Use</h3>
      <ol>
        <li>Open the website whose tab title keeps changing.</li>
        <li>Click the <strong>${esc(CONFIG.brand)}</strong> icon in Chrome's toolbar (it auto-fills the current domain).</li>
        <li>Enter your desired <strong>Custom Tab Name</strong> and click <strong>Add Rule</strong>.</li>
        <li>Approve Chrome's one-time site permission prompt for that domain. Your tab renames immediately.</li>
      </ol>
    </div>

    <h2>Frequently Asked Questions</h2>

    <div class="prose-card">
      <h3>Why did the popup close when I clicked "Add Rule" on a new site?</h3>
      <p>Chrome automatically closes extension popups whenever the browser displays a native site-permission dialog. Once you click <strong>Allow</strong>, the background service worker finishes saving your rule and renames matching open tabs immediately.</p>
    </div>

    <div class="prose-card">
      <h3>Why can't I rename tabs on chrome:// or the Chrome Web Store?</h3>
      <p>Chrome restricts all extensions from modifying browser-internal pages (<code>chrome://</code>, <code>edge://</code>, <code>about:</code>, or Chrome Web Store pages) for security.</p>
    </div>

    <div class="prose-card">
      <h3>How do I temporarily revert a tab back to its original title?</h3>
      <p>Open the popup and toggle the switch next to the rule off. The website's live title is restored immediately without reloading the tab.</p>
    </div>

    <div class="prose-card">
      <h3>What happens if two rules match the same URL?</h3>
      <p>The longest (most specific) rule pattern wins automatically. For example, <code>github.com/myorg/*</code> overrides <code>github.com</code>.</p>
    </div>

    <div class="prose-card">
      <h3>Contact Support</h3>
      <p>Email: <a href="mailto:${esc(CONFIG.supportEmail)}">${esc(CONFIG.supportEmail)}</a></p>
      <p>GitHub Repository &amp; Issues: <a href="${esc(CONFIG.githubUrl)}" target="_blank" rel="noopener">${esc(CONFIG.githubUrl)}</a></p>
    </div>
  `;

  return renderLayout({
    title: `Support — ${CONFIG.brand}`,
    description: `Support, installation guide, and FAQ for ${CONFIG.brand}.`,
    activePath: "/support",
    body
  });
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" fill="#000"/>
  <rect x="0.5" y="0.5" width="31" height="31" fill="none" stroke="#333"/>
  <rect x="5" y="6" width="13" height="5" fill="#fff"/>
  <rect x="5.5" y="11.5" width="21" height="14" fill="#0a0a0c" stroke="#fff"/>
  <rect x="9" y="17" width="10" height="3" fill="#fff"/>
  <rect x="21" y="14" width="2" height="9" fill="#fff"/>
</svg>`;

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none';"
};

export default {
  /**
   * Cloudflare Worker fetch handler.
   * @param {Request} request
   * @returns {Promise<Response>}
   */
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/favicon.svg") {
      return new Response(FAVICON_SVG, {
        status: 200,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "public, max-age=86400",
          ...SECURITY_HEADERS
        }
      });
    }

    if (path === "/robots.txt") {
      return new Response("User-agent: *\nAllow: /\n", {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=86400"
        }
      });
    }

    let html = null;
    let status = 200;

    if (path === "/" || path === "/index.html") {
      html = renderHomePage();
    } else if (path === "/privacy" || path === "/privacy.html") {
      html = renderPrivacyPage();
    } else if (path === "/support" || path === "/support.html") {
      html = renderSupportPage();
    } else {
      status = 404;
      html = renderLayout({
        title: `404 — ${CONFIG.brand}`,
        description: "Page not found.",
        activePath: "",
        body: `
          <section class="hero">
            <span class="eyebrow">[ 404 NOT FOUND ]</span>
            <h1>Page Not Found</h1>
            <p class="lead">The requested path does not exist.</p>
            <a class="btn btn-primary" href="/">Return Overview</a>
          </section>
        `
      });
    }

    return new Response(request.method === "HEAD" ? null : html, {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": status === 200 ? "public, max-age=3600" : "no-store",
        ...SECURITY_HEADERS
      }
    });
  }
};
