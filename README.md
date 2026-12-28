# Lückenfinder

Find gaps between official open city data and OpenStreetMap, then fix them
**manually** for better data quality. The app compares an official GeoJSON
dataset (e.g. from the Transparenzportal Karlsruhe) against the matching
OpenStreetMap objects (via an Overpass query) and splits the result into five
buckets:

- **Missing in OSM** — official record with no OSM object nearby → go survey and add it.
- **Missing tags** — a nearby OSM object exists but lacks expected tags → check, then add them.
- **Values differ** — a nearby OSM object has every expected key, but OSM and
  the official record disagree on a value (a capacity, an operator) → verify on
  site; either side may be outdated, which also makes this the list worth
  sending back to the publisher.
- **Matched** — present in both, with every expected tag in agreement.
- **Only in OSM** — OSM object with no official match → review (may be valid, may be stale).

That last bucket only carries meaning when the official source lists *every*
object of its kind. Many do not: a city publishes its own car parks while OSM
also holds the supermarket's. Such a dataset says `"exhaustive": false`, and the
app then presents those OSM objects as expected rather than as findings — hidden
by default, and labelled instead of asking for a review.

Nothing is edited automatically and nothing is marked "done". The app only
produces suggestions; a human verifies and edits OSM.

## Using the app

- **Overview** lists a city's datasets with how much of each is in OSM and what
  is open. *Compare all* works through them one at a time.
- **A dataset** opens with its findings as a list beside a map. Filter by result,
  search, or sort by distance from where you are; each finding shows both sources
  side by side and links to iD, JOSM and directions.
- **Analysis**, the dataset's second view, shows how often OSM agrees per tag, how
  far apart the positions lie, gaps per district, and which fields either source
  fills. It also holds the match radius, the CSV and GeoJSON export, and the query
  for Overpass Turbo.
- **My data** adds your own datasets and city packs; **Help** explains the results.

Every view has its own URL, down to a single finding, so it can be shared.

## Tech stack

- **Vite + TypeScript** — static build, deploys to GitHub Pages.
- **React 19** — UI shell (`src/app.tsx`), mounted from `src/main.tsx`.
- **Kern UX** (`@kern-ux/native` + `@kern-ux-annex/kern-react-kit`) — design system.
- **MapLibre GL JS** — map rendering.
- **Flatbush** — spatial index for fast nearest-neighbour matching.
- No backend. Your **custom dataset mappings**, imported cities, settings and the
  counts of each dataset's last comparison stay in `localStorage`; a mapping can
  also travel in a shareable URL hash.
- **English and German UI** — selected automatically from the browser language
  and changeable in the settings.

## Run locally

```bash
nvm use
npm ci
npm run fetch:presets   # caches preset official data into public/presets-data/
npm run dev
```

The project supports Node.js 24 or newer; `.nvmrc` and CI use Node.js 26.
Run `npm run check` for the same
typecheck, test, and production-build verification used on pull requests.

Code quality is handled by Biome:

```bash
npm run quality       # lint, formatting, and import-order checks
npm run quality:fix   # apply safe fixes
npm run format        # format all supported project files
```

`npm run build` produces a static `dist/`. The included GitHub Action builds,
caches preset data, and deploys to Pages on push and weekly.

## Cities

The app shows one city at a time, picked on the overview. The choice is
remembered and reflected in the URL (`?city=karlsruhe`), so a link can open the
app on a specific city. Selecting a city sets the initial map view and narrows
the dataset list; your own custom datasets stay visible in every city.

