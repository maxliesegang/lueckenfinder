import { formatDate, type TranslationKey, t } from "./i18n";
import type { DatasetPoint } from "./types";

/** One readable property of an official record or OSM object. */
export interface DetailField {
  key: string;
  label: string;
  value: string;
  /** Set when the value is a web address. */
  href?: string;
}

const TITLE_KEYS = [
  "name",
  "name:de",
  "name_de",
  "official_name",
  "alt_name",
  "bezeichnung",
  "titel",
  "title",
  "standort",
];

/** Portals often prefix the name column with the kind of object. */
const TITLE_SUFFIX = /_(name|bezeichnung|titel)$/;
/** …but these name somebody or something else. */
const FOREIGN_NAME = /^(betreiber|operator|gruppe|gruppen|strasse|gemeinde)/;

const DISTRICT_KEYS = ["stadtteil", "ortsteil", "bezirk", "district", "addr:suburb"];

const LEADING_KEYS = [
  ...TITLE_KEYS,
  "gruppenname_de",
  "gruppe",
  "category",
  "type",
  "typ",
  "art",
  "amenity",
  "leisure",
  "operator",
  "brand",
  "ref",
  "opening_hours",
  "capacity",
  "access",
  "wheelchair",
  "fee",
  "covered",
  "website",
  "contact:website",
  "phone",
  "contact:phone",
];

const FIELD_LABELS: Record<string, TranslationKey> = {
  access: "field.access",
  amenity: "field.type",
  art: "field.category",
  bicycle_parking: "field.parking",
  brand: "field.brand",
  capacity: "field.capacity",
  category: "field.category",
  "contact:email": "field.email",
  "contact:phone": "field.phone",
  "contact:website": "field.website",
  covered: "field.covered",
  description: "field.description",
  email: "field.email",
  fee: "field.fee",
  gruppenname_de: "field.category",
  leisure: "field.type",
  maxheight: "field.maxheight",
  name: "field.name",
  name_de: "field.name",
  "name:de": "field.name",
  note: "field.note",
  official_name: "field.name",
  official_ref: "field.reference",
  opening_hours: "field.openingHours",
  operator: "field.operator",
  parking: "field.parking",
  phone: "field.phone",
  recycling_type: "field.type",
  ref: "field.reference",
  shop: "field.type",
  sport: "field.type",
  stadtteil: "field.district",
  title: "field.name",
  titel: "field.name",
  tourism: "field.type",
  type: "field.type",
  typ: "field.type",
  website: "field.website",
  wheelchair: "field.wheelchair",
};

export function scalarValue(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "boolean") return t(value ? "value.yes" : "value.no");
  if (Array.isArray(value)) {
    const values = value.flatMap((entry) => scalarValue(entry) ?? []);
    return values.length ? values.join(", ") : null;
  }
  return null;
}

function firstValue(point: DatasetPoint, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = scalarValue(point.props[key]);
    if (value !== null) return value;
  }
  return null;
}

/** What to call an object: its name, or the closest thing its source offers. */
export function pointTitle(point: DatasetPoint): string | null {
  const named = firstValue(point, TITLE_KEYS);
  if (named !== null) return named;
  const nameColumn = Object.keys(point.props).find(
    (key) => TITLE_SUFFIX.test(key) && !FOREIGN_NAME.test(key),
  );
  return (nameColumn && firstValue(point, [nameColumn])) || pointAddress(point);
}

export function pointAddress(point: DatasetPoint): string | null {
  const direct = firstValue(point, ["addr:full", "address", "adresse"]);
  if (direct) return direct;
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(" ");
  const street = join(
    firstValue(point, [
      "addr:street",
      "strasse",
      "straße",
      "street",
      "parkhaus_strasse",
    ]),
    firstValue(point, ["addr:housenumber", "hausnummer", "housenumber"]),
  );
  const city = join(
    firstValue(point, ["addr:postcode", "plz", "postcode", "parkhaus_plz"]),
    firstValue(point, ["addr:city", "ort", "city", "parkhaus_gemeinde"]),
  );
  return [street, city].filter(Boolean).join(", ") || null;
}

export function pointDistrict(point: DatasetPoint): string | null {
  return firstValue(point, DISTRICT_KEYS);
}

export function fieldLabel(key: string): string | null {
  const labelKey = FIELD_LABELS[key];
  return labelKey ? t(labelKey) : null;
}

/** Every readable property, the generally useful ones first. */
export function detailFields(point: DatasetPoint): DetailField[] {
  const rank = new Map(LEADING_KEYS.map((key, index) => [key, index]));
  return Object.entries(point.props)
    .flatMap(([key, raw]) => {
      const value = scalarValue(raw);
      return value === null ? [] : [{ key, value }];
    })
    .sort(
      (a, b) =>
        (rank.get(a.key) ?? LEADING_KEYS.length) -
        (rank.get(b.key) ?? LEADING_KEYS.length),
    )
    .map(({ key, value }) => ({
      key,
      label: fieldLabel(key) ?? key.replaceAll("_", " "),
      value: /^\d{4}-\d{2}-\d{2}T[\d:.]+Z?$/.test(value) ? formatDate(value) : value,
      ...(isWebAddress(value) ? { href: value } : {}),
    }));
}

function isWebAddress(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value) && URL.canParse(value);
}
