import assert from "node:assert/strict";
import test from "node:test";

import {
  auditTopic,
  auditTopics,
  parseTopicAuditManifest,
  type TopicAuditManifest,
} from "../scripts/topic-audit";
import rawManifest from "../scripts/topic-audit-data.json";
import type { OsmCriteria } from "../src/dataset-criteria";
import { OSM_TOPICS } from "../src/topics";

function manifest(
  deprecated: unknown[] = [],
  synonyms: unknown[] = [],
): TopicAuditManifest {
  const parsed = parseTopicAuditManifest({ deprecated, synonyms });
  assert.ok(parsed);
  return parsed;
}

function deprecatedEntry(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    key: "leisure",
    value: "table_tennis_table",
    note: "old table tag",
    wiki: "https://wiki.openstreetmap.org/wiki/Example",
    checkedOn: "2026-09-10",
    ...overrides,
  };
}

function findingsFor(criteria: OsmCriteria, auditManifest: TopicAuditManifest) {
  return auditTopic("example", criteria, auditManifest);
}

const EMPTY = manifest();

/**
 * Findings for one rule, so a test that is about `exclude` does not have to
 * restate the unrelated notes (such as `broad-missing`) the same criteria
 * always attract.
 */
function ruleFor(
  rule: string,
  criteria: OsmCriteria,
  auditManifest: TopicAuditManifest = EMPTY,
) {
  return findingsFor(criteria, auditManifest).filter(
    (finding) => finding.rule === rule,
  );
}

test("the shipped manifest parses", () => {
  assert.ok(parseTopicAuditManifest(rawManifest));
});

test("manifest parsing rejects malformed entries", () => {
  assert.equal(parseTopicAuditManifest(null), null);
  assert.equal(parseTopicAuditManifest({}), null);
  assert.equal(parseTopicAuditManifest({ deprecated: "old tags", synonyms: [] }), null);
  assert.equal(
    parseTopicAuditManifest({
      deprecated: [{ note: "no key", wiki: "https://x.y/z", checkedOn: "2026-09-10" }],
      synonyms: [],
    }),
    null,
  );
  assert.equal(
    parseTopicAuditManifest({
      deprecated: [{ key: "leisure", wiki: "https://x.y/z", checkedOn: "2026-09-10" }],
      synonyms: [],
    }),
    null,
  );
  assert.equal(
    parseTopicAuditManifest({
      deprecated: [
        {
          key: "leisure",
          note: "n",
          wiki: "https://x.y/z",
          checkedOn: "September 2026",
        },
      ],
      synonyms: [],
    }),
    null,
  );
  assert.equal(
    parseTopicAuditManifest({
      deprecated: [
        { key: "leisure", note: "n", wiki: "not a url", checkedOn: "2026-09-10" },
      ],
      synonyms: [],
    }),
    null,
  );
  assert.equal(
    parseTopicAuditManifest({
      deprecated: [],
      synonyms: [{ key: "access", values: [], note: "n" }],
    }),
    null,
  );

  // An empty manifest is odd but valid: it audits nothing.
  assert.ok(parseTopicAuditManifest({ deprecated: [], synonyms: [] }));
});

test("a deprecated value in the strict selector fails the audit", () => {
  const auditManifest = manifest([deprecatedEntry()]);
  assert.equal(
    findingsFor(
      {
        osmSelector: { tags: { leisure: "pitch" } },
        broadSelector: { tags: { leisure: "table_tennis_table" } },
      },
      auditManifest,
    ).filter((finding) => finding.rule === "deprecated-tag").length,
    0,
    "the relaxed half is where outdated tagging belongs",
  );

  assert.deepEqual(
    ruleFor(
      "deprecated-tag",
      { osmSelector: { tags: { leisure: "table_tennis_table" } } },
      auditManifest,
    ).map((finding) => finding.severity),
    ["error"],
  );
});

test("deprecated tags are flagged wherever they are demanded", () => {
  const auditManifest = manifest([
    deprecatedEntry(),
    deprecatedEntry({ key: "disabled_spaces", value: undefined }),
  ]);

  const cases: Array<[OsmCriteria, boolean]> = [
    [{ osmSelector: { anyValue: { leisure: ["table_tennis_table"] } } }, true],
    // A value-less entry covers the whole key, wherever it is demanded.
    [{ osmSelector: { present: ["disabled_spaces"] } }, true],
    [{ osmSelector: { present: ["leisure"] } }, false],
    [
      {
        osmSelector: {
          tags: { leisure: "pitch" },
          anyOf: [{ tags: { leisure: "table_tennis_table" } }],
        },
      },
      true,
    ],
    [
      {
        osmSelector: { tags: { amenity: "recycling" } },
        broadSelector: { tags: { leisure: "table_tennis_table" } },
      },
      false,
    ],
    [
      {
        osmSelector: { tags: { leisure: "pitch" } },
        tagMapping: { fixed: { leisure: "table_tennis_table" } },
      },
      true,
    ],
    [
      {
        osmSelector: { tags: { amenity: "parking" } },
        tagMapping: { fixed: { amenity: "parking" } },
      },
      false,
    ],
  ];

  for (const [criteria, flagged] of cases) {
    const errors = ruleFor("deprecated-tag", criteria, auditManifest);
    assert.equal(errors.length > 0, flagged, JSON.stringify(criteria.osmSelector));
  }
});