The comparison engine is city-aware in one narrow way: a city may name its OSM
boundary relation, and OSM-only objects outside it are then dropped instead of
reported (see [`presets/README.md`](presets/README.md#where-does-the-city-end)).
Overpass bounding boxes still come from each dataset's own official data extent,
and matching ignores the boundary.

Distances to OSM ways and relations are measured to their bounding box rather
than their centre, so an official point inside a large playground or car park
matches it at 0 m ("inside the OSM area").

## Setting it up for your own city

You do not need to fork this repo. A **city pack** is a single JSON file — one
city plus its datasets — and there are three ways to use one, in increasing
order of effort:

1. **Import it in the app.** Host the JSON anywhere CORS-enabled and paste its
   URL into *My data → Import a city*, or open
   `?pack=https://example.org/my-city.json` to load it for one visit and be
   offered the chance to keep it. Nothing is forked, built, or reviewed.
2. **Open a pull request** against [`presets/`](presets/) so your city ships
   with the app. This is what a source needs when its server refuses direct
   browser requests: shipped packs get their data cached at build time and
   loaded same-origin.
3. **Fork and self-host** only if you want your own name, domain or selection of
   cities. That takes no code changes, only [`site.config.json`](site.config.json):

   ```json
   {
     "name": "Lückenfinder",
     "cityPacks": "presets",
     "defaultCity": "karlsruhe"
   }
   ```

   Every pack in the `cityPacks` folder ships. Put yours in a folder of your own,
   such as `cities`, so that merging updates from this repo does not add its
   cities to your site. The shared topics stay in `presets/topics.json`.

See [`presets/README.md`](presets/README.md) for the pack format and the
licence checks expected of any source.

## Adding datasets

Two tiers:

- **Presets** are shipped **city packs** in [`presets/`](presets/) — one JSON
  file per city, read-only in the app. Karlsruhe is the pack this project
  started with; any city can be added the same way. Add or change one via a
  **pull request**; see [`presets/README.md`](presets/README.md) for the format.
  A shipped pack also gets its official data cached at build time, which is how
  sources without CORS headers stay usable.
- **Custom** mappings are added in the app (label + GeoJSON URL + optional
  source URL + OSM tags). They are saved to `localStorage`, or you can "Copy
  share link" to share a mapping via URL without saving anything. **Test** runs
  the mapping once without saving and reports how many records each side
  returns.

### Saying what an OSM object should look like

Each mapping pairs a `geojsonUrl` with the OSM criteria an official record is
expected to satisfy. State them declaratively with `osmSelector`:

```jsonc
"osmSelector": {
  "tags": { "amenity": "recycling" },     // ["amenity"="recycling"]
  "anyValue": { "sport": ["table_tennis"] }, // one of these values, semicolon
                                             // lists included
  "present": ["operator"],                 // ["operator"]
  "absent": ["disused"],                   // [!"disused"]
  "exclude": { "access": ["private", "no"] }, // none of these values; a bare
                                              // string means a list of one
  "types": ["node", "way"],                // defaults to ["nwr"]
  "anyOf": [                               // matches if ANY branch matches;
    { "tags": { "recycling:glass": "yes" } },        // each is combined with
    { "tags": { "recycling:glass_bottles": "yes" } } // the conditions above
  ]
}
```

A selector is the single source of truth: it generates the Overpass query, it
decides whether a fetched object satisfies the criteria, and its `tags` become
expected tags automatically — so a query and its expectations cannot drift
apart. A tag only *some* `anyOf` branches require holds for some matches only,
so it is not treated as an expectation; one that every branch requires is.

Exclusions are usually plural: a publicly usable playground is neither
`access=private` nor `access=no` nor `access=permit`, and listing only one of
them lets the others through. Values are compared whole, so excluding `no` never
catches `nozzle`, and a key that is absent altogether satisfies the exclusion.

Add one sparingly, though. An object the strict criteria exclude is rescued by
the relaxed pass only if it is *missing* an expected tag; one that is fully
tagged apart from the excluded value is rescued by neither, and is reported as
missing from OSM although it is right there. Where an exclusion exists only to
keep unwanted objects out of the OSM-only bucket, `"exhaustive": false` does
that without inventing gaps.

Use `anyValue` where OSM allows several values for one key. `sport=table_tennis`
and `sport=table_tennis;basketball` describe the same table, and an exact `tags`
condition would match only the first — reporting the second as missing from OSM.
Because any of the listed values may be the one present, `anyValue` implies no
expected tag; state it in `tagMapping.fixed` if you want one. Expected tags are
themselves checked list-aware, so expecting `sport=table_tennis` is satisfied by
`sport=table_tennis;basketball`.

Datasets in a shipped city pack usually name a **topic** instead of writing any
of this out, so that every city compares the same kind of thing the same way;
see [`presets/README.md`](presets/README.md#topics).

`broadSelector` states relaxed criteria used to spot objects that already exist
in OSM but are missing tags. Paired with `osmSelector` it costs no extra
Overpass request: both sets are fetched in one call and split locally.

For criteria a selector cannot express, `overpassQuery` takes raw Overpass QL
instead (and `broadMatchQuery` the relaxed variant). Supply only the statements
inside the union — the app adds the settings header and the `out` statement —
and use the `{{bbox}}` token, which is replaced with the official data's extent
at run time. Exactly one of `osmSelector` and `overpassQuery` is required.

Official properties can additionally be checked against OSM with `tagMapping`.
Use a property name directly, or an extraction rule when the value is embedded
in a larger string. A `constant` emits a fixed tag value whenever its source
property is present and non-empty:

```ts
tagMapping: {
  fixed: { recycling_type: "container" }, // extras beyond the selector's tags
  fromProps: {
    capacity: "number_of_spaces",
    covered: {
      property: "description",
      extract: "Covered: ([^;]+)",
      values: { ja: "yes", nein: "no" },
    },
    bike_ride: {
      property: "public_transport_stop",
      constant: "yes",
    },
  },
}
```

`extract` uses its first regular-expression capture group. Patterns run on a
linear-time engine ([RE2](https://github.com/google/re2/wiki/Syntax)), because a
pack is untrusted and an ordinary regular expression can be written to freeze
the browser; lookarounds and backreferences are therefore rejected. Missing, empty,
non-scalar, non-matching, and unlisted `values` are ignored. `constant` and
`values` are mutually exclusive. Precedence runs selector tags → `fixed` →
`fromProps`, so a resolved property tag overrides a fixed tag with the same key
and a fixed tag overrides the selector's. An object lacking an
expected tag appears under **Missing tags**; one carrying every expected key
but a different value appears under **Values differ**, which asks for an
on-site check rather than suggesting a fix — either side may be the outdated
one.

`matchRadiusM` (1–2000) sets the radius the dataset is compared at, which the
settings can still override; see
[`presets/README.md`](presets/README.md#how-far-apart-may-a-pair-be). Pairs in
the outer half of the radius are flagged as far apart, and every record missing
from OSM names the nearest object the query returned and why it was not matched
— already paired with another record, beyond the radius, or nearby but outside
the dataset's criteria.

Map only what the source genuinely knows, and only where the tag says something.
A column whose common value merely restates what OSM already assumes — `covered`
on an ordinary bike rack, say — turns nearly every match into a tag difference
and buries the ones worth acting on. Leave those values out of `values` so they
resolve to no tag at all, and use `extract` to drop placeholder values a portal
writes for "unknown", such as a `0` clearance height.

> **CORS note:** preset data is cached same-origin at build time, so it always
> loads. Custom GeoJSON URLs are fetched live in the browser and only work if
> the remote server sends CORS headers — many open-data portals do not.

> **Paging note:** many portals cap a single response (ArcGIS commonly at 1000
> or 2000 records). The app detects a capped response — via
> `exceededTransferLimit`, or `numberMatched`/`totalFeatures` exceeding what
> arrived — and warns, because a truncated extract would report every withheld
> record as missing from OSM. Shipped presets fail the build instead. Fix it by
> adding paging parameters to `geojsonUrl` (`resultRecordCount`/`resultOffset`
> for ArcGIS, `count`/`startIndex` for WFS).

## Licensing — read before mapping

The app **displaying** CC-BY data only needs attribution (handled per dataset).

**Copying** that data into OpenStreetMap is different. OSM is published under
the ODbL, and all CC-BY versions (including 4.0) need an explicit waiver from
the licensor before their data may be incorporated — manual editing does not
remove this requirement. The OSMF provides a ready-made CC-BY 4.0 cover-letter
and waiver template. For the Karlsruhe datasets:

1. Check the OSM wiki Contributors / German import pages — the source may
   already be cleared.
2. If not, send the city the OSMF CC-BY 4.0 waiver request and record the reply
   on the wiki.
3. Coordinate with the German OSM community before doing this systematically.

Framing suggestions as "go verify on the ground and map what you see" (rather
than "copy these coordinates") keeps individual edits on much firmer footing.

## Project layout

```
src/
  main.tsx               entry point: mounts the React app
  app.tsx                React UI shell and app controller (Kern UX)
  components/            React components
  hooks/                 React state and lifecycle hooks
  dom.ts                 required DOM lookup helper
  comparison.ts          comparison workflow and progress reporting
  conflate.ts            result-bucket policy
  matching.ts            one-to-one spatial assignment engine
  tag-matching.ts        tag-mapping evaluation and diffing
  dataset-definition.ts  validation for stored/shared definitions
  city-pack.ts           validation for city packs (city + datasets)
  city-selection.ts      selected city, ?city= URL, per-city dataset view
  pack-fetch.ts          fetching and size-capping remote city packs
  packs.ts               imported pack storage and the merged catalog
  dataset-codec.ts       storage and share-link encode/decode
  stored-list.ts         rewriting stored lists without losing unreadable entries
  capture-pattern.ts     linear-time matching for untrusted `extract` patterns
  constraints.ts         dataset and city-pack payload limits
  custom-dataset.ts      custom dataset definition helpers
  datasets.ts            custom storage + share links + merged registry
  editors.ts             tag-mapping editors
  geo.ts                 geographic helpers
  official.ts            validated GeoJSON loading
  overpass.ts            cancellable Overpass client
  validation.ts          shared runtime type guards for external data
  result-buckets.ts      shared bucket metadata
  route.ts               pages and their URLs
  findings.ts            result as one list: ids, titles, filter, sorting
  detail-fields.ts       readable names and values of source fields and tags
  analysis.ts            figures of the analysis view
  export.ts              CSV and GeoJSON export
  check-queue.ts         one-at-a-time order of comparisons
  check-summaries.ts     remembered counts per dataset
  map.ts, map-layers.ts  MapLibre state and layer rendering
  i18n.ts                English/German strings
  site.ts                the site's name and packs, from site.config.json
  presets.ts             shipped city packs, validated at load
site.config.json         app name, folder of shipped packs, default city
presets/
  <city>.json            one shipped city pack per file
scripts/
  fetch-presets.ts       validated build-time preset cache
  read-site.ts           reads site.config.json and its city packs
  site-plugin.ts         bakes the site into the Vite build
  topic-audit.ts         pure rules for the topic audit
  audit-topics.ts        topic audit CLI; --probe replays shipped datasets
                         against Overpass
  probe-metrics.ts       quality metrics and signals the probe reports
  topic-audit-data.json  deprecated tags and exclusion synonyms it checks
tests/
  *.test.ts              Node test runner regression suite
```

## Notes

- The dev map uses raw OSM raster tiles. For production, switch `MAP_STYLE`
  in `src/map.ts` to a proper vector tile provider to respect the OSM tile
  usage policy.
- JOSM deep links require JOSM running with Remote Control enabled.
- Below the list, a dataset shows when the OSM data was last updated on the Overpass
  server and when the official data was fetched. Overpass responses are reused
  for the rest of the session; **Reload OSM data** asks again, which is how a
  fix you just made shows up (Overpass usually lags OSM by a minute or two).

## License

The application source code is available under the [MIT License](LICENSE).
Dataset and OpenStreetMap content remain subject to their respective licenses;
see [Licensing — read before mapping](#licensing--read-before-mapping).
