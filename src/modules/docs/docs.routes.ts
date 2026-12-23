import { readFileSync } from "fs";
import { join } from "path";
import { Router } from "express";

const router = Router();

const loadSpec = () => {
  const filePath = join(process.cwd(), "docs", "openapi.json");
  return JSON.parse(readFileSync(filePath, "utf8"));
};

router.get("/openapi.json", (_req, res) => {
  try {
    res.type("application/json").send(JSON.stringify(loadSpec(), null, 2));
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to load OpenAPI specification",
    });
  }
});

const docsPage = () => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Bechedaw API Docs</title>
  <style>
    :root { color-scheme: light dark; --bg:#fafafa; --fg:#18181b; --muted:#71717a; --line:#e4e4e7; --accent:#0f766e; }
    @media (prefers-color-scheme: dark) { :root { --bg:#09090b; --fg:#fafafa; --muted:#a1a1aa; --line:#27272a; --accent:#2dd4bf; } }
    * { box-sizing: border-box; }
    body { margin:0; font:15px/1.5 ui-sans-serif, system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--fg); }
    main { max-width:920px; margin:0 auto; padding:32px 20px 80px; }
    h1 { margin:0 0 4px; font-size:28px; letter-spacing:-0.02em; }
    .sub { color:var(--muted); margin-bottom:24px; }
    .bar { display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:24px; }
    input { flex:1; min-width:200px; padding:9px 12px; border:1px solid var(--line); border-radius:8px; background:transparent; color:var(--fg); font:inherit; }
    a { color:var(--accent); }
    h2 { margin:32px 0 12px; font-size:18px; border-bottom:1px solid var(--line); padding-bottom:8px; }
    details { border:1px solid var(--line); border-radius:8px; margin:8px 0; padding:10px 14px; }
    summary { cursor:pointer; display:flex; align-items:center; gap:10px; font-weight:600; list-style:none; }
    summary::-webkit-details-marker { display:none; }
    .method { font-size:11px; font-weight:700; padding:3px 7px; border-radius:5px; text-transform:uppercase; min-width:60px; text-align:center; background:var(--line); }
    .get { color:#0369a1; } .post { color:#15803d; } .patch { color:#b45309; } .delete { color:#b91c1c; }
    .path { font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:13px; font-weight:500; }
    .summary-text { color:var(--muted); font-weight:400; margin-left:auto; }
    .body { margin-top:12px; padding-top:12px; border-top:1px solid var(--line); color:var(--muted); font-size:13px; }
    .body p { margin:6px 0; }
    code { font-family:ui-monospace, SFMono-Regular, Menlo, monospace; background:var(--line); padding:1px 5px; border-radius:4px; color:var(--fg); }
  </style>
</head>
<body>
  <main>
    <h1>Bechedaw API</h1>
    <div class="sub" id="meta"></div>
    <div class="bar">
      <input id="filter" type="search" placeholder="Filter endpoints by path or summary..." />
      <a href="/api/v1/openapi.json">OpenAPI JSON</a>
    </div>
    <div id="content">Loading specification...</div>
  </main>
  <script>
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const methodClass = (m) => ["get", "post", "patch", "delete", "put"].includes(m) ? m : "get";
    fetch("/api/v1/openapi.json").then((r) => r.json()).then((spec) => {
      document.getElementById("meta").textContent = spec.info.title + " v" + spec.info.version + " — " + (spec.servers[0]?.url || "");
      const groups = new Map();
      for (const [path, operations] of Object.entries(spec.paths || {})) {
        for (const [method, op] of Object.entries(operations)) {
          const tag = op.tags?.[0] || "General";
          if (!groups.has(tag)) groups.set(tag, []);
          groups.get(tag).push({ path, method, op });
        }
      }
      const render = (query) => {
        const q = query.trim().toLowerCase();
        let html = "";
        for (const [tag, items] of groups) {
          const matched = items.filter((i) => (i.path + " " + (i.op.summary || "")).toLowerCase().includes(q));
          if (!matched.length) continue;
          html += "<h2>" + esc(tag) + "</h2>";
          for (const i of matched) {
            const auth = (i.op.security || spec.security || []).length ? " · Bearer JWT" : " · Public";
            html += "<details><summary><span class='method " + methodClass(i.method) + "'>" + esc(i.method.toUpperCase()) +
              "</span><span class='path'>" + esc(i.path) + "</span><span class='summary-text'>" + esc(i.op.summary || "") + "</span></summary>" +
              "<div class='body'>" + (i.op.description ? "<p>" + esc(i.op.description) + "</p>" : "") +
              "<p>Auth: " + auth + "</p><p>Responses: " + Object.keys(i.op.responses || {}).map((r) => "<code>" + esc(r) + "</code>").join(" ") + "</p></div></details>";
          }
        }
        document.getElementById("content").innerHTML = html || "<p>No matching endpoints.</p>";
      };
      render("");
      document.getElementById("filter").addEventListener("input", (e) => render(e.target.value));
    }).catch(() => { document.getElementById("content").textContent = "Failed to load /api/v1/openapi.json"; });
  </script>
</body>
</html>`;

router.get("/docs", (_req, res) => {
  res.type("text/html").send(docsPage());
});

export default router;
