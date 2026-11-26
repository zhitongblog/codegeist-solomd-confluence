import test from "node:test";
import assert from "node:assert/strict";
import {
  storageHtmlToSoloMarkdown,
  soloMarkdownToStorageHtml,
  auditSoloMarkdown
} from "../src/solomd-core.js";

test("Confluence Storage HTML exports to valid SoloMD Markdown with YAML frontmatter and wikilinks", () => {
  const md = storageHtmlToSoloMarkdown({
    id: "12345",
    title: "Q4 Product Strategy",
    version: 3,
    spaceKey: "PROD",
    labels: ["strategy", "q4"],
    html: '<h2>Overview</h2><p>Linked to <ac:link><ri:page ri:content-title="Roadmap 2026"/></ac:link> and <strong>OKRs</strong>.</p>'
  });
  assert.ok(md.includes('title: "Q4 Product Strategy"'));
  assert.ok(md.includes('confluence_id: "12345"'));
  assert.ok(md.includes("[[Roadmap 2026]]"));
  assert.ok(md.includes("## Overview"));
});

test("SoloMD Markdown round-trips into Confluence Storage HTML with properties table", () => {
  const sample = `---
title: "Agent Architecture"
type: "Spec"
status: "approved"
tags: ["solomd", "mcp"]
---

# Architecture

- Uses [[SoloMD MCP]] for local vaults
- Preserves \`YAML\` frontmatter
`;
  const { properties, html } = soloMarkdownToStorageHtml(sample);
  assert.equal(properties.type, "Spec");
  assert.ok(html.includes("SoloMD Knowledge Graph Properties"));
  assert.ok(html.includes("<h1>Architecture</h1>"));
  assert.ok(html.includes("<code>YAML</code>"));
});

test("Knowledge-graph & readability auditor catches missing frontmatter and AI cliches", () => {
  const weak = "In today's fast-paced world, let us delve into synergy as a game-changer.";
  const weakAudit = auditSoloMarkdown(weak);
  assert.ok(weakAudit.healthScore < 65);
  assert.ok(weakAudit.clicheHits.length >= 3);
  assert.ok(weakAudit.missingProperties.includes("type"));

  const strong = `---
type: "PRD"
status: "active"
tags: ["confluence"]
---

# Checkout Latency Fix

Reduced P99 checkout latency from 840ms to 190ms by linking [[Payment Gateway]] cache telemetry.
`;
  const strongAudit = auditSoloMarkdown(strong);
  assert.ok(strongAudit.healthScore >= 90);
  assert.deepEqual(strongAudit.wikilinks, ["Payment Gateway"]);
});
