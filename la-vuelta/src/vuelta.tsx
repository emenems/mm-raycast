import GeneralRanking from "./components/general-ranking";
import StageRanking from "./components/stage-ranking";
import { parseDate } from "./utils/date";
import { List, ActionPanel, Action, Icon, showToast, Toast } from "@raycast/api";
import { useEffect, useState } from "react";
import * as cheerio from "cheerio";

const BASE_URL = "https://www.lavuelta.es";
const STAGES_URL = `${BASE_URL}/en/overall-route`;


export default function Command() {
  const { stages, isLoading, error } = useVueltaStages();
  const today = new Date();

  // Split stages into upcoming and past
  const upcoming: typeof stages = [];
  const past: typeof stages = [];
  stages.forEach((stage) => {
    const stageDate = parseDate(stage.Date);
    if (stageDate && stageDate >= new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
      upcoming.push(stage);
    } else {
      past.push(stage);
    }
  });

  if (error) {
    showToast({ style: Toast.Style.Failure, title: "Failed to fetch stages", message: error.message });
  }

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search stages…">
      <List.Section title="General Classification">
        <List.Item
          title="Show General Ranking"
          icon={Icon.Trophy}
          actions={
            <ActionPanel>
              <Action.Push title="Show General Ranking" target={<GeneralRanking />} icon={Icon.Trophy} />
            </ActionPanel>
          }
        />
      </List.Section>
      <List.Section title="Upcoming Stages">
        {upcoming.map((stage) => {
          const startFinishArrow = stage.StartFinish.replace(/>/g, '→');
          const isRestDay = stage.Type.toLowerCase().includes("rest day");
          return (
            <List.Item
              key={stage.Stage}
              title={isRestDay ? stage.Type : `Stage ${stage.Stage}`}
              subtitle={`${stage.Date} · ${stage.Type} · ${startFinishArrow}`}
              accessories={[{ text: stage.Distance }]}
              icon={isRestDay ? Icon.Moon : Icon.Flag}
              keywords={[stage.Type, stage.Date, startFinishArrow]}
              actions={
                <ActionPanel>
                  <Action.OpenInBrowser url={stage.DetailsLink} />
                  <Action.CopyToClipboard content={stage.DetailsLink} />
                  {/* Only show ranking for past/today stages and not rest days */}
                  {!isRestDay && parseDate(stage.Date) && parseDate(stage.Date)! <= new Date(today.getFullYear(), today.getMonth(), today.getDate()) && (
                    <Action.Push title="Show Stage Ranking" icon={Icon.List} target={<StageRanking stageNumber={stage.Stage} />} />
                  )}
                  <Action.Push title="Show General Ranking" icon={Icon.Trophy} target={<GeneralRanking stageNumber={stage.Stage} />} />
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>
      <List.Section title="Past Stages">
        {past.map((stage) => {
          const startFinishArrow = stage.StartFinish.replace(/>/g, '→');
          const isRestDay = stage.Type.toLowerCase().includes("rest day");
          return (
            <List.Item
              key={stage.Stage}
              title={isRestDay ? stage.Type : `Stage ${stage.Stage} (Ended)`}
              subtitle={`${stage.Date} · ${stage.Type} · ${startFinishArrow}`}
              accessories={[{ text: stage.Distance }]}
              icon={isRestDay ? Icon.Moon : { source: Icon.Flag, tintColor: "#888" }}
              keywords={[stage.Type, stage.Date, startFinishArrow]}
              actions={
                <ActionPanel>
                  <Action.OpenInBrowser url={stage.DetailsLink} />
                  <Action.CopyToClipboard content={stage.DetailsLink} />
                  {/* Only show ranking for past/today stages and not rest days */}
                  {!isRestDay && parseDate(stage.Date) && parseDate(stage.Date)! <= new Date(today.getFullYear(), today.getMonth(), today.getDate()) && (
                    <Action.Push title="Show Stage Ranking" icon={Icon.List} target={<StageRanking stageNumber={stage.Stage} />} />
                  )}
                  <Action.Push title="Show General Ranking" icon={Icon.Trophy} target={<GeneralRanking stageNumber={stage.Stage} />} />
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>
      {stages.length === 0 && !isLoading && (
        <List.EmptyView title="No stages found" description="Check the page structure or URL." />
      )}
    </List>
  );
}

function useVueltaStages() {
  const [stages, setStages] = useState<Array<{
    Stage: string;
    Type: string;
    Date: string;
    StartFinish: string;
    Distance: string;
    DetailsLink: string;
  }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    async function fetchStages() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(STAGES_URL, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
          }
        });
        if (!res.ok) throw new Error(`Failed to fetch: ${res.status}`);
        const html = await res.text();
        const $ = cheerio.load(html);
        const generalRaceSection = $("section.generalRace");
        if (!generalRaceSection.length) throw new Error("General race section not found.");
        const table = generalRaceSection.find("table.table.js-extend-target");
        if (!table.length) throw new Error("Stages table not found.");
        const rows = table.find("tbody tr");
        const stagesArr: Array<{
          Stage: string;
          Type: string;
          Date: string;
          StartFinish: string;
          Distance: string;
          DetailsLink: string;
        }> = [];
        rows.each((_: any, row: any) => {
          const cols = $(row).find("td");
          if (cols.length < 6) return;
          const stage = $(cols[0]).text().trim();
          const typeSpan = $(cols[1]).find("span.type");
          const stageType = typeSpan.text().trim();
          const stageDate = $(cols[2]).text().trim();
          const startFinish = $(cols[3]).text().trim();
          const distance = $(cols[4]).text().trim();
          const detailsA = $(cols[5]).find("a");
          const detailsLink = detailsA.length ? BASE_URL + detailsA.attr("href") : "";
          if (stage && stageType) {
            stagesArr.push({
              Stage: stage,
              Type: stageType,
              Date: stageDate,
              StartFinish: startFinish,
              Distance: distance,
              DetailsLink: detailsLink
            });
          }
        });
        setStages(stagesArr);
      } catch (e: any) {
        setError(e);
        setStages([]);
      } finally {
        setIsLoading(false);
      }
    }
    fetchStages();
  }, []);

  return { stages, isLoading, error };
}
