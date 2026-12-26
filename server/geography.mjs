// Read only the geographic catalog and literal examples. No site code runs in the CMS.
export function geography(generated, forms) {
  const start = generated.raw.search(/\{\s*"countries"\s*:/);
  if (start < 0) return () => ({});
  const { countries } = JSON.parse(
    generated.raw.slice(start, generated.raw.lastIndexOf("}") + 1),
  );
  const examples = new Map(
    [
      ...forms.raw.matchAll(
        /city\.name\.pl\s*===\s*'([^']+)'\)\s*\{\s*example\s*=\s*'([^']+)'/g,
      ),
    ].map((m) => [m[1], m[2]]),
  );
  const example = forms.raw.match(/let example\s*=\s*\x60([^\x60]+)\x60/)?.[1];
  const reach = forms.raw.match(
    /const reach\s*=\s*areas\s*\?\s*\x60([^\x60]+)\x60\s*:\s*\x60([^\x60]+)\x60/,
  );
  const nearby = new Map();
  const rad = Math.PI / 180;
  function distance(a, b) {
    const h =
      Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
      Math.cos(a.lat * rad) *
        Math.cos(b.lat * rad) *
        Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(h)));
  }
  for (const { cities } of Object.values(countries))
    for (const city of cities) {
      nearby.set(
        "city:" + city.id,
        cities
          .filter((x) => x !== city)
          .map((x) => ({ x, km: distance(city, x) }))
          .sort((a, b) => a.km - b.km)
          .slice(0, 8),
      );
    }
  return (key, lang, title, inCity) => {
    const near = nearby.get(key) || [];
    if (lang !== "pl")
      return {
        near: near
          .slice(0, 5)
          .map((n) => n.x.name[lang])
          .join(", "),
      };
    const names = near
      .filter((n) => n.km <= 35)
      .map((n) => forms.nodes.get("forms." + n.x.name.pl + ".0")?.value)
      .filter(Boolean)
      .slice(0, 2);
    const areas = new Intl.ListFormat("pl", { type: "disjunction" }).format(
      names,
    );
    const fill = (s) =>
      s?.replaceAll("${inCity}", inCity).replaceAll("${areas}", areas);
    return {
      example: examples.get(title) || fill(example),
      reach: fill(reach?.[areas ? 1 : 2]),
    };
  };
}
