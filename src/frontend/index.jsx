import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  CodeBlock,
  Heading,
  Inline,
  SectionMessage,
  Stack,
  Text,
  TextArea,
  Textfield
} from "@forge/react";
import { invoke } from "@forge/bridge";

const App = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [draftMd, setDraftMd] = useState("");
  const [commitMsg, setCommitMsg] = useState("Sync refined SoloMD note to Confluence");
  const [statusMsg, setStatusMsg] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const res = await invoke("getPageBridgeState");
      setData(res);
      if (res?.markdown) setDraftMd(res.markdown);
    } catch (err) {
      setStatusMsg(`Failed to load page state: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleSyncBack() {
    setStatusMsg("Applying SoloMD Markdown update to Confluence...");
    try {
      const res = await invoke("applyMarkdownImport", {
        pageId: data?.page?.id,
        markdown: draftMd,
        commitMessage: commitMsg
      });
      setStatusMsg(`Synced cleanly! New Confluence version v${res.trace.version} (Health Score ${res.audit.healthScore}/100).`);
      await refresh();
    } catch (err) {
      setStatusMsg(`Sync failed: ${err.message}`);
    }
  }

  if (loading) return <Text>Loading SoloMD Knowledge Graph Bridge...</Text>;
  if (!data?.ok) return <SectionMessage appearance="error"><Text>{data?.error || "Unable to read page."}</Text></SectionMessage>;

  const { audit, traces } = data;
  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Inline space="space.100" alignBlock="center">
          <Heading as="h3">SoloMD Vault Bridge</Heading>
          <Badge appearance={audit.healthScore >= 85 ? "added" : "moved"}>
            Graph & Tone Score: {audit.healthScore}/100 ({audit.grade})
          </Badge>
        </Inline>

        <Text>
          Bidirectional Markdown + YAML frontmatter bridge between Confluence Cloud and local-first SoloMD vaults (Rovo Agent & Atlassian MCP enabled).
        </Text>

        {audit.recommendations.length > 0 && (
          <SectionMessage title="Knowledge Graph & Readability Suggestions" appearance="information">
            {audit.recommendations.map((r, i) => <Text key={i}>• {r}</Text>)}
          </SectionMessage>
        )}

        <Heading as="h4">SoloMD Markdown (Editable Round-Trip)</Heading>
        <TextArea value={draftMd} onChange={(e) => setDraftMd(e.target.value)} minimumRows={10} />
        <Textfield label="AutoGit-style Sync Commit Note" value={commitMsg} onChange={(e) => setCommitMsg(e.target.value)} />

        <Inline space="space.100">
          <Button appearance="primary" onClick={handleSyncBack}>Push SoloMD Markdown to Confluence</Button>
          <Button onClick={refresh}>Re-Export from Confluence</Button>
        </Inline>

        {statusMsg && <SectionMessage appearance="confirmation"><Text>{statusMsg}</Text></SectionMessage>}

        <Heading as="h4">Recent Vault Sync Audit Trail ({traces.length})</Heading>
        <CodeBlock
          language="json"
          text={JSON.stringify(traces.slice(0, 4), null, 2)}
        />
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<App />);
