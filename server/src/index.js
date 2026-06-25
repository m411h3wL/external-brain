const express = require("express");
const store = require("./store");

const PORT = process.env.PORT || 8765;
const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

function normalizeCapture(body) {
  const term = String(body.term || body.selected_text || "").trim();
  const sourceTitle = String(body.source_title || body.page_title || "").trim();
  const surroundingText = String(body.surrounding_text || "").trim();

  return {
    term,
    meaning: String(body.meaning || body.semantic_definition || "").trim(),
    source_url: String(body.source_url || body.url || "").trim(),
    source_title: sourceTitle,
    surrounding_text: surroundingText,
    user_note: String(body.user_note || "").trim(),
    episodic_context:
      String(body.episodic_context || "").trim() ||
      [sourceTitle, surroundingText].filter(Boolean).join(" - "),
    created_at: String(body.created_at || "").trim() || new Date().toISOString()
  };
}

app.post("/capture", (req, res) => {
  const capture = normalizeCapture(req.body || {});

  if (!capture.term) {
    return res.status(400).json({ error: "term is required" });
  }

  res.status(201).json(store.saveCapture(capture));
});

app.get("/terms", (_req, res) => {
  res.json(store.listTerms());
});

app.get("/terms/:id", (req, res) => {
  const term = store.getTerm(req.params.id);

  if (!term) {
    return res.status(404).json({ error: "term not found" });
  }

  res.json(term);
});

app.put("/terms/:id", (req, res) => {
  const term = store.updateTerm(req.params.id, req.body || {});

  if (!term) {
    return res.status(404).json({ error: "term not found" });
  }

  res.json(term);
});

app.get("/search", (req, res) => {
  res.json(store.searchTerms(req.query.q));
});

app.get("/lookup", (req, res) => {
  const query = String(req.query.q || "").trim();
  const exact = store.findExact(query);

  if (exact) {
    return res.json({ found: true, match_type: "exact", term: exact });
  }

  const matches = store.searchTerms(query);
  res.json({
    found: matches.length > 0,
    match_type: matches.length > 0 ? "partial" : "none",
    term: matches[0] || null,
    matches
  });
});

app.get("/", (_req, res) => {
  res.type("html").send(renderShell());
});

app.get("/term/:id", (_req, res) => {
  res.type("html").send(renderShell());
});

