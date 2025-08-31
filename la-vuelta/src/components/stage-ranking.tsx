import { List } from "@raycast/api";
import { useEffect, useState } from "react";
import * as cheerio from "cheerio";

interface StageRankingProps {
	stageNumber: string;
}

function StageRanking({ stageNumber }: StageRankingProps) {
	const [rankings, setRankings] = useState<Array<{
		Position: string;
		Bib: string;
		Rider: string;
		Team: string;
		StageTime: string;
		Gap: string;
		Bonus: string;
		Penalty: string;
	}>>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<Error | null>(null);

	useEffect(() => {
		async function fetchRanking() {
			setIsLoading(true);
			setError(null);
			try {
				const url = `https://www.lavuelta.es/en/rankings/stage-${stageNumber}`;
				const res = await fetch(url, {
					headers: {
						"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
					}
				});
				if (!res.ok) throw new Error(`Failed to fetch: ${res.status}`);
				const html = await res.text();
				const $ = cheerio.load(html);
				const rows = $("tr.rankingTables__row");
				const rankingArr: Array<{
					Position: string;
					Bib: string;
					Rider: string;
					Team: string;
					StageTime: string;
					Gap: string;
					Bonus: string;
					Penalty: string;
				}> = [];
				rows.each((_: any, row: any) => {
					const position = $(row).find("td.rankingTables__row__position span").text().trim();
					const profileTd = $(row).find("td.rankingTables__row__profile");
					const name = profileTd.find("a.rankingTables__row__profile--name").text().trim();
					const bib = $(row).find("td.is-alignCenter.hidden").text().trim();
					const team = $(row).find("td.break-line.team a").text().trim();
					const timeTds = $(row).find("td.is-alignCenter.time");
					const stageTime = timeTds.eq(0).text().trim();
					const gap = timeTds.eq(1).text().trim();
					const bonus = timeTds.eq(2).text().trim();
					const penalty = timeTds.eq(3).text().trim();
					if (position && name) {
						rankingArr.push({
							Position: position,
							Bib: bib,
							Rider: name,
							Team: team,
							StageTime: stageTime,
							Gap: gap,
							Bonus: bonus,
							Penalty: penalty
						});
					}
				});
				setRankings(rankingArr);
			} catch (e: any) {
				setError(e);
				setRankings([]);
			} finally {
				setIsLoading(false);
			}
		}
		fetchRanking();
	}, [stageNumber]);

	if (error) {
		return <List navigationTitle="Stage Ranking" isLoading={false}><List.EmptyView title="Failed to load ranking" description={error.message} /></List>;
	}

	return (
		<List navigationTitle="Stage Ranking" isLoading={isLoading} searchBarPlaceholder="Search ranking…">
			{rankings.map((rider, idx) => (
				<List.Item
					key={idx}
					title={`${rider.Position}. ${rider.Rider}`}
					subtitle={`Team: ${rider.Team} | Bib: ${rider.Bib}`}
					accessories={[
						{ text: rider.StageTime, tooltip: "Stage Time" },
						{ text: rider.Gap, tooltip: "Gap" },
						{ text: rider.Bonus, tooltip: "Bonus" },
						{ text: rider.Penalty, tooltip: "Penalty" }
					]}
				/>
			))}
			{rankings.length === 0 && !isLoading && (
				<List.EmptyView title="No ranking found" description="Check the page structure or URL." />
			)}
		</List>
	);
}

export default StageRanking;
