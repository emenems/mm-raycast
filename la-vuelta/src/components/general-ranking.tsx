import { List, ActionPanel, Action, Icon, showToast, Toast } from "@raycast/api";
import { useEffect, useState } from "react";
import * as cheerio from "cheerio";

const BASE_URL = "https://www.lavuelta.es";

interface RankingData {
  position: string;
  bib: string;
  name: string;
  team: string;
  totalTime: string;
  gap: string;
}

// Add optional stageNumber prop
type GeneralRankingProps = {
  stageNumber?: string;
};

function GeneralRanking({ stageNumber }: GeneralRankingProps) {
  const [rankings, setRankings] = useState<RankingData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isCancelled = false;

    async function fetchGeneralRanking() {
      try {
        const baseUrl = BASE_URL;
        const headers = {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        };

        // If stageNumber is provided, build stage-specific URL
        let rankingsUrl = `${baseUrl}/en/rankings`;
        if (stageNumber) {
          rankingsUrl = `${baseUrl}/en/rankings/stage-${stageNumber}`;
        }
        console.log("Fetching rankings from URL:", rankingsUrl);
        // Step 1: Fetch main rankings page with timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

        const resp = await fetch(rankingsUrl, { 
          headers, 
          signal: controller.signal 
        });
        clearTimeout(timeoutId);

        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        }

        const html = await resp.text();
        if (isCancelled) return;
        const $ = cheerio.load(html, { xmlMode: false });

        // Find the correct tab for general or stage ranking
        let tabSelector = 'span.js-tabs-ranking[data-type="g"]';
        const rankingTab = $(tabSelector);
        if (!rankingTab.length) {
          throw new Error("Ranking tab not found.");
        }

        let ajaxStack = rankingTab.attr('data-ajax-stack');
        if (!ajaxStack) {
          throw new Error("AJAX stack not found.");
        }
        $.root().remove();
        ajaxStack = ajaxStack.replace(/&quot;/g, '"');

        let ajaxUrls;
        try {
          ajaxUrls = JSON.parse(ajaxStack);
        } catch (parseError) {
          throw new Error("Failed to parse AJAX stack JSON");
        }

        // For general, use 'itg'; for stage, use 'its'
        let rankingUrl = baseUrl;
        rankingUrl += ajaxUrls['itg'] || '';

        // Step 2: Fetch ranking data
        const controller2 = new AbortController();
        const timeoutId2 = setTimeout(() => controller2.abort(), 10000);
        const respRanking = await fetch(rankingUrl, { headers, signal: controller2.signal });
        clearTimeout(timeoutId2);
        if (!respRanking.ok) {
          throw new Error(`HTTP ${respRanking.status}: ${respRanking.statusText}`);
        }
        const htmlRanking = await respRanking.text();
        if (isCancelled) return;
        const $g = cheerio.load(htmlRanking, { xmlMode: false });
        const rows = $g('tr.rankingTables__row');
        const result: RankingData[] = [];
        const maxRows = Math.min(rows.length, 200);
        for (let i = 0; i < maxRows; i++) {
          if (isCancelled) break;
          const row = rows.eq(i);
          if (!row.length) continue;
          const position = row.find('td.rankingTables__row__position span').first().text().trim();
          const name = row.find('a.rankingTables__row__profile--name').first().text().trim();
          const bib = row.find('td.is-alignCenter.hidden').first().text().trim();
          const team = row.find('td.break-line.team a').first().text().trim();
          const timeTds = row.find('td.is-alignCenter.time');
          const totalTime = timeTds.eq(0).text().trim();
          const gap = timeTds.eq(1).text().trim();
          if (position && name) {
            result.push({ position, bib: bib || '-', name, team: team || 'Unknown', totalTime: totalTime || '-', gap: gap || '-' });
          }
        }
        $g.root().remove();
        if (!isCancelled) {
          setRankings(result);
        }
      } catch (e: any) {
        if (!isCancelled) {
          console.error("Error fetching general ranking:", e);
          if (e.name === 'AbortError') {
            setError("Request timed out. Please try again.");
          } else {
            setError(e.message || "Unknown error occurred");
          }
          showToast({ style: Toast.Style.Failure, title: "Failed to fetch rankings", message: e.message || "Unknown error" });
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }
    fetchGeneralRanking();
    return () => { isCancelled = true; };
  }, [stageNumber, reloadKey]);

  if (loading) return <List isLoading />;
  if (error) {
    return (
      <List>
        <List.Item 
          title="Error occurred" 
          subtitle={error}
          accessories={[{ text: "Try again" }]}
          actions={
            <ActionPanel>
              <Action
                title="Retry"
                icon={Icon.ArrowClockwise}
                onAction={() => {
                  setError(null);
                  setLoading(true);
                  setRankings([]);
                  setReloadKey((k) => k + 1);
                }}
              />
            </ActionPanel>
          }
        />
      </List>
    );
  }
  return (
    <List searchBarPlaceholder="Search rider or team...">
      <List.Section title={`${stageNumber ? `Stage ${stageNumber} Classification` : "General Classification"} (${rankings.length} riders)`}>
        {rankings.map((r, i) => {
          const accessories: List.Item.Accessory[] = [];
          if (r.totalTime && r.totalTime !== '-') accessories.push({ text: r.totalTime });
          if (r.gap && r.gap !== '-') accessories.push({ text: `Gap: ${r.gap}` });
          if (r.bib && r.bib !== '-') accessories.push({ text: `Bib: ${r.bib}` });
          return (
            <List.Item
              key={`general-${r.position}-${r.name}-${i}`}
              title={`${r.position && r.position !== '-' ? r.position : 'Unknown'}. ${r.name || 'Unknown'}`}
              subtitle={r.team}
              accessories={accessories}
              actions={
                <ActionPanel>
                  <Action.OpenInBrowser 
                    url={stageNumber ? `${BASE_URL}/en/stage-${stageNumber}/rankings` : `${BASE_URL}/en/rankings`}
                    title="View Full Rankings"
                  />
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>
    </List>
  );
}

export default GeneralRanking;
