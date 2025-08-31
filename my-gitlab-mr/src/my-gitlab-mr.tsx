import { Action, ActionPanel, Color, Icon, List, Toast, showHUD, showToast, getPreferenceValues } from "@raycast/api";
import { exec } from "child_process";
import { useEffect, useState } from "react";
import { promisify } from "util";
import path from "path";

// Adjust to your WORKSPACE root
const { WORKSPACE, GROUPS, REMOTE } = getPreferenceValues();
const execp = promisify(exec);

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
    const WORKSPACEBase = WORKSPACE.replace(/\/sbc$/, "");
    return path.join(WORKSPACEBase, normalizedRepo);
  }
  return path.join(WORKSPACE, normalizedRepo);
}

type MR = {
  id: number; // 113
  repo: string; // repository name relative to group
  title: string;
  source: string; // source branch
  target: string; // target branch
  webUrl?: string; // resolved lazily
  type?: "assignee" | "reviewer";
};

type MRDetailsData = {
  url: string;
  title: string;
  state: string;
  author: string;
  labels: string[];
  assignees: string[];
  reviewers: string[];
  comments: number;
  number: number;
  description: string;
};

export default function Command() {
  const groupOptions = GROUPS.split(';').map((g: string) => g.trim()).filter(Boolean);
  const [selectedGroup, setSelectedGroup] = useState(groupOptions[0]);
  const { isLoading, data, error, reload } = useMRs(selectedGroup);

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
    <List
      searchBarPlaceholder="Search your MRs…"
      isLoading={isLoading}
      searchBarAccessory={
        <List.Dropdown tooltip="Select Group" storeValue={true} onChange={setSelectedGroup} defaultValue={selectedGroup}>
          {groupOptions.map((group: string) => (
            <List.Dropdown.Item key={group} title={group} value={group} />
          ))}
        </List.Dropdown>
      }
    >
      {data?.map((mr) => (
        <List.Item
          key={`${mr.repo}!${mr.id}`}
          title={`${mr.title} (${mr.repo})`}
          subtitle={`${mr.repo}  ·  ${mr.source} ← ${mr.target}`}
          icon={mr.type === "reviewer" ? Icon.Eye : Icon.Hashtag}
          actions={<MRActionPanel mr={mr} onReload={reload} group={selectedGroup} />}
        />
      ))}
      {data && data.length === 0 && (
        <List.EmptyView title="No open MRs assigned to you" description="You're all caught up!" icon={Icon.Stars} />
      )}
    </List>
  );
}

function MRActionPanel({ mr, onReload, group }: { mr: MR; onReload: () => void; group: string }) {
  return (
    <ActionPanel>
      <Action.Push
        title="Show Details"
        target={<MRDetails mr={mr} onReload={onReload} group={group} />}
      />
      <Action
        title="Open in VS Code"
        icon={Icon.Code}
        onAction={() => openRepoInVSCode(mr.repo)}
      />
      <Action.OpenInBrowser
        title="Open in Browser"
        url={`${REMOTE}/${group}/${mr.repo}/-/merge_requests/${mr.id}`}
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
        content={`${REMOTE}/${group}/${mr.repo}/-/merge_requests/${mr.id}`}
      />
      <Action
        title="Refresh"
        shortcut={{ modifiers: ["cmd"], key: "r" }}
        onAction={onReload}
      />
    </ActionPanel>
  );
}

