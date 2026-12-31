import { useState, type ReactNode } from "react";
import { ChevronRight, MapPin, PenLine, Plus } from "lucide-react";
import { Filter, LangTabs } from "./parts";
import { SeoIcon, pageSeo } from "./seo";
import {
  BulkBar,
  BulkButtons,
  BulkDocs,
  toggled,
  type Operation,
} from "./bulk";
import {
  type Action,
  type Doc,
  type Lang,
  type State,
  allPages,
  newDistrict,
  versionsOf,
} from "./model";

// Rozwinięte gałęzie zostają po powrocie z edytora.
const memory = { lang: "pl" as Lang, open: null as Set<string> | null };

function Row({
  level,
  title,
  note,
  doc,
  state,
  expanded,
  toggle,
  edit,
  add,
  selected,
  select,
  children,
}: {
  level: number;
  title: string;
  note: string;
  doc: Doc;
  state: State;
  /** undefined: gałąź bez elementów */
  expanded?: boolean;
  toggle: () => void;
  edit?: () => void;
  add?: () => void;
  selected: Set<string>;
  select: (ids: Set<string>) => void;
  children?: ReactNode;
}) {
  return (
    <li>
      <div className={"treeRow level" + level}>
        {expanded === undefined ? (
          <span className="icon" />
        ) : (
          <button
            className="icon"
            aria-expanded={expanded}
            aria-label={(expanded ? "Zwiń: " : "Rozwiń: ") + title}
            onClick={toggle}
          >
            <ChevronRight />
          </button>
        )}
        {doc.revision && (
          <input
            type="checkbox"
            className="postCheck"
            aria-label={"Zaznacz " + title}
            checked={selected.has(doc.id)}
            onChange={() => select(toggled(selected, doc.id))}
          />
        )}
        <button className="treeName" onClick={edit || toggle}>
          {level === 0 && <MapPin />}
          <span>
            <b>{title}</b>
            <small>{note}</small>
          </span>
          <small className="treeStatus">
            {doc.revision ? "Własna treść" : "Szablon"}
          </small>
          <SeoIcon result={pageSeo(doc, state)} />
          <PenLine size={16} />
        </button>
        {add && (
          <button
            className="btn"
            aria-label={"Dodaj dzielnicę: " + title}
            onClick={add}
          >
            <Plus />
            Dzielnica
          </button>
        )}
      </div>
      {expanded && <ul>{children}</ul>}
    </li>
  );
}

/** Odmiana po liczebniku: 1 miasto, 2 miasta, 5 miast. */
const count = (n: number, one: string, few: string, many: string) =>
  n +
  " " +
  (n === 1
    ? one
    : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14)
      ? few
      : many);
const cityCount = (n: number) => count(n, "miasto", "miasta", "miast");

