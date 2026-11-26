# SoloMD Vault Bridge for Confluence (Codegeist 2026)

> **Track:** Business Teams ($15,000) + Bonus: Best Rovo Agent ($1,500) & Best Atlassian MCP ($1,500)

**SoloMD Vault Bridge** connects Atlassian **Confluence Cloud** with **[SoloMD](https://solomd.app)** (*the local-first, agent-native Markdown knowledge-graph editor*).

## Key Capabilities
- **Confluence Content Byline Panel (Forge UI Kit 2)**: Export any Confluence page into clean SoloMD Markdown with YAML frontmatter (`type`, `status`, `confluence_id`, `confluence_version`, `tags`, `related_to`) and `[[wikilinks]]`, edit inline, and push back with AutoGit-style version notes.
- **Knowledge-Graph & AI-Tone Readability Auditor**: Scores every page (0–100) for frontmatter completeness, graph link density, heading structure, and English/CJK AI-cliché noise.
- **Rovo Agent (`solomd-confluence-agent`) + Atlassian MCP (`rovo:mcp`)**: Exposes 4 governed Forge actions (`export-page-to-solomd-markdown`, `audit-page-frontmatter-and-links`, `import-solomd-markdown-to-page`, `get-vault-sync-history`) directly to Rovo Studio and external MCP clients (including `solomd-mcp`).

## Quick Verification
```bash
npm install
npm test
forge lint
forge register
forge deploy
forge install
```
