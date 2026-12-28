import test from "node:test";
import assert from "node:assert/strict";
import { gscInput, validAddress, searchReport } from "../server/gsc.mjs";
import { createReports } from "../server/report-sync.mjs";
const site = "https://adamczyk.top/";
const detail = { view: "performance", from: "2026-11-30", to: "2026-12-27" };
const stats = { clicks: 4, impressions: 141, ctr: 4 / 141, position: 22.234 };
test("GSC obtains exact totals, dimensions, metadata, sitemaps and saves the snapshot", async () => {
  const data = await searchReport(
    gscInput.parse({ ...detail, maps: true }),
    site,
    "siteOwner",
    async (op, options) => {
      if (op === "maps")
        return {
          sitemap: [{ path: site + "index.xml", isSitemapsIndex: true }],
        };
      if (op === "children") return { sitemap: [{ path: site + "pl.xml" }] };
      const dim = options.dimensions[0];
      assert.equal(options.type, "web");
      if (dim === "date")
        return {
          rows: [{ ...stats, keys: [detail.to] }],
          metadata: { firstIncompleteDate: detail.to },
        };
      if (!dim) return { rows: [stats] };
      if (dim === "searchAppearance") throw Error("Unavailable");
      return { rows: [{ ...stats, keys: ["example"], clicks: 1 }] };
    },
  );
  assert.equal(data.total.ctr, 4 / 141);
  assert.equal(data.tables.query[0].clicks, 1);
  assert.equal(data.tables.date[0].position, 22.234);
  assert.equal(data.incomplete, detail.to);
  assert.ok(data.issues.searchAppearance);
  assert.equal(data.maps[0].children.length, 1);
  let stored;
  const reports = createReports(
    () => stored,
    (_, value) => (stored = value),
    { NEXUS_GOOGLE_SOCKET: "test" },
    async () => ({ rows: [{ date: detail.to, values: [4, 141] }], gsc: data }),
  );
  await reports.request({
    id: "search",
    op: "sync",
    from: detail.from,
    to: detail.to,
  });
  assert.equal(
    (await reports.request({ op: "read", id: "search" })).gsc.total.position,
    stats.position,
  );
});
test("GSC applies filters to the whole report and skips unsupported AI breakdowns", async () => {
  const filters = [{ dimension: "page", operator: "equals", expression: site }];
  const r = await searchReport(
    gscInput.parse({ ...detail, ai: true, filters }),
    site,
    "",
    async (_, q) => {
      assert.deepEqual(q.dimensionFilterGroups[0].filters, filters);
      assert.equal(q.scope, "generativeAi");
      assert.ok(!["query", "searchAppearance"].includes(q.dimensions[0]));
      return { rows: [] };
    },
  );
  assert.equal(r.total, null);
  assert.deepEqual(r.tables.page, []);
  assert.equal(
    gscInput.safeParse({ ...detail, property: "other" }).success,
    false,
  );
});
test("Inspections are scoped to the connected site", async () => {
  for (const url of [
    "https://adamczyk.top.example.com/",
    "http://adamczyk.top/",
    "https://adamczyk.top@bad.test/",
    "file:///tmp/file",
    "https://evil.test",
  ]) {
    assert.equal(validAddress(url, site), false);
    await assert.rejects(
      searchReport({ view: "inspect", url }, site, "", () => assert.fail()),
      { status: 400 },
    );
  }
  assert.equal(validAddress(site + "blog", site), true);
  assert.equal(
    validAddress("https://www.adamczyk.top/", "sc-domain:adamczyk.top"),
    true,
  );
});
