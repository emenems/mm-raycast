
import { Action, ActionPanel, Clipboard, Color, Icon, List, Toast, showHUD, showToast } from "@raycast/api";
import { exec } from "child_process";
import { homedir } from "os";
import { promisify } from "util";
import path from "path";
const execp = promisify(exec);

// Adjust to your workspace root
const WORKSPACE = "/Users/A103421516/projects/sbc";
const GROUP = "ais/nlp";
const REMOTE = "https://gitlab.devops.telekom.de";

// Normalize repo folder path for all actions
function getRepoFolder(repo: string): string {
  let normalizedRepo = repo;
  if (normalizedRepo.startsWith("projects/")) {
    normalizedRepo = normalizedRepo.replace(/^projects\//, "");
  }
  if (normalizedRepo.startsWith("sbc/")) {
    normalizedRepo = normalizedRepo.replace(/^sbc\//, "");
    return path.join(WORKSPACE, normalizedRepo);
  }
  if (!repo.startsWith("projects/") && !repo.startsWith("sbc/")) {
    const workspaceBase = WORKSPACE.replace(/\/sbc$/, "");
    return path.join(workspaceBase, normalizedRepo);
  }
  return path.join(WORKSPACE, normalizedRepo);
}

type MR = {
  id: number; // 113
  repo: string; // repository name relative to GROUP
  title: string;
  source: string; // source branch
  target: string; // target branch
  webUrl?: string; // resolved lazily
};


export default function Command() {
  const { isLoading, data, error, reload } = useMRs();

  if (error) {
    return (
      <List searchBarPlaceholder="Search your MRs…" isLoading={false}>
        <List.EmptyView
          title="Failed to load MRs"
          description={error.message}
          icon={Icon.ExclamationMark}
        />
      </List>
    );
  }

  return (
    <List searchBarPlaceholder="Search your MRs…" isLoading={isLoading}>
      {data?.map((mr) => (
        <List.Item
          key={`${mr.repo}!${mr.id}`}
          title={mr.title}
          subtitle={`${mr.repo}  ·  ${mr.source} ← ${mr.target}`}
          accessories={[{ tag: `!${mr.id}`, icon: Icon.Hashtag }]}
          actions={<MRActionPanel mr={mr} onReload={reload} />}
        />
      ))}
      {data && data.length === 0 && (
        <List.EmptyView title="No open MRs assigned to you" description="You're all caught up!" icon={Icon.Stars} />
      )}
    </List>
  );
}

function MRActionPanel({ mr, onReload }: { mr: MR; onReload: () => void }) {
  return (
    <ActionPanel>
      <Action.Push
        title="Show Details"
        target={<MRDetails mr={mr} onReload={onReload} />}
      />
      <Action.OpenInBrowser
        title="Open in Browser"
        url={`${REMOTE}/${GROUP}/${mr.repo}/-/merge_requests/${mr.id}`}
      />
      <Action
        title="Checkout Source Branch"
        icon={Icon.Download}
        onAction={() => checkoutBranch(mr)}
      />
      <Action
        title="Open Repository Folder"
        icon={Icon.Folder}
        onAction={() => openRepoFolder(mr.repo)}
      />
      <Action.CopyToClipboard
        title="Copy MR URL"
        content={`${REMOTE}/${GROUP}/${mr.repo}/-/merge_requests/${mr.id}`}
      />
      <Action
        title="Open in VS Code"
        icon={Icon.Code}
        onAction={() => openRepoInVSCode(mr.repo)}
      />
      <Action
        title="Refresh"
        shortcut={{ modifiers: ["cmd"], key: "r" }}
        onAction={onReload}
      />
    </ActionPanel>
  );
}

function MRDetails({ mr, onReload }: { mr: MR; onReload: () => void }) {
  const url = `${REMOTE}/${GROUP}/${mr.repo}/-/merge_requests/${mr.id}`;
  const { details, isLoading, error, reload } = useMRDetails(mr);
  return (
    <List navigationTitle={`!${mr.id} · ${mr.repo}`} isLoading={isLoading}>
      <List.Item
        title={mr.title}
        subtitle={`${mr.source} ← ${mr.target}`}
        accessories={[{ text: url, icon: Icon.Link }]}
        detail={<List.Item.Detail markdown={details || (error ? `**Error:** ${error.message}` : "Loading...")} />}
        actions={
          <ActionPanel>
            <Action.OpenInBrowser url={url} />
            <Action
              title="Checkout Source Branch"
              icon={Icon.Download}
              onAction={() => checkoutBranch(mr)}
            />
            <Action
              title="Open Repository Folder"
              icon={Icon.Folder}
              onAction={() => openRepoFolder(mr.repo)}
            />
            <Action.CopyToClipboard content={url} />
            <Action
              title="Refresh"
              shortcut={{ modifiers: ["cmd"], key: "r" }}
              onAction={reload}
            />
          </ActionPanel>
        }
      />
    </List>
  );
// Fetch MR details using glab mr view
function useMRDetails(mr: MR) {
  const [details, setDetails] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  async function load() {
    setIsLoading(true);
    setError(null);
    try {
      const folder = getRepoFolder(mr.repo);
      // Prefer id, fallback to source branch
      const ref = mr.id ? mr.id : mr.source;
      const cmd = `cd "${folder}" && /opt/homebrew/bin/glab mr view ${ref}`;
      const { stdout } = await execp(cmd, { maxBuffer: 1024 * 1024 });
      setDetails(`
\`\`\`
${stdout.trim()}
\`\`\`
`);
    } catch (e: any) {
      setError(e);
      setDetails("");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mr.id, mr.repo]);

  return { details, isLoading, error, reload: load };
}
}

function useMRs() {
  const [data, setData] = useState<MR[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  async function load() {
    setIsLoading(true);
    setError(null);
    try {
      const list = await listMRs();
      setData(list);
    } catch (e: any) {
      setError(e);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return { data: data ?? [], isLoading, error, reload: load };
}

// Equivalent of your awk parsing, but safer in JS.
// We execute `glab` in WORKSPACE to keep local repo context available.
async function listMRs(): Promise<MR[]> {
  const cmd = `cd "${WORKSPACE}" && /opt/homebrew/bin/glab mr list -g ${GROUP} --assignee=@me`;
  const { stdout } = await execp(cmd, { maxBuffer: 1024 * 1024 });
  const lines = stdout.split("\n");

  const mrs: MR[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/Showing.*open merge requests/i.test(line)) continue;

    // Expected format: !113  ais/nlp/repo-name   Title text ...   (source) ← (target)
    // 1) Extract MR number
    const mrMatch = line.match(/^!([0-9]+)\s+(.*)$/);
    if (!mrMatch) continue;
    const id = Number(mrMatch[1]);
    let rest = mrMatch[2];

    // 2) Remove full path prefix "ais/nlp/" and capture repo
    // rest starts like: "ais/nlp/repo-name  Title ...(branches)"
    const repoMatch = rest.match(/^ais\/nlp\/([^\s]+)\s+(.*)$/);
    if (!repoMatch) continue;
    let repo = repoMatch[1];
    // the repo might include a merge request ID
    if (repo.includes("!")) {
      repo = repo.split("!")[0];
    }
    rest = repoMatch[2];

    // 3) Extract branches: "(source) ← (target)" at the end
    const branchesMatch = rest.match(/\(([^)]+)\)\s+←\s+\(([^)]+)\)\s*$/);
    const source = branchesMatch ? branchesMatch[1] : "";
    const target = branchesMatch ? branchesMatch[2] : "";

    // 4) Title is rest without the trailing branches
    const title = branchesMatch ? rest.replace(/\([^)]+\)\s+←\s+\([^)]+\)\s*$/, "").trim() : rest.trim();

    mrs.push({ id, repo, title, source, target });
  }

  return mrs;
}