function MRDetails({ mr, onReload, group }: { mr: MR; onReload: () => void; group: string }) {
  const [details, setDetails] = useState<MRDetailsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const url = `${REMOTE}/${group}/${mr.repo}/-/merge_requests/${mr.id}`;

  useEffect(() => {
    async function fetchMRDetails() {
      setIsLoading(true);
      setError(null);
      try {
        const repoPath = getRepoFolder(mr.repo);
        const cmd = `cd "${WORKSPACE}" && /opt/homebrew/bin/glab mr view ${mr.id} --repo ${group}/${mr.repo}`;
        const { stdout } = await execp(cmd.trim(), { maxBuffer: 1024 * 1024 });

        // Parse glab output
        const lines = stdout.split("\n");
        let description = "";
        let isDescription = false;
        const detailsData: MRDetailsData = {
          url: url,
          title: "",
          state: "",
          author: "",
          labels: [],
          assignees: [],
          reviewers: [],
          comments: 0,
          number: mr.id,
          description: ""
        };

        for (const line of lines) {
          if (line.startsWith("--")) {
            isDescription = true;
            continue;
          }
          if (isDescription) {
            description += line + "\n";
            continue;
          }
          const [key, value] = line.split(":\t").map(s => s.trim());
          if (!key || !value) continue;

          switch (key) {
            case "title":
              detailsData.title = value;
              break;
            case "state":
              detailsData.state = value;
              break;
            case "author":
              detailsData.author = value;
              break;
            case "labels":
              detailsData.labels = value.split(",").map(s => s.trim()).filter(Boolean);
              break;
            case "assignees":
              detailsData.assignees = value.split(",").map(s => s.trim()).filter(Boolean);
              break;
            case "reviewers":
              detailsData.reviewers = value.split(",").map(s => s.trim()).filter(Boolean);
              break;
            case "comments":
              detailsData.comments = parseInt(value, 10) || 0;
              break;
            case "url":
              detailsData.url = value;
              break;
          }
        }
        detailsData.description = description.trim();
        setDetails(detailsData);
      } catch (e: any) {
        setError(e);
        await showToast({ style: Toast.Style.Failure, title: "Failed to load MR details", message: e.message });
      } finally {
        setIsLoading(false);
      }
    }
    fetchMRDetails();
  }, [mr.id, mr.repo]);

  if (error) {
    return (
      <List navigationTitle={`!${mr.id} · ${mr.repo}`} isLoading={false}>
        <List.EmptyView
          title="Failed to load MR details"
          description={error.message}
          icon={Icon.ExclamationMark}
        />
      </List>
    );
  }

  return (
    <List navigationTitle={`!${mr.id} · ${mr.repo}`} isLoading={isLoading}>
      {details && (
        <>
          <List.Section title="Merge Request Details">
            <List.Item
              title="URL"
              subtitle={details.url}
              icon={Icon.Link}
              actions={
                <ActionPanel>
                  <Action.OpenInBrowser url={details.url} />
                  <Action.CopyToClipboard content={details.url} />
                </ActionPanel>
              }
            />
            <List.Item
              title={details.title}
              icon={Icon.Text}
            />
            {details.description && (
              <List.Item
                title={details.description}
                icon={Icon.Document}
              />
            )}
            <List.Item
              title="State"
              subtitle={details.state}
              icon={details.title.includes("Draft") ? { source: Icon.Circle, tintColor: Color.Orange } : (details.state === "open" ? { source: Icon.Circle, tintColor: Color.Green } : Icon.Circle)}
            />
            <List.Item
              title="Author"
              subtitle={details.author}
              icon={Icon.Person}
            />
            <List.Item
              title="Assignees"
              subtitle={details.assignees.join(", ") || "None"}
              icon={Icon.TwoPeople}
            />
            <List.Item
              title="Reviewers"
              subtitle={details.reviewers.join(", ") || "None"}
              icon={Icon.Eye}
            />
            <List.Item
              title="Comments"
              subtitle={details.comments.toString()}
              icon={details.comments > 0 ? { source: Icon.Bubble, tintColor: Color.Blue } : Icon.Bubble}
            />
            <List.Item
              title="Labels"
              subtitle={details.labels.join(", ") || "None"}
              icon={Icon.Tag}
            />
          </List.Section>
          <List.Section title="Actions">
            <List.Item
              title="Checkout Source Branch"
              icon={Icon.Download}
              actions={
                <ActionPanel>
                  <Action
                    title="Checkout Source Branch"
                    icon={Icon.Download}
                    onAction={() => checkoutBranch(mr)}
                  />
                </ActionPanel>
              }
            />
            <List.Item
              title="Open Repository Folder"
              icon={Icon.Folder}
              actions={
                <ActionPanel>
                  <Action
                    title="Open Repository Folder"
                    icon={Icon.Folder}
                    onAction={() => openRepoFolder(mr.repo)}
                  />
                </ActionPanel>
              }
            />
            <List.Item
              title="Open in VS Code"
              icon={Icon.Code}
              actions={
                <ActionPanel>
                  <Action
                    title="Open in VS Code"
                    icon={Icon.Code}
                    onAction={() => openRepoInVSCode(mr.repo)}
                  />
                </ActionPanel>
              }
            />
            <List.Item
              title="Refresh"
              icon={Icon.ArrowClockwise}
              actions={
                <ActionPanel>
                  <Action
                    title="Refresh"
                    shortcut={{ modifiers: ["cmd"], key: "r" }}
                    onAction={onReload}
                  />
                </ActionPanel>
              }
            />
          </List.Section>
        </>
      )}
    </List>
  );
}

function useMRs(selectedGroup: string) {
  const [data, setData] = useState<MR[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  async function load() {
    setIsLoading(true);
    setError(null);
    try {
      // Fetch assigned MRs
      const assigned = await listMRs("--assignee=@me", "assignee", selectedGroup);
      // Fetch reviewer MRs
      const reviewing = await listMRs("--reviewer=@me", "reviewer", selectedGroup);
      // Merge, avoid duplicates (by id+repo)
      const all = [...assigned, ...reviewing.filter(r => !assigned.some(a => a.id === r.id && a.repo === r.repo))];
      setData(all);
    } catch (e: any) {
      setError(e);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [selectedGroup]);

  return { data: data ?? [], isLoading, error, reload: load };
}

// Equivalent of your awk parsing, but safer in JS.
// We execute `glab` in WORKSPACE to keep local repo context available.
async function listMRs(flag = "--assignee=@me", type: "assignee" | "reviewer" = "assignee", groupOverride?: string): Promise<MR[]> {
  const group = groupOverride || GROUPS.split(';')[0];
  const cmd = `cd "${WORKSPACE}" && /opt/homebrew/bin/glab mr list -g ${group} ${flag}`;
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
    const sourceMatch = rest.match(/\(([^)]+)\)\s+←\s+\(([^)]+)\)\s*$/);
    const source = sourceMatch ? sourceMatch[1] : "";
    const target = sourceMatch ? sourceMatch[2] : "";

    // 4) Title is rest without the trailing branches
    const title = sourceMatch ? rest.replace(/\([^)]+\)\s+←\s+\([^)]+\)\s*$/, "").trim() : rest.trim();

    mrs.push({ id, repo, title, source, target, type });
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