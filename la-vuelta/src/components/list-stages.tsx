import { List, ActionPanel, Action, Icon } from "@raycast/api";
import GeneralRanking from "./general-ranking";
import StageRanking from "./stage-ranking";
import { parseDate } from "../utils/date";

export default function ListStages({ stages, isLoading, error, today }: {
  stages: any[];
  isLoading: boolean;
  error: Error | null;
  today: Date;
}) {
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
                  {!isRestDay && parseDate(stage.Date) && parseDate(stage.Date)! <= new Date(today.getFullYear(), today.getMonth(), today.getDate()) && (
                    <Action.Push title="Show Stage Ranking" icon={Icon.List} target={<StageRanking stageNumber={stage.Stage} />} />
                  )}
                  <Action.Push title="Show General Ranking" icon={Icon.Trophy} target={<GeneralRanking />} />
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
