import { z } from "zod";

const dimensions = ["query", "page", "country", "device", "searchAppearance"];
const types = [
  "web",
  "image",
  "video",
  "news",
  "discover",
  "googleNews",
  "webMultimodal",
];
const filter = z.strictObject({
  dimension: z.enum(dimensions),
  operator: z.enum([
    "equals",
    "notEquals",
    "contains",
    "notContains",
    "includingRegex",
    "excludingRegex",
  ]),
  expression: z.string().trim().min(1).max(4096),
});
export const gscInput = z
  .discriminatedUnion("view", [
    z.strictObject({
      view: z.literal("inspect"),
      url: z.string().url().max(2048),
    }),
    z.strictObject({
      view: z.literal("performance"),
      from: z.iso.date(),
      to: z.iso.date(),
      type: z.enum(types).default("web"),
      ai: z.boolean().default(false),
      filters: z.array(filter).max(5).default([]),
      hourly: z.boolean().default(false),
      maps: z.boolean().default(false),
    }),
  ])
  .refine(
    (o) =>
      o.view === "inspect" ||
      (o.from <= o.to &&
        Date.parse(o.to) - Date.parse(o.from) <= 490 * 86400000 &&
        (!o.ai || ["web", "webMultimodal", "discover"].includes(o.type))),
  );
export function validAddress(address, site) {
  try {
    const url = new URL(address);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port
    )
      return false;
    return site === "sc-domain:adamczyk.top"
      ? url.hostname === "adamczyk.top" ||
          url.hostname.endsWith(".adamczyk.top")
      : url.href.startsWith(site);
  } catch {
    return false;
  }
}

const row = (r) => ({
  key: r.keys?.[0] ?? "",
  clicks: r.clicks,
  impressions: r.impressions,
  ctr: r.impressions ? (r.ctr ?? null) : null,
  position: r.impressions && r.position > 0 ? r.position : null,
});
const message = (e) =>
  e.status ? e.message : "Nie można odczytać tego zestawienia.";
async function sitemaps(query) {
  const maps = (await query("maps")).sitemap || [];
  for (const map of maps.filter((m) => m.isSitemapsIndex)) {
    try {
      map.children =
        (await query("children", { index: map.path })).sitemap || [];
    } catch (e) {
      map.issue = message(e);
    }
  }
  return maps;
}

export async function searchReport(input, property, permission, query) {
  if (input.view === "inspect") {
    if (!validAddress(input.url, property))
      throw Object.assign(
        Error("Podaj adres URL należący do usługi " + property),
        { status: 400 },
      );
    const result = await query("inspect", { url: new URL(input.url).href });
    return result.inspectionResult;
  }
  const { from, to, type, ai, hourly, filters } = input;
  const report = {
    property,
    permission,
    from,
    to,
    type,
    ai,
    tables: {},
    issues: {},
    updated: Date.now(),
  };
  const base = {
    startDate: from,
    endDate: to,
    type,
    dataState: "all",
    rowLimit: 25000,
    ...(ai && { scope: "generativeAi" }),
    ...(filters.length && {
      dimensionFilterGroups: [{ groupType: "and", filters }],
    }),
  };
  async function load(dimension) {
    const options = { ...base, dimensions: dimension ? [dimension] : [] };
    if (dimension === "hour") options.dataState = "hourly_all";
    const rows = [];
    while (true) {
      const result = await query("performance", {
        ...options,
        startRow: rows.length,
      });
      if (dimension === "date" || dimension === "hour") {
        const m = result.metadata;
        report.incomplete =
          m?.firstIncompleteDate ||
          m?.first_incomplete_date ||
          m?.firstIncompleteHour ||
          m?.first_incomplete_hour;
      }
      const page = result.rows || [];
      rows.push(...page.map(row));
      if (page.length < base.rowLimit) break;
      // Avoid exhausting the private reporter on large ranges.
      if (rows.length >= 100000) {
        report.issues[dimension] =
          "Wyświetlono pierwsze 100 000 wierszy. Zawęź okres lub dodaj filtr.";
        break;
      }
    }
    return rows;
  }
  const period = hourly ? "hour" : "date";
  report.tables[period] = (await load(period)).sort((a, b) =>
    a.key.localeCompare(b.key),
  );
  report.total = (await load(""))[0] || null;
  const tasks = dimensions.filter((d) => {
    if (d === "query")
      return !ai && !["discover", "googleNews", "webMultimodal"].includes(type);
    if (d === "searchAppearance") return !ai;
    return true;
  });
  if (input.maps) tasks.push("maps");
  // A missing feature must not discard the daily history or the other dimensions.
  async function worker() {
    while (tasks.length) {
      const d = tasks.shift();
      try {
        if (d === "maps") report.maps = await sitemaps(query);
        else report.tables[d] = await load(d);
      } catch (e) {
        report.issues[d] = message(e);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return report;
}
