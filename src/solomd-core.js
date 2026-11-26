// Pure deterministic SoloMD <-> Confluence Storage Format converter & knowledge-graph auditor
// Zero external dependencies; runs identically in Forge Node 22 runtime and local unit tests.

const AI_CLICHES = [
  "delve into", "in today's fast-paced world", "game-changer", "synergy",
  "leverage", "paradigm shift", "double-edged sword", "it is worth noting",
  "值得注意的是", "综上所述", "赋能", "抓手", "形成闭环", "降维打击"
];

export function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function unescapeXml(str) {
  return String(str || "")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ");
}

export function parseFrontmatter(markdown) {
  const raw = String(markdown || "");
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { properties: {}, body: raw };
  const props = {};
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (val.startsWith("[") && val.endsWith("]")) {
      props[key] = val.slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else {
      props[key] = val.replace(/^["']|["']$/g, "");
    }
  }
  return { properties: props, body: m[2] };
}

export function serializeFrontmatter(props) {
  const lines = ["---"];
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      lines.push(`${k}: [${v.map((x) => `"${String(x).replace(/"/g, '\\"')}"`).join(", ")}]`);
    } else {
      lines.push(`${k}: "${String(v).replace(/"/g, '\\"')}"`);
    }
  }
  lines.push("---");
  return lines.join("\n");
}

export function storageHtmlToSoloMarkdown({ id, title, version, spaceKey, html, labels = [] }) {
  let body = String(html || "");
  body = body
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**")
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, "**$1**")
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "*$1*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "$1\n\n")
    .replace(/<ac:link[^>]*><ri:page[^>]*ri:content-title="([^"]+)"[^>]*\/><\/ac:link>/gi, "[[$1]]")
    .replace(/<[^>]+>/g, "");

  body = unescapeXml(body).replace(/\n{3,}/g, "\n\n").trim();

  const wikilinks = Array.from(new Set((body.match(/\[\[([^\]]+)\]\]/g) || []).map((w) => w.slice(2, -2).trim())));
  const fm = serializeFrontmatter({
    title: title || "Untitled",
    type: "ConfluencePage",
    status: "synced",
    confluence_id: id || "",
    confluence_space: spaceKey || "",
    confluence_version: version || 1,
    tags: labels,
    related_to: wikilinks
  });

  return `${fm}\n\n${body}\n`;
}

export function soloMarkdownToStorageHtml(markdown) {
  const { properties, body } = parseFrontmatter(markdown);
  const lines = body.split(/\r?\n/);
  const out = [];
  let inList = false;

  if (Object.keys(properties).length > 0) {
    const metaRows = Object.entries(properties)
      .map(([k, v]) => `<tr><th>${escapeXml(k)}</th><td>${escapeXml(Array.isArray(v) ? v.join(", ") : v)}</td></tr>`)
      .join("");
    out.push(`<ac:structured-macro ac:name="info"><ac:rich-text-body><p><strong>SoloMD Knowledge Graph Properties</strong></p><table><tbody>${metaRows}</tbody></table></ac:rich-text-body></ac:structured-macro>`);
  }

  function inlineFormat(txt) {
    return escapeXml(txt)
      .replace(/\[\[([^\]]+)\]\]/g, (_, target) => `<strong>[[${target}]]</strong>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inlineFormat(line.slice(2))}</li>`);
      continue;
    }
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    if (line.startsWith("### ")) out.push(`<h3>${inlineFormat(line.slice(4))}</h3>`);
    else if (line.startsWith("## ")) out.push(`<h2>${inlineFormat(line.slice(3))}</h2>`);
    else if (line.startsWith("# ")) out.push(`<h1>${inlineFormat(line.slice(2))}</h1>`);
    else out.push(`<p>${inlineFormat(line)}</p>`);
  }
  if (inList) out.push("</ul>");

  return { properties, html: out.join("\n") };
}

export function auditSoloMarkdown(markdown) {
  const { properties, body } = parseFrontmatter(markdown);
  const wikilinks = Array.from(new Set((body.match(/\[\[([^\]]+)\]\]/g) || []).map((w) => w.slice(2, -2).trim())));
  const headings = (body.match(/^#{1,3}\s+.+$/gm) || []).length;
  const wordCount = body.replace(/\s+/g, " ").trim().split(/\s+/).filter(Boolean).length;

  const missingProperties = ["type", "status", "tags"].filter((k) => {
    const v = properties[k];
    return !v || (Array.isArray(v) && v.length === 0);
  });

  const lower = body.toLowerCase();
  const clicheHits = AI_CLICHES.filter((c) => lower.includes(c.toLowerCase()));

  let score = 100;
  score -= missingProperties.length * 10;
  score -= Math.min(30, clicheHits.length * 8);
  if (wikilinks.length === 0) score -= 10;
  if (headings === 0) score -= 10;
  score = Math.max(10, Math.min(100, score));

  const recommendations = [];
  if (missingProperties.length) recommendations.push(`Add SoloMD frontmatter fields: ${missingProperties.join(", ")}`);
  if (wikilinks.length === 0) recommendations.push("Add [[wikilinks]] or typed related_to properties to connect this note to your knowledge graph.");
  if (clicheHits.length) recommendations.push(`Remove AI-tone cliches (${clicheHits.join(", ")}) for sharper human readability.`);
  if (headings === 0) recommendations.push("Structure the document with Markdown headings (# / ##) for cleaner Confluence TOC rendering.");

  return {
    healthScore: score,
    grade: score >= 85 ? "Publication Ready" : (score >= 65 ? "Needs Minor Polish" : "Graph & Tone Gaps"),
    wordCount,
    headings,
    wikilinks,
    properties,
    missingProperties,
    clicheHits,
    recommendations
  };
}
