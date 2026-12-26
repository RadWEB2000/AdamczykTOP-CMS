import { fail } from "./site.mjs";
const day = 86400000;
const iso = (n) => new Date(n).toISOString().slice(0, 10);
const row = (date, ...values) => ({
  date,
  values: values.map((v) => (v == null ? null : Number(v))),
});
const pad = (n) => String(n).padStart(2, "0");
const pathId = encodeURIComponent;
export async function download(
  id,
  { from, to, keywords },
  env = process.env,
  send = fetch,
) {
  async function api(url, body, token = env.GOOGLE_TOKEN, headers = {}) {
    let response;
    try {
      response = await send(url, {
        method: body ? "POST" : "GET",
        headers: {
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      fail("Brak połączenia z API. Sprawdź sieć i konfigurację.", 502);
    }
    if (!response.ok)
      fail(
        "API zwróciło HTTP " +
          response.status +
          ". Sprawdź token, uprawnienia, okres i identyfikator.",
        502,
      );
    return response.json();
  }
  const period = { startDate: from, endDate: to };
  const start = Date.parse(from),
    end = Date.parse(to) + day;
  const rows = [];
  switch (id) {
    case "search": {
      const r = await api(
        "https://www.googleapis.com/webmasters/v3/sites/" +
          pathId(env.GSC_SITE) +
          "/searchAnalytics/query",
        { ...period, dimensions: ["date"], rowLimit: 1000 },
      );
      return (r.rows || []).map((x) => row(x.keys[0], x.clicks, x.impressions));
    }
    case "analytics": {
      const r = await api(
        "https://analyticsdata.googleapis.com/v1beta/properties/" +
          pathId(env.GA4_PROPERTY) +
          ":runReport",
        {
          dateRanges: [period],
          dimensions: [{ name: "date" }],
          metrics: ["sessions", "screenPageViews", "keyEvents"].map((name) => ({
            name,
          })),
        },
      );
      return (r.rows || []).map((x) =>
        row(
          x.dimensionValues[0].value.replace(/^(....)(..)(..)$/, "$1-$2-$3"),
          ...x.metricValues.map((m) => m.value),
        ),
      );
    }
    case "business": {
      const metrics = [
        "WEBSITE_CLICKS",
        "CALL_CLICKS",
        "BUSINESS_DIRECTION_REQUESTS",
      ];
      const query = new URLSearchParams();
      for (const m of metrics) query.append("dailyMetrics", m);
      for (const [part, val] of [
        ["start_date", from],
        ["end_date", to],
      ])
        val
          .split("-")
          .forEach((v, i) =>
            query.set(
              "dailyRange." + part + "." + ["year", "month", "day"][i],
              String(Number(v)),
            ),
          );
      const r = await api(
        "https://businessprofileperformance.googleapis.com/v1/locations/" +
          pathId(env.GBP_LOCATION) +
          ":fetchMultiDailyMetricsTimeSeries?" +
          query,
      );
      for (const group of r.multiDailyMetricTimeSeries || [])
        for (const m of group.dailyMetricTimeSeries || []) {
          for (const v of m.timeSeries?.datedValues || []) {
            const { year, month, day } = v.date;
            const date = [year, pad(month), pad(day)].join("-");
            let record = rows.find((x) => x.date === date);
            if (!record) rows.push((record = row(date, null, null, null)));
            record.values[metrics.indexOf(m.dailyMetric)] = Number(
              v.value || 0,
            );
          }
        }
      return rows;
    }
    case "bing": {
      const r = await api(
        "https://www.bing.com/webmaster/api.svc/json/GetRankAndTrafficStats?" +
          new URLSearchParams({ siteUrl: env.BING_SITE, apikey: env.BING_KEY }),
        null,
        null,
      );
      return (r.d || [])
        .map((x) =>
          row(iso(Number(x.Date.match(/\d+/)[0])), x.Clicks, x.Impressions),
        )
        .filter((x) => x.date >= from && x.date <= to);
    }
    case "keywords": {
      const list = String(keywords || "")
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!list.length || list.length > 100)
        fail("Podaj od 1 do 100 fraz oddzielonych przecinkiem.");
      const r = await api(
        "https://googleads.googleapis.com/" +
          pathId(env.ADS_VERSION) +
          "/customers/" +
          pathId(env.ADS_CUSTOMER) +
          ":generateKeywordHistoricalMetrics",
        {
          keywords: list,
          keywordPlanNetwork: "GOOGLE_SEARCH",
          ...(env.ADS_GEO
            ? { geoTargetConstants: ["geoTargetConstants/" + env.ADS_GEO] }
            : {}),
        },
        env.GOOGLE_TOKEN,
        {
          "developer-token": env.ADS_DEVELOPER_TOKEN,
          ...(env.ADS_MANAGER ? { "login-customer-id": env.ADS_MANAGER } : {}),
        },
      );
      const months =
        "JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split(
          " ",
        );
      for (const item of r.results || [])
        for (const m of item.keywordMetrics?.monthlySearchVolumes || []) {
          const date = m.year + "-" + pad(months.indexOf(m.month) + 1) + "-01";
          if (m.monthlySearches != null && date >= from && date <= to)
            rows.push({ ...row(date, m.monthlySearches), keyword: item.text });
        }
      return rows;
    }
    case "youtube": {
      const r = await api(
        "https://youtubeanalytics.googleapis.com/v2/reports?" +
          new URLSearchParams({
            ...period,
            ids: "channel==MINE",
            metrics: "views,likes,comments",
            dimensions: "day",
            sort: "day",
          }),
      );
      return (r.rows || []).map(([d, ...v]) => row(d, ...v));
    }
    case "tiktok": {
      const r = await api(
        "https://open.tiktokapis.com/v2/user/info/?fields=follower_count,likes_count,video_count",
        null,
        env.TIKTOK_TOKEN,
      );
      const u = r.data?.user;
      if (!u)
        fail(
          "Brak dostępu do statystyk TikTok. Sprawdź zakres user.info.stats.",
          502,
        );
      return [
        row(
          new Date().toLocaleDateString("sv-SE"),
          u.follower_count,
          u.likes_count,
          u.video_count,
        ),
      ];
    }
    case "linkedin": {
      const r = await api(
        "https://api.linkedin.com/rest/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=" +
          pathId("urn:li:organization:" + env.LINKEDIN_ORG) +
          "&timeIntervals=(timeRange:(start:" +
          start +
          ",end:" +
          end +
          "),timeGranularityType:DAY)&count=400",
        null,
        env.LINKEDIN_TOKEN,
        {
          "LinkedIn-Version": env.LINKEDIN_VERSION,
          "X-Restli-Protocol-Version": "2.0.0",
        },
      );
      return (r.elements || []).map((x) => {
        const s = x.totalShareStatistics;
        return row(
          iso(x.timeRange.start),
          s.impressionCount,
          s.clickCount,
          s.commentCount,
        );
      });
    }
    case "instagram":
    case "facebook": {
      const ig = id === "instagram";
      const metrics = ig
        ? ["reach"]
        : ["page_views_total", "page_post_engagements"];
      if (end - start > 30 * day) fail("Wybierz maksymalnie 30 dni dla Meta.");
      const r = await api(
        "https://graph.facebook.com/" +
          pathId(env.META_VERSION) +
          "/" +
          pathId(ig ? env.IG_ACCOUNT : env.FB_PAGE) +
          "/insights?" +
          new URLSearchParams({
            metric: metrics.join(","),
            period: "day",
            since: String(start / 1000),
            until: String(end / 1000),
          }),
        null,
        ig ? env.IG_TOKEN : env.FB_TOKEN,
      );
      for (const m of r.data || [])
        for (const v of m.values || []) {
          const date = iso(Date.parse(v.end_time) - day);
          if (date < from || date > to) continue;
          let record = rows.find((x) => x.date === date);
          if (!record)
            rows.push((record = row(date, ...metrics.map(() => null))));
          record.values[metrics.indexOf(m.name)] = Number(v.value);
        }
      return rows;
    }
    default:
      fail("Nieobsługiwane źródło.");
  }
}