test("excluding a deprecated value is fine; only demanding one is not", () => {
  const auditManifest = manifest([deprecatedEntry()]);
  assert.deepEqual(
    ruleFor(
      "deprecated-tag",
      {
        osmSelector: {
          tags: { leisure: "pitch" },
          exclude: { leisure: ["table_tennis_table"] },
        },
      },
      auditManifest,
    ),
    [],
  );
});

test("a broad that covers nothing new warns; a missing broad notes", () => {
  assert.deepEqual(
    ruleFor("broad-missing", { osmSelector: { tags: { amenity: "toilets" } } }).map(
      (finding) => finding.severity,
    ),
    ["note"],
  );

  assert.deepEqual(
    ruleFor("broad-redundant", {
      osmSelector: { tags: { amenity: "recycling" } },
      broadSelector: { tags: { amenity: "recycling" } },
    }).map((finding) => finding.severity),
    ["warning"],
  );

  assert.equal(
    ruleFor("broad-redundant", {
      osmSelector: { tags: { amenity: "recycling", "recycling:glass": "yes" } },
      broadSelector: { tags: { amenity: "recycling" } },
    }).length,
    0,
  );

  assert.deepEqual(
    ruleFor("broad-not-superset", {
      osmSelector: { tags: { amenity: "drinking_water" } },
      broadSelector: { tags: { drinking_water: "yes" } },
    }).map((finding) => finding.severity),
    ["note"],
  );
});

test("fixed tags must not put back a tag only some branches require", () => {
  const partialBranch: OsmCriteria = {
    osmSelector: {
      tags: { amenity: "recycling" },
      anyOf: [
        { tags: { "recycling:glass_bottles": "yes" } },
        { tags: { "recycling:glass": "yes" } },
      ],
    },
    tagMapping: { fixed: { "recycling:glass_bottles": "yes" } },
  };
  assert.deepEqual(
    ruleFor("fixed-partial-branch", partialBranch).map((finding) => finding.severity),
    ["error"],
  );

  // A fixed tag for something no branch requires is the point of `fixed`.
  assert.equal(
    ruleFor("fixed-partial-branch", {
      osmSelector: {
        tags: { amenity: "recycling" },
        anyOf: [{ tags: { "recycling:glass": "yes" } }],
      },
      tagMapping: { fixed: { recycling_type: "container" } },
    }).length,
    0,
  );

  // Required by the selector's own conditions is universal, so fixed may restate it.
  assert.equal(
    ruleFor("fixed-partial-branch", {
      osmSelector: {
        tags: { amenity: "recycling" },
        anyOf: [{ tags: { "recycling:glass": "yes" } }],
      },
      tagMapping: { fixed: { amenity: "recycling" } },
    }).length,
    0,
  );
});

test("a fixed tag contradicting a universally required value errors", () => {
  assert.deepEqual(
    ruleFor("fixed-conflict", {
      osmSelector: {
        tags: { leisure: "pitch" },
        anyOf: [
          { tags: { sport: "table_tennis" } },
          { tags: { sport: "table_tennis", surface: "concrete" } },
        ],
      },
      tagMapping: { fixed: { sport: "tennis" } },
    }).map((finding) => finding.severity),
    ["error"],
  );

  // A branch that allows several values stays unjudged: the value varies.
  assert.equal(
    ruleFor("fixed-conflict", {
      osmSelector: {
        tags: { leisure: "pitch" },
        anyOf: [
          { anyValue: { sport: ["table_tennis", "tennis"] } },
          { tags: { sport: "table_tennis" } },
        ],
      },
      tagMapping: { fixed: { sport: "table_tennis" } },
    }).length,
    0,
  );
});

test("exclude lists are checked against known synonym groups", () => {
  const auditManifest = manifest(
    [],
    [{ key: "access", values: ["private", "no", "permit"], note: "plural" }],
  );

  const partial = ruleFor(
    "exclude-synonyms",
    {
      osmSelector: {
        tags: { amenity: "bench" },
        exclude: { access: ["private"] },
      },
    },
    auditManifest,
  );
  assert.equal(partial.length, 1);
  assert.match(partial[0].message, /"no", "permit"/);

  assert.equal(
    ruleFor(
      "exclude-synonyms",
      {
        osmSelector: {
          tags: { amenity: "bench" },
          exclude: { access: ["private", "no", "permit"] },
        },
      },
      auditManifest,
    ).length,
    0,
  );

  // No overlap with the group means the exclusion is about something else.
  assert.equal(
    ruleFor(
      "exclude-synonyms",
      {
        osmSelector: {
          tags: { amenity: "bench" },
          exclude: { access: ["customers"] },
        },
      },
      auditManifest,
    ).length,
    0,
  );

  // Relaxed halves and anyOf branches are audited too.
  assert.equal(
    ruleFor(
      "exclude-synonyms",
      {
        osmSelector: { tags: { amenity: "bench" } },
        broadSelector: { exclude: { access: ["private"] } },
      },
      auditManifest,
    ).length,
    1,
  );
  assert.equal(
    ruleFor(
      "exclude-synonyms",
      {
        osmSelector: {
          tags: { amenity: "bench" },
          anyOf: [{ exclude: { access: ["no"] } }],
        },
      },
      auditManifest,
    ).length,
    1,
  );
});

test("the shipped catalog passes its own audit", () => {
  const shipped = parseTopicAuditManifest(rawManifest);
  assert.ok(shipped);
  const findings = auditTopics(OSM_TOPICS, shipped);
  assert.deepEqual(
    findings.filter((finding) => finding.severity !== "note"),
    [],
    JSON.stringify(findings),
  );
});