export function Locations({
  state,
  act,
  open,
}: {
  state: State;
  act: Action;
  open: (d: Doc) => void;
}) {
  const [lang, setLang] = useState(memory.lang),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [selected, select] = useState(new Set<string>()),
    [bulk, setBulk] = useState<Operation>();
  const pages = allPages(state).filter(
    (d) => d.group === "locations" && d.lang === lang,
  );
  const countries = pages.filter((d) => d.label === "Państwo");
  const [opened, setOpened] = useState(
    () => memory.open || new Set(countries.slice(0, 1).map((c) => c.id)),
  );
  const toggle = (key: string) => {
    const next = new Set(opened);
    if (!next.delete(key)) next.add(key);
    memory.open = next;
    setOpened(next);
  };
  const children = new Map<string, Doc[]>();
  for (const d of pages)
    if (d.parent)
      children.set(d.parent, [...(children.get(d.parent) || []), d]);

  const filtering = !!(q.trim() || status);
  const text = q.trim().toLowerCase();
  const passes = (d: Doc) =>
    !status || (status === "own" ? !!d.revision : !d.revision);
  // Trafienie w kraj, region lub miasto pokazuje też wszystko, co jest niżej.
  const hit = (name: string) => name.toLowerCase().includes(text);
  const tree = countries
    .map((country) => {
      const inCountry = hit(country.title),
        inside = children.get(country.id) || [];
      const regions = inside
        .filter((d) => d.label === "Region")
        .map((region) => {
          const inRegion =
            inCountry || hit(region.title) || hit(region.region || "");
          const cities = inside
            .filter((d) => d.label === "Miasto" && d.region === region.region)
            .map((city) => {
              const inCity = inRegion || hit(city.title);
              const districts = (children.get(city.id) || [])
                .filter((d) => passes(d) && (inCity || hit(d.title)))
                .sort((a, b) => a.title.localeCompare(b.title, lang));
              return { city, districts, own: inCity && passes(city) };
            })
            .filter((c) => c.own || c.districts.length);
          return { region, cities, own: inRegion && passes(region) };
        })
        .filter((r) => r.own || r.cities.length)
        .sort((a, b) => a.region.title.localeCompare(b.region.title, lang));
      return { country, regions, own: inCountry && passes(country) };
    })
    .filter((c) => c.own || c.regions.length);
  // Zaznaczenie obejmuje tylko strony, które przechodzą przez filtr.
  const own = tree
    .flatMap((c) => [
      c.country,
      ...c.regions.flatMap((r) => [
        r.region,
        ...r.cities.flatMap((x) => [x.city, ...x.districts]),
      ]),
    ])
    .filter((d) => d.revision);
  const ids = own.map((d) => d.id);
  const picks = { selected, select };
  const isOpen = (key: string) => filtering || opened.has(key);

  return (
    <section className="panel pad">
      <LangTabs
        id="locations"
        label="Język lokalizacji"
        value={lang}
        change={(l) => {
          memory.lang = l;
          select(new Set());
          setLang(l);
        }}
      />
      <div
        role="tabpanel"
        id="locations-panel"
        aria-labelledby={"locations-tab-" + lang}
      >
        <div className="tools">
          <Filter value={q} change={search} placeholder="Szukaj lokalizacji…" />
          <select
            aria-label="Filtr"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Każda treść</option>
            <option value="own">Własna treść</option>
            <option value="template">Sam szablon</option>
          </select>
        </div>
        <BulkBar
          slice={ids}
          all={ids}
          label={"Zaznacz własne treści (" + ids.length + ")"}
          hint="Pozostałe strony korzystają z szablonu"
          {...picks}
        >
          <BulkButtons actions={["archive", "delete"]} run={setBulk} />
        </BulkBar>
        {!tree.length && <p className="empty">Brak wyników w tym widoku.</p>}
        <ul className="tree" aria-label="Lokalizacje">
          {tree.map(({ country, regions }) => (
            <Row
              key={country.id}
              level={0}
              title={country.title}
              note={
                "Kraj · " +
                count(regions.length, "region", "regiony", "regionów") +
                " · " +
                cityCount(regions.reduce((n, r) => n + r.cities.length, 0))
              }
              state={state}
              {...picks}
              doc={country}
              expanded={regions.length ? isOpen(country.id) : undefined}
              toggle={() => toggle(country.id)}
              edit={() => open(country)}
            >
              {regions.map(({ region, cities }) => (
                <Row
                  key={region.id}
                  level={1}
                  title={region.title}
                  note={"Region · " + cityCount(cities.length)}
                  state={state}
                  {...picks}
                  doc={region}
                  expanded={cities.length ? isOpen(region.id) : undefined}
                  toggle={() => toggle(region.id)}
                  edit={() => open(region)}
                >
                  {cities.map(({ city, districts }) => (
                    <Row
                      key={city.id}
                      level={2}
                      title={city.title}
                      note={
                        "Miasto" +
                        (districts.length
                          ? " · " +
                            count(
                              districts.length,
                              "dzielnica",
                              "dzielnice",
                              "dzielnic",
                            )
                          : "")
                      }
                      state={state}
                      {...picks}
                      doc={city}
                      expanded={districts.length ? isOpen(city.id) : undefined}
                      toggle={() => toggle(city.id)}
                      edit={() => open(city)}
                      add={() => {
                        if (!opened.has(city.id)) toggle(city.id);
                        open(newDistrict(city));
                      }}
                    >
                      {districts.map((d) => (
                        <Row
                          key={d.id}
                          level={3}
                          title={d.title}
                          note={d.label!}
                          state={state}
                          {...picks}
                          doc={d}
                          toggle={() => {}}
                          edit={() => open(d)}
                        />
                      ))}
                    </Row>
                  ))}
                </Row>
              ))}
            </Row>
          ))}
        </ul>
      </div>
      {bulk && (
        <BulkDocs
          rows={own
            .filter((d) => selected.has(d.id))
            .map((doc) => ({
              doc,
              versions: { ...versionsOf(state, doc), [doc.lang]: doc },
            }))}
          posts={false}
          action={bulk}
          act={act}
          done={() => {
            select(new Set());
            setBulk(undefined);
          }}
          close={() => setBulk(undefined)}
        />
      )}
    </section>
  );
}