async function openRepoFolder(repo: string) {
  const folder = getRepoFolder(repo);
  try {
    await execp(`open "${folder}"`);
  } catch (e: any) {
    await showToast({ style: Toast.Style.Failure, title: "Folder not found", message: folder });
  }
}

// Open repo folder in VS Code
async function openRepoInVSCode(repo: string) {
  const folder = getRepoFolder(repo);
  try {
    await execp(`open -a \"Visual Studio Code\" \"${folder}\"`);
    await execp(`cd \"${folder}\" && code .`);
  } catch (e: any) {
    await showToast({ style: Toast.Style.Failure, title: "VS Code open failed", message: folder });
  }
}

async function checkoutBranch(mr: MR) {
  const repoPath = getRepoFolder(mr.repo);
  const cmd = `
    set -e
    cd "${repoPath}"
    git fetch origin "${mr.source}"
    git checkout "${mr.source}" || git switch -c "${mr.source}" --track "origin/${mr.source}"
    `;
  try {
    await execp(cmd);
    await showHUD(`Checked out ${mr.source}`);
  } catch (e: any) {
    await showToast({ style: Toast.Style.Failure, title: "Checkout failed", message: e.stderr || e.message });
  }
}

// React shim for Raycast runtime
import { useEffect, useState } from "react";
