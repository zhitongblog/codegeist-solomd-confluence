import Resolver from "@forge/resolver";
import api, { route, storage } from "@forge/api";
import {
  storageHtmlToSoloMarkdown,
  soloMarkdownToStorageHtml,
  auditSoloMarkdown
} from "./solomd-core";

const SYNC_LOG_KEY = "solomd_sync_traces_v1";

async function fetchConfluencePage(pageId) {
  const res = await api.asUser().requestConfluence(
    route`/wiki/api/v2/pages/${pageId}?body-format=storage`,
    { headers: { Accept: "application/json" } }
  );
  if (!res.ok) {
    throw new Error(`Confluence API read failed (${res.status})`);
  }
  const page = await res.json();
  return {
    id: String(page.id),
    title: page.title || "Untitled",
    version: Number(page.version?.number || 1),
    spaceId: String(page.spaceId || ""),
    html: page.body?.storage?.value || ""
  };
}

async function appendSyncTrace(entry) {
  const current = (await storage.get(SYNC_LOG_KEY)) || [];
  const next = [{ ...entry, timestamp: new Date().toISOString() }, ...current].slice(0, 30);
  await storage.set(SYNC_LOG_KEY, next);
  return next;
}

const resolver = new Resolver();

resolver.define("getPageBridgeState", async ({ context }) => {
  const pageId = context?.extension?.content?.id;
  if (!pageId) return { ok: false, error: "No Confluence page context detected." };
  const page = await fetchConfluencePage(pageId);
  const markdown = storageHtmlToSoloMarkdown({
    id: page.id,
    title: page.title,
    version: page.version,
    spaceKey: page.spaceId,
    html: page.html
  });
  const audit = auditSoloMarkdown(markdown);
  const traces = (await storage.get(SYNC_LOG_KEY)) || [];
  return { ok: true, page, markdown, audit, traces: traces.slice(0, 8) };
});

resolver.define("applyMarkdownImport", async ({ payload, context }) => {
  const pageId = payload?.pageId || context?.extension?.content?.id;
  const markdown = String(payload?.markdown || "");
  const commitMessage = String(payload?.commitMessage || "Synced from SoloMD Vault Bridge");
  return importMarkdownCore({ pageId, markdown, commitMessage });
});

async function importMarkdownCore({ pageId, markdown, commitMessage }) {
  const page = await fetchConfluencePage(pageId);
  const { properties, html } = soloMarkdownToStorageHtml(markdown);
  const nextVersion = page.version + 1;
  const nextTitle = properties.title || page.title;

  const updateRes = await api.asUser().requestConfluence(
    route`/wiki/api/v2/pages/${pageId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        id: pageId,
        status: "current",
        title: nextTitle,
        body: { representation: "storage", value: html },
        version: { number: nextVersion, message: commitMessage }
      })
    }
  );
  if (!updateRes.ok) {
    throw new Error(`Confluence API update failed (${updateRes.status})`);
  }
  const audit = auditSoloMarkdown(markdown);
  const trace = {
    direction: "solomd->confluence",
    pageId,
    title: nextTitle,
    version: nextVersion,
    commitMessage,
    healthScore: audit.healthScore
  };
  await appendSyncTrace(trace);
  return { ok: true, trace, audit };
}

export const handler = resolver.getDefinitions();

export async function exportPageHandler(event) {
  const pageId = event?.payload?.pageId || event?.inputs?.pageId;
  const page = await fetchConfluencePage(pageId);
  const markdown = storageHtmlToSoloMarkdown({
    id: page.id,
    title: page.title,
    version: page.version,
    spaceKey: page.spaceId,
    html: page.html
  });
  await appendSyncTrace({
    direction: "confluence->solomd",
    pageId: page.id,
    title: page.title,
    version: page.version,
    commitMessage: "Exported via Rovo/MCP"
  });
  return { pageId: page.id, title: page.title, version: page.version, markdown };
}

export async function auditPageHandler(event) {
  const payload = event?.payload || event?.inputs || {};
  let markdown = payload.markdown;
  if (!markdown && payload.pageId) {
    const page = await fetchConfluencePage(payload.pageId);
    markdown = storageHtmlToSoloMarkdown({
      id: page.id,
      title: page.title,
      version: page.version,
      spaceKey: page.spaceId,
      html: page.html
    });
  }
  return auditSoloMarkdown(markdown || "");
}

export async function importMarkdownHandler(event) {
  const payload = event?.payload || event?.inputs || {};
  return importMarkdownCore({
    pageId: payload.pageId,
    markdown: payload.markdown,
    commitMessage: payload.commitMessage || "Updated via SoloMD MCP Bridge"
  });
}

export async function syncHistoryHandler(event) {
  const limit = Math.min(30, Math.max(1, Number(event?.payload?.limit || event?.inputs?.limit || 10)));
  const traces = (await storage.get(SYNC_LOG_KEY)) || [];
  return { count: traces.length, traces: traces.slice(0, limit) };
}
