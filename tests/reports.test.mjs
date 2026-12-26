import test from "node:test";
import assert from "node:assert/strict";
import { report, providers, csvRows } from "../server/reports.mjs";
import { download } from "../server/sources.mjs";
test("Każde źródło rozpoznaje swój szablon CSV", () => {
  const sources = providers({});
  assert.equal(sources.length, 10);
  for (const s of sources) {
    const kw = s.id === "keywords";
    const content =
      "\uFEFFData;" +
      (kw ? "Fraza;" : "") +
      s.metrics.join(";") +
      "\r\n2026-03-01;" +
      (kw ? '"SEO; audyt";' : "") +
      s.metrics.map(() => "1,5").join(";");
    assert.deepEqual(
      csvRows(s, content)[0].values,
      s.metrics.map(() => 1.5),
    );
  }
});
test("Aktualizacja daty zachowuje pozostałe kolumny i odrzuca błędny raport", async () => {
  let stored;
  const apply = (csv) =>
    report(
      { id: "search", op: "import", csv },
      () => stored,
      (_, value) => (stored = value),
    );
  await apply("Date,Clicks,Impressions\n2026-03-01,3,44");
  await apply("Data\tKliknięcia\n01.03.2026\t7");
  assert.deepEqual(stored.rows[0].values, [7, 44]);
  await assert.rejects(apply("Date,Clicks\n2026-02-31,0"));
  await assert.rejects(apply("Date,Clicks\n2026-03-01,1\n2026-03-01,2"));
  assert.equal(stored.rows.length, 1);
  assert.deepEqual(stored.rows[0].values, [7, 44]);
});
const date = "2026-03-01",
  time = Date.parse(date);
const meta = (name) => ({
  name,
  values: [{ end_time: "2026-03-02T08:00:00+0000", value: 5 }],
});
const samples = {
  search: [{ rows: [{ keys: [date], clicks: 2, impressions: 11 }] }, [2, 11]],
  analytics: [
    {
      rows: [
        {
          dimensionValues: [{ value: "20260301" }],
          metricValues: [1, 2, 3].map((n) => ({ value: String(n) })),
        },
      ],
    },
    [1, 2, 3],
  ],
  business: [
    {
      multiDailyMetricTimeSeries: [
        {
          dailyMetricTimeSeries: [
            {
              dailyMetric: "WEBSITE_CLICKS",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 3, day: 1 }, value: "8" },
                ],
              },
            },
          ],
        },
      ],
    },
    [8, null, null],
  ],
  bing: [
    { d: [{ Date: "/Date(" + time + "-0700)/", Clicks: 1, Impressions: 6 }] },
    [1, 6],
  ],
  keywords: [
    {
      results: [
        {
          text: "seo",
          keywordMetrics: {
            monthlySearchVolumes: [
              { year: "2026", month: "MARCH", monthlySearches: "8" },
            ],
          },
        },
      ],
    },
    [8],
  ],
  youtube: [{ rows: [[date, 1, 2, 3]] }, [1, 2, 3]],
  linkedin: [
    {
      elements: [
        {
          timeRange: { start: time },
          totalShareStatistics: {
            impressionCount: 12,
            clickCount: 3,
            commentCount: 1,
          },
        },
      ],
    },
    [12, 3, 1],
  ],
  instagram: [{ data: [meta("reach")] }, [5]],
  facebook: [
    { data: [meta("page_views_total"), meta("page_post_engagements")] },
    [5, 5],
  ],
  tiktok: [
    { data: { user: { follower_count: 2, likes_count: 3, video_count: 4 } } },
    [2, 3, 4],
  ],
};
test("Przetwarzanie odpowiedzi API dla dziesięciu źródeł bez połączenia z kontami", async () => {
  for (const [id, [body, expected]] of Object.entries(samples)) {
    const rows = await download(
      id,
      { from: date, to: date, keywords: "seo" },
      { GOOGLE_TOKEN: "test" },
      async (url) => {
        assert.ok(url.startsWith("https://"));
        return { ok: true, json: async () => body };
      },
    );
    assert.deepEqual(rows[0].values, expected, id);
    if (id !== "tiktok") assert.equal(rows[0].date, date);
  }
});