function renderShell() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>External Brain</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f6f7f2;
      --ink: #19201d;
      --muted: #63716b;
      --line: #d6dcd2;
      --panel: #fffefb;
      --accent: #096f63;
      --accent-dark: #07574e;
      --warn: #a45205;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.45;
    }
    header {
      border-bottom: 1px solid var(--line);
      padding: 20px clamp(16px, 4vw, 40px);
      background: var(--panel);
    }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin-bottom: 4px; font-size: clamp(28px, 4vw, 44px); letter-spacing: 0; }
    main {
      display: grid;
      grid-template-columns: minmax(280px, 420px) minmax(0, 1fr);
      gap: 24px;
      padding: 24px clamp(16px, 4vw, 40px);
    }
    input, textarea {
      width: 100%;
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 10px 12px;
      font: inherit;
      background: white;
    }
    input { height: 42px; }
    textarea { min-height: 96px; resize: vertical; }
    button {
      border: 0;
      border-radius: 6px;
      background: var(--accent);
      color: white;
      cursor: pointer;
      font: inherit;
      font-weight: 700;
      min-height: 40px;
      padding: 0 14px;
    }
    button:hover { background: var(--accent-dark); }
    .list, .detail {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .list { overflow: hidden; }
    .term-row {
      display: block;
      padding: 14px 16px;
      color: inherit;
      text-decoration: none;
      border-top: 1px solid var(--line);
    }
    .term-row:first-child { border-top: 0; }
    .term-row:hover { background: #eef7f4; }
    .term-row strong { display: block; overflow-wrap: anywhere; }
    .meta { color: var(--muted); font-size: 13px; }
    .badge {
      display: inline-block;
      margin-top: 8px;
      color: var(--warn);
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .detail { padding: 22px; min-height: 260px; }
    .field { margin-top: 20px; }
    .field h3, label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      color: var(--muted);
      font-weight: 700;
      text-transform: uppercase;
    }
    .actions { display: flex; justify-content: flex-end; margin-top: 14px; }
    a { color: var(--accent); }
    @media (max-width: 760px) {
      main { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header>
    <h1>External Brain</h1>
    <p class="meta">A local lookup table stored at ${escapeForTemplate(store.storePath)}.</p>
  </header>
  <main>
    <section>
      <input id="search" type="search" placeholder="Search saved terms" autocomplete="off">
      <div id="terms" class="list" style="margin-top: 12px;"></div>
    </section>
    <section id="detail" class="detail"></section>
  </main>
  <script>
    const termsEl = document.querySelector("#terms");
    const detailEl = document.querySelector("#detail");
    const searchEl = document.querySelector("#search");

    async function fetchJson(url, options) {
      const response = await fetch(url, options);
      if (!response.ok) throw new Error("Request failed");
      return response.json();
    }

    function escapeHtml(value) {
      return String(value || "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char]));
    }

    function renderTerms(terms) {
      if (!terms.length) {
        termsEl.innerHTML = '<div class="term-row meta">No saved terms yet.</div>';
        return;
      }

      termsEl.innerHTML = terms.map(term => \`
        <a class="term-row" href="/term/\${term.id}" data-id="\${term.id}">
          <strong>\${escapeHtml(term.term)}</strong>
          <span class="meta">\${escapeHtml(term.meaning || "needs definition")}</span>
          \${term.needs_definition ? '<span class="badge">needs definition</span>' : ''}
        </a>
      \`).join("");
    }

    function renderDetail(term) {
      if (!term) {
        detailEl.innerHTML = '<p class="meta">Select a term to inspect or edit its meaning.</p>';
        return;
      }

      detailEl.innerHTML = \`
        <h2>\${escapeHtml(term.term)}</h2>
        <p class="meta">Saved \${escapeHtml(new Date(term.created_at).toLocaleString())}</p>
        <form id="term-form" data-id="\${term.id}">
          <div class="field">
            <label for="meaning">Meaning</label>
            <textarea id="meaning" name="meaning">\${escapeHtml(term.meaning || "needs definition")}</textarea>
          </div>
          <div class="field">
            <label for="episodic_context">Episodic Context</label>
            <textarea id="episodic_context" name="episodic_context">\${escapeHtml(term.episodic_context || "")}</textarea>
          </div>
          <div class="field">
            <label for="user_note">User Note</label>
            <textarea id="user_note" name="user_note">\${escapeHtml(term.user_note || "")}</textarea>
          </div>
          <div class="actions">
            <button type="submit">Save</button>
          </div>
        </form>
        <div class="field">
          <h3>Surrounding Text</h3>
          <p>\${escapeHtml(term.surrounding_text || "")}</p>
        </div>
        <div class="field">
          <h3>Source</h3>
          <p><a href="\${escapeHtml(term.source_url)}" target="_blank" rel="noreferrer">\${escapeHtml(term.source_title || term.source_url || "Open source")}</a></p>
        </div>
      \`;
    }

    async function loadTerms() {
      const query = searchEl.value.trim();
      const terms = await fetchJson(query ? \`/search?q=\${encodeURIComponent(query)}\` : "/terms");
      renderTerms(terms);

      const id = location.pathname.match(/\\/term\\/(\\d+)/)?.[1];
      const selected = id ? terms.find(term => String(term.id) === id) || await fetchJson(\`/terms/\${id}\`) : terms[0];
      renderDetail(selected);
    }

    termsEl.addEventListener("click", async event => {
      const link = event.target.closest("a[data-id]");
      if (!link) return;
      event.preventDefault();
      history.pushState({}, "", link.href);
      renderDetail(await fetchJson(\`/terms/\${link.dataset.id}\`));
    });

    detailEl.addEventListener("submit", async event => {
      const form = event.target.closest("#term-form");
      if (!form) return;
      event.preventDefault();

      const formData = new FormData(form);
      const term = await fetchJson(\`/terms/\${form.dataset.id}\`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meaning: formData.get("meaning"),
          episodic_context: formData.get("episodic_context"),
          user_note: formData.get("user_note")
        })
      });

      renderDetail(term);
      await loadTerms();
    });

    searchEl.addEventListener("input", () => {
      window.clearTimeout(searchEl.searchTimer);
      searchEl.searchTimer = window.setTimeout(loadTerms, 150);
    });

    window.addEventListener("popstate", loadTerms);
    loadTerms().catch(error => {
      detailEl.innerHTML = '<p class="meta">Could not load External Brain data.</p>';
      console.error(error);
    });
  </script>
</body>
</html>`;
}

function escapeForTemplate(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

app.listen(PORT, () => {
  console.log(`External Brain running at http://localhost:${PORT}`);
  console.log(`Saving terms to ${store.storePath}`);
});
