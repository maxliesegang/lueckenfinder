import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import { MATCH_RADIUS_ERROR } from "./constraints";
import {
  BOUNDARY_UNAVAILABLE,
  BROAD_QUERY_FAILED,
  CLIPBOARD_UNAVAILABLE,
  DATASET_INVALID,
  OFFICIAL_NO_FEATURES,
  OFFICIAL_NO_POINTS,
  OFFICIAL_NOT_FEATURE_COLLECTION,
  OFFICIAL_NOT_JSON,
  OFFICIAL_TIMEOUT,
  OFFICIAL_TOO_LARGE,
  OFFICIAL_TRUNCATED,
  OFFICIAL_UNREACHABLE,
  OVERPASS_INVALID_RESPONSE,
  OVERPASS_TIMEOUT,
} from "./errors";
import {
  PACK_CITY_RESERVED,
  PACK_DATASET_RESERVED,
  PACK_EMPTY,
  PACK_INVALID,
  PACK_LIMIT_REACHED,
  PACK_TOO_LARGE,
  PACK_URL_INVALID,
} from "./pack-errors";

export const SUPPORTED_LANGUAGES = ["en", "de"] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export type Variables = Record<string, string | number>;

const STORAGE_KEY = "lueckenfinder:language";

const en = {
  "app.title": "Lückenfinder — official data vs OpenStreetMap",
  "app.skipToMap": "Skip to map",
  "app.tagline":
    "Find gaps between official open city data and OpenStreetMap — then fix them by hand.",
  "language.label": "Language",
  "theme.label": "Theme",
  "theme.system": "System",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "city.label": "City",
  "city.selectAria": "Select city",
  "dataset.heading": "Dataset",
  "dataset.filter": "Filter…",
  "dataset.filterAria": "Filter datasets",
  "dataset.selectAria": "Select dataset",
  "dataset.empty": "No datasets match.",
  "dataset.customBadge": "custom",
  "dataset.importedBadge": "imported",
  "dataset.sourceLink": "Open data source",
  "pack.heading": "Import a city",
  "pack.explainer":
    "Load a city pack — one city and its datasets — from a URL. The file must be reachable from your browser (CORS).",
  "pack.url": "City pack URL",
  "pack.import": "Import",
  "pack.importing": "Importing…",
  "pack.imported": "Imported {{city}} ({{count}} datasets).",
  "pack.remove": "Remove city",
  "pack.removed": "Removed {{city}}.",
  "pack.importedHeading": "Imported cities",
  "pack.sessionBadge": "from link",
  "pack.keepSession": "Keep this city",
  "error.packInvalid": "That file is not a valid city pack.",
  "error.packTooLarge": "That city pack is too large.",
  "error.packUrl": "Enter an http(s) URL for the city pack.",
  "error.packCityReserved": "That city already ships with the app.",
  "error.packDatasetReserved": "That pack reuses a dataset ID that ships with the app.",
  "error.packLimit": "You have imported the maximum number of cities.",
  "error.packEmpty": "That city pack contains no datasets.",
  "error.packRequest": "The city pack could not be loaded ({{status}}).",
  "legend.heading": "Results",
  "legend.total": "{{count}} features",
  "legend.showAll": "Show all",
  "legend.hideAll": "Hide all",
  "freshness.osm": "OSM data as of {{time}}",
  "freshness.official": "Official data fetched {{time}}",
  "freshness.officialFallback":
    "Official data: stored copy — the source was unreachable when this site was built",
  "freshness.refetchOsm": "Refetch OSM data",
  "controls.addSource": "Add source",
  "controls.collapse": "Collapse panel",
  "controls.expand": "Expand panel",
  "menu.title": "App menu",
  "menu.openAria": "Open app menu",
  "settings.matchRadius": "Match radius",
  "settings.title": "Settings",
  "help.title": "About Lückenfinder",
  "about.disclaimerHeading": "Important",
  "about.disclaimer":
    "Lückenfinder only suggests possible OpenStreetMap changes. It never edits OSM automatically. Verify every find on the ground and check the official data licence before copying anything into OSM.",
  "about.attribution": "Map data © OpenStreetMap contributors",
  "settings.matchRadiusHint":
    "Distance to treat an official point and an OSM object as the same place. Selecting a dataset applies its own default.",
  "actions.compare": "Compare",
  "actions.remove": "Remove",
  "actions.done": "Done",
  "sourceForm.heading": "Dataset source",
  "sourceForm.label": "Label",
  "sourceForm.labelPlaceholder": "e.g. Drinking fountains",
  "sourceForm.geojsonUrl": "Official GeoJSON URL",
  "sourceForm.sourceUrl": "Data source URL (optional)",
  "sourceForm.osmTags": "OSM tags",
  "sourceForm.osmTagsHint":
    "One key=value per line. These generate the Overpass query and the tags each official record is expected to have.",
  "sourceForm.broadTags": "Relaxed OSM tags (optional)",
  "sourceForm.broadTagsHint":
    "Looser tags used to spot objects that already exist in OSM but are missing tags.",
  "sourceForm.overpassQuery": "Overpass query (use {{bboxToken}})",
  "sourceForm.overpassQueryHint":
    "Advanced alternative to OSM tags, for criteria tags cannot express. Union statements only — the app adds the header and the out statement.",
  "sourceForm.testResult": "{{official}} official records, {{osm}} OSM objects.",
  "actions.test": "Test",
  "actions.testing": "Testing…",
  "actions.save": "Save",
  "actions.copyShareLink": "Copy share link",
  "actions.cancel": "Cancel",
  "status.networkError":
    "Could not connect. Check your network and the data source URL.",
  "status.error": "Error: {{message}}",
  "status.warning": "Warning: {{message}}",
  "status.found": "Found {{count}} features in {{seconds}}s.{{warning}}",
  "status.loadingOfficial": "Loading official data…",
  "status.queryingOsm": "Querying OpenStreetMap ({{count}} official points)…",
  "status.checkingPartial": "Checking for partially-tagged OSM objects…",
  "status.comparing": "Comparing…",
  "status.shareCopied": "Share link copied to clipboard.",
  "validation.bboxToken": 'Include the literal "{{bboxToken}}" token in the query.',
  "validation.osmCriteria": "Enter OSM tags or an Overpass query — not both.",
  "validation.tagLines": "Use one key=value per line.",
  "validation.overpassSettings":
    "Remove the [out:…] / [timeout:…] header — the app adds its own.",
  "validation.overpassOut": "Remove the out statement — the app adds its own.",
  "source.customAttribution": "Custom source — verify licence before editing OSM.",
  "error.clipboard": "Clipboard access is not available in this browser.",
  "error.matchRadius": "Match radius must be between 1 and 2,000 metres.",
  "error.noOfficialPoints": "Official dataset has no valid points.",
  "error.officialUnreachable":
    "The official source could not be reached. If this is a custom source, the server may not allow direct browser access (CORS).",
  "error.officialRequest": "The official source answered with status {{status}}.",
  "error.officialTimeout": "The official source took too long to answer.",
  "error.officialTooLarge":
    "The official dataset is too large to compare in the browser.",
  "error.officialNotJson":
    "The official source did not return JSON. Check that the URL requests GeoJSON.",
  "error.officialNotWgs84":
    "The official data contains coordinates that are not WGS84 longitude/latitude (EPSG:4326). Request that coordinate system from the source.",
  "error.invalidOfficialData": "The official GeoJSON data is invalid.",
  "error.invalidOsmData": "OpenStreetMap returned invalid data.",
  "error.overpassReturned": "Overpass returned {{status}}.",
  "error.overpassTimeout": "The Overpass request timed out.",
  "error.invalidDataset": "The dataset definition is invalid.",
  "warning.boundary":
    "The city boundary could not be loaded, so OSM-only results may include objects outside the city.",
  "warning.relaxedQuery":
    "The relaxed OSM query failed, so some missing items may only need tags.",
  "warning.officialTruncated":
    "The official source returned only part of its data, so some results may be wrong. Its URL probably needs paging parameters.",
  "bucket.missing.name": "Missing",
  "bucket.missing.action": "add to OSM",
  "bucket.needsTagging.name": "Missing tags",
  "bucket.needsTagging.action": "check, then add tags",
  "bucket.valueConflicts.name": "Values differ",
  "bucket.valueConflicts.action": "verify on site",
  "bucket.matched.name": "Matched",
  "bucket.matched.action": "tags complete",
  "bucket.onlyInOsm.name": "OSM only",
  "bucket.onlyInOsm.action": "review",
  "bucket.onlyInOsm.partialAction": "expected — source is not a complete list",
  "popup.andMore": "…and {{count}} more",
  "popup.andMoreFields": "{{count}} more fields hidden",
  "popup.tags": "{{count}} tags",
  "popup.mappedTags": "Mapped OSM tags:",
  "popup.officialRecord": "Official record",
  "popup.osmObject": "OSM object",
  "popup.booleanYes": "yes",
  "popup.booleanNo": "no",
  "popup.field.access": "Access",
  "popup.field.address": "Address",
  "popup.field.brand": "Brand",
  "popup.field.capacity": "Capacity",
  "popup.field.category": "Category",
  "popup.field.coordinates": "Coordinates",
  "popup.field.covered": "Covered",
  "popup.field.description": "Description",
  "popup.field.email": "Email",
  "popup.field.fee": "Fee",
  "popup.field.name": "Name",
  "popup.field.note": "Note",
  "popup.field.openingHours": "Opening hours",
  "popup.field.operator": "Operator",
  "popup.field.parking": "Parking",
  "popup.field.phone": "Phone",
  "popup.field.reference": "Reference",
  "popup.field.type": "Type",
  "popup.field.website": "Website",
  "popup.field.wheelchair": "Wheelchair",
  "popup.missingTitle": "Missing in OSM",
  "popup.missingHint": "Go verify on the ground, then add it.",
  "popup.surveyId": "Survey in iD",
  "popup.precreateJosm": "Pre-create in JOSM",
  "popup.matchedTitle": "Matched",
  "popup.key": "Key",
  "popup.official": "Official",
  "popup.expected": "Expected",
  "popup.tagsComplete": "✓ Tags look complete",
  "popup.viewOsm": "View OSM object",
  "popup.editId": "Edit in iD",
  "popup.missingTagsTitle": "Missing tags",
  "popup.missingTagsHint":
    "Tags the official record implies but this OSM object lacks. Check on site, then add:",
  "popup.valueConflictsTitle": "Values differ",
  "popup.valueConflictsHint":
    "OSM and the official record disagree. Either may be outdated — verify on site before changing anything:",
  "popup.osmOnlyTitle": "In OSM only — review",
  "popup.osmOnlyHint":
    "No official match. May be valid (official data isn't exhaustive) or stale. Check before changing.",
  "popup.inspectJosm": "Inspect in JOSM",
  "popup.insideArea": "inside the OSM area",
  "popup.distantHint":
    "Far apart for a pair: check that this is the same object, or whether one position is off.",
  "popup.nearestTitle": "Nearest OSM candidate, {{distance}} m away:",
  "popup.nearest.claimed":
    "already matched to another official record — possibly a duplicate in either source.",
  "popup.nearest.beyondRadius":
    "outside the match radius. If it is the same object, one of the positions is off.",
  "popup.nearest.criteria":
    "within the radius, but it does not meet this dataset's criteria — check its tags.",
  "popup.noNearest": "No OSM object from this comparison nearby.",
  "field.access": "Access",
  "field.brand": "Brand",
  "field.capacity": "Capacity",
  "field.category": "Category",
  "field.coordinates": "Coordinates",
  "field.covered": "Covered",
  "field.description": "Description",
  "field.email": "Email",
  "field.fee": "Fee",
  "field.name": "Name",
  "field.note": "Note",
  "field.openingHours": "Opening hours",
  "field.operator": "Operator",
  "field.parking": "Parking type",
  "field.phone": "Phone",
  "field.reference": "Reference",
  "field.type": "Type",
  "field.website": "Website",
  "field.wheelchair": "Wheelchair",
  "field.maxheight": "Max. height",
  "field.district": "District",
  "value.yes": "yes",
  "value.no": "no",
} as const;

export type TranslationKey = keyof typeof en;

const de: Record<TranslationKey, string> = {
  "app.title": "Lückenfinder — amtliche Daten vs. OpenStreetMap",
  "app.skipToMap": "Zur Karte springen",
  "app.tagline":
    "Finde Lücken zwischen offenen amtlichen Daten und OpenStreetMap — und behebe sie von Hand.",
  "language.label": "Sprache",
  "theme.label": "Darstellung",
  "theme.system": "System",
  "theme.light": "Hell",
  "theme.dark": "Dunkel",
  "city.label": "Stadt",
  "city.selectAria": "Stadt auswählen",
  "dataset.heading": "Datensatz",
  "dataset.filter": "Filtern…",
  "dataset.filterAria": "Datensätze filtern",
  "dataset.selectAria": "Datensatz auswählen",
  "dataset.empty": "Keine passenden Datensätze.",
  "dataset.customBadge": "eigen",
  "dataset.importedBadge": "importiert",
  "pack.heading": "Stadt importieren",
  "pack.explainer":
    "Ein Stadtpaket – eine Stadt mit ihren Datensätzen – über eine URL laden. Die Datei muss aus dem Browser abrufbar sein (CORS).",
  "pack.url": "URL des Stadtpakets",
  "pack.import": "Importieren",
  "pack.importing": "Wird importiert…",
  "pack.imported": "{{city}} importiert ({{count}} Datensätze).",
  "pack.remove": "Stadt entfernen",
  "pack.removed": "{{city}} entfernt.",
  "pack.importedHeading": "Importierte Städte",
  "pack.sessionBadge": "aus Link",
  "pack.keepSession": "Stadt behalten",
  "error.packInvalid": "Diese Datei ist kein gültiges Stadtpaket.",
  "error.packTooLarge": "Dieses Stadtpaket ist zu groß.",
  "error.packUrl": "Bitte eine http(s)-URL für das Stadtpaket angeben.",
  "error.packCityReserved": "Diese Stadt ist bereits in der App enthalten.",
  "error.packDatasetReserved":
    "Dieses Paket verwendet eine Datensatz-ID, die bereits in der App enthalten ist.",
  "error.packLimit": "Die maximale Anzahl importierter Städte ist erreicht.",
  "error.packEmpty": "Dieses Stadtpaket enthält keine Datensätze.",
  "error.packRequest": "Das Stadtpaket konnte nicht geladen werden ({{status}}).",
  "dataset.sourceLink": "Datenquelle öffnen",
  "legend.heading": "Ergebnisse",
  "legend.total": "{{count}} Objekte",
  "legend.showAll": "Alle anzeigen",
  "legend.hideAll": "Alle ausblenden",
  "freshness.osm": "OSM-Stand: {{time}}",
  "freshness.official": "Amtliche Daten abgerufen: {{time}}",
  "freshness.officialFallback":
    "Amtliche Daten: gespeicherte Kopie — die Quelle war beim Erstellen dieser Seite nicht erreichbar",
  "freshness.refetchOsm": "OSM-Daten neu laden",
  "controls.addSource": "Quelle hinzufügen",
  "controls.collapse": "Panel einklappen",
  "controls.expand": "Panel ausklappen",
  "menu.title": "App-Menü",
  "menu.openAria": "App-Menü öffnen",
  "settings.matchRadius": "Abgleichradius",
  "settings.title": "Einstellungen",
  "help.title": "Über Lückenfinder",
  "about.disclaimerHeading": "Wichtig",
  "about.disclaimer":
    "Lückenfinder schlägt nur mögliche OpenStreetMap-Änderungen vor. Die App bearbeitet OSM niemals automatisch. Prüfe jeden Fund vor Ort und kläre die Lizenz der amtlichen Daten, bevor du etwas nach OSM übernimmst.",
  "about.attribution": "Kartendaten © OpenStreetMap-Mitwirkende",
  "settings.matchRadiusHint":
    "Abstand, ab dem ein amtlicher Punkt und ein OSM-Objekt als derselbe Ort gelten. Die Auswahl eines Datensatzes setzt dessen Vorgabe.",
  "actions.compare": "Vergleichen",
  "actions.remove": "Entfernen",
  "actions.done": "Fertig",
  "sourceForm.heading": "Datenquelle",
  "sourceForm.label": "Bezeichnung",
  "sourceForm.labelPlaceholder": "z. B. Trinkbrunnen",
  "sourceForm.geojsonUrl": "URL des amtlichen GeoJSON",
  "sourceForm.sourceUrl": "URL der Datenquelle (optional)",
  "sourceForm.osmTags": "OSM-Tags",
  "sourceForm.osmTagsHint":
    "Ein key=value pro Zeile. Daraus entstehen die Overpass-Abfrage und die Tags, die jeder amtliche Datensatz haben sollte.",
  "sourceForm.broadTags": "Erweiterte OSM-Tags (optional)",
  "sourceForm.broadTagsHint":
    "Lockerere Tags, um Objekte zu finden, die in OSM bereits existieren, aber Tags vermissen lassen.",
  "sourceForm.overpassQuery": "Overpass-Abfrage (mit {{bboxToken}})",
  "sourceForm.overpassQueryHint":
    "Alternative für Fortgeschrittene, wenn Tags nicht ausreichen. Nur die Anweisungen der Union — Kopf und out-Anweisung ergänzt die App.",
  "sourceForm.testResult": "{{official}} amtliche Datensätze, {{osm}} OSM-Objekte.",
  "actions.test": "Testen",
  "actions.testing": "Wird getestet…",
  "actions.save": "Speichern",
  "actions.copyShareLink": "Freigabelink kopieren",
  "actions.cancel": "Abbrechen",
  "status.networkError":
    "Verbindung fehlgeschlagen. Prüfe das Netzwerk und die URL der Datenquelle.",
  "status.error": "Fehler: {{message}}",
  "status.warning": "Warnung: {{message}}",
  "status.found": "{{count}} Objekte in {{seconds}} s gefunden.{{warning}}",
  "status.loadingOfficial": "Amtliche Daten werden geladen…",
  "status.queryingOsm": "OpenStreetMap wird abgefragt ({{count}} amtliche Objekte)…",
  "status.checkingPartial": "Teilweise getaggte OpenStreetMap-Objekte werden gesucht…",
  "status.comparing": "Daten werden verglichen…",
  "status.shareCopied": "Freigabelink wurde in die Zwischenablage kopiert.",
  "validation.bboxToken":
    'Die Abfrage muss genau den Platzhalter "{{bboxToken}}" enthalten.',
  "validation.osmCriteria":
    "Bitte OSM-Tags oder eine Overpass-Abfrage angeben — nicht beides.",
  "validation.tagLines": "Pro Zeile ein key=value angeben.",
  "validation.overpassSettings":
    "Den Kopf [out:…] / [timeout:…] entfernen — die App ergänzt ihn selbst.",
  "validation.overpassOut": "Die out-Anweisung entfernen — die App ergänzt sie selbst.",
  "source.customAttribution":
    "Eigene Quelle — Lizenz vor der Bearbeitung von OSM prüfen.",
  "error.clipboard":
    "Der Zugriff auf die Zwischenablage ist in diesem Browser nicht verfügbar.",
  "error.matchRadius": "Der Abgleichradius muss zwischen 1 und 2.000 Metern liegen.",
  "error.noOfficialPoints": "Der amtliche Datensatz enthält keine gültigen Punkte.",
  "error.officialUnreachable":
    "Die amtliche Quelle ist nicht erreichbar. Bei einer eigenen Quelle erlaubt der Server möglicherweise keinen direkten Browserzugriff (CORS).",
  "error.officialRequest":
    "Die amtliche Quelle hat mit dem Status {{status}} geantwortet.",
  "error.officialTimeout": "Die amtliche Quelle hat zu lange nicht geantwortet.",
  "error.officialTooLarge":
    "Der amtliche Datensatz ist zu groß für einen Abgleich im Browser.",
  "error.officialNotJson":
    "Die amtliche Quelle hat kein JSON geliefert. Bitte prüfen, ob die URL GeoJSON anfordert.",
  "error.officialNotWgs84":
    "Die amtlichen Daten enthalten Koordinaten, die keine WGS84-Längen-/Breitengrade (EPSG:4326) sind. Bitte dieses Koordinatensystem bei der Quelle anfordern.",
  "error.invalidOfficialData": "Die amtlichen GeoJSON-Daten sind ungültig.",
  "error.invalidOsmData": "OpenStreetMap hat ungültige Daten zurückgegeben.",
  "error.overpassReturned": "Overpass hat den Status {{status}} zurückgegeben.",
  "error.overpassTimeout": "Die Overpass-Abfrage hat das Zeitlimit überschritten.",
  "error.invalidDataset": "Die Datensatzdefinition ist ungültig.",
  "warning.boundary":
    "Die Stadtgrenze konnte nicht geladen werden. Die Ergebnisse „Nur in OSM“ können daher Objekte außerhalb der Stadt enthalten.",
  "warning.relaxedQuery":
    "Die erweiterte OSM-Abfrage ist fehlgeschlagen. Einige fehlende Objekte benötigen möglicherweise nur zusätzliche Tags.",
  "warning.officialTruncated":
    "Die amtliche Quelle hat nur einen Teil ihrer Daten geliefert, einige Ergebnisse können daher falsch sein. Vermutlich fehlen Paging-Parameter in der URL.",
  "bucket.missing.name": "Fehlend",
  "bucket.missing.action": "zu OSM hinzufügen",
  "bucket.needsTagging.name": "Fehlende Tags",
  "bucket.needsTagging.action": "prüfen, dann ergänzen",
  "bucket.valueConflicts.name": "Abweichende Werte",
  "bucket.valueConflicts.action": "vor Ort prüfen",
  "bucket.matched.name": "Zugeordnet",
  "bucket.matched.action": "Tags vollständig",
  "bucket.onlyInOsm.name": "Nur in OSM",
  "bucket.onlyInOsm.action": "prüfen",
  "bucket.onlyInOsm.partialAction": "erwartet — Quelle ist keine vollständige Liste",
  "popup.andMore": "…und {{count}} weitere",
  "popup.andMoreFields": "{{count}} weitere Felder ausgeblendet",
  "popup.tags": "{{count}} Tags",
  "popup.mappedTags": "Zugeordnete OSM-Tags:",
  "popup.officialRecord": "Amtlicher Datensatz",
  "popup.osmObject": "OSM-Objekt",
  "popup.booleanYes": "ja",
  "popup.booleanNo": "nein",
  "popup.field.access": "Zugang",
  "popup.field.address": "Adresse",
  "popup.field.brand": "Marke",
  "popup.field.capacity": "Kapazität",
  "popup.field.category": "Kategorie",
  "popup.field.coordinates": "Koordinaten",
  "popup.field.covered": "Überdacht",
  "popup.field.description": "Beschreibung",
  "popup.field.email": "E-Mail",
  "popup.field.fee": "Gebühr",
  "popup.field.name": "Name",
  "popup.field.note": "Hinweis",
  "popup.field.openingHours": "Öffnungszeiten",
  "popup.field.operator": "Betreiber",
  "popup.field.parking": "Parken",
  "popup.field.phone": "Telefon",
  "popup.field.reference": "Referenz",
  "popup.field.type": "Typ",
  "popup.field.website": "Website",
  "popup.field.wheelchair": "Rollstuhl",
  "popup.missingTitle": "Fehlt in OSM",
  "popup.missingHint": "Vor Ort überprüfen und anschließend hinzufügen.",
  "popup.surveyId": "In iD erkunden",
  "popup.precreateJosm": "In JOSM vorbereiten",
  "popup.matchedTitle": "Zugeordnet",
  "popup.key": "Schlüssel",
  "popup.official": "Amtlich",
  "popup.expected": "Erwartet",
  "popup.tagsComplete": "✓ Tags sehen vollständig aus",
  "popup.viewOsm": "OSM-Objekt anzeigen",
  "popup.editId": "In iD bearbeiten",
  "popup.missingTagsTitle": "Fehlende Tags",
  "popup.missingTagsHint":
    "Tags, die der amtliche Datensatz nahelegt, die diesem OSM-Objekt aber fehlen. Vor Ort prüfen, dann ergänzen:",
  "popup.valueConflictsTitle": "Abweichende Werte",
  "popup.valueConflictsHint":
    "OSM und der amtliche Datensatz widersprechen sich. Beide können veraltet sein — vor jeder Änderung vor Ort prüfen:",
  "popup.osmOnlyTitle": "Nur in OSM — prüfen",
  "popup.osmOnlyHint":
    "Keine amtliche Entsprechung. Das Objekt kann gültig sein (amtliche Daten sind nicht vollständig) oder veraltet. Vor Änderungen prüfen.",
  "popup.inspectJosm": "In JOSM prüfen",
  "popup.insideArea": "innerhalb der OSM-Fläche",
  "popup.distantHint":
    "Für ein Paar weit auseinander: prüfen, ob es dasselbe Objekt ist oder eine Position abweicht.",
  "popup.nearestTitle": "Nächstes OSM-Objekt, {{distance}} m entfernt:",
  "popup.nearest.claimed":
    "bereits einem anderen amtlichen Datensatz zugeordnet — eventuell ein Duplikat in einer der Quellen.",
  "popup.nearest.beyondRadius":
    "außerhalb des Abgleichradius. Ist es dasselbe Objekt, weicht eine der Positionen ab.",
  "popup.nearest.criteria":
    "innerhalb des Radius, erfüllt aber nicht die Kriterien dieses Datensatzes — Tags prüfen.",
  "popup.noNearest": "Kein OSM-Objekt aus diesem Abgleich in der Nähe.",
  "field.access": "Zugang",
  "field.brand": "Marke",
  "field.capacity": "Kapazität",
  "field.category": "Kategorie",
  "field.coordinates": "Koordinaten",
  "field.covered": "Überdacht",
  "field.description": "Beschreibung",
  "field.email": "E-Mail",
  "field.fee": "Gebühr",
  "field.name": "Name",
  "field.note": "Hinweis",
  "field.openingHours": "Öffnungszeiten",
  "field.operator": "Betreiber",
  "field.parking": "Bauart",
  "field.phone": "Telefon",
  "field.reference": "Referenz",
  "field.type": "Typ",
  "field.website": "Website",
  "field.wheelchair": "Rollstuhl",
  "field.maxheight": "Max. Höhe",
  "field.district": "Stadtteil",
  "value.yes": "ja",
  "value.no": "nein",
};

const TRANSLATED_MESSAGES: Partial<Record<string, TranslationKey>> = {
  [CLIPBOARD_UNAVAILABLE]: "error.clipboard",
  [MATCH_RADIUS_ERROR]: "error.matchRadius",
  [OFFICIAL_NO_POINTS]: "error.noOfficialPoints",
  [OFFICIAL_UNREACHABLE]: "error.officialUnreachable",
  [OFFICIAL_TIMEOUT]: "error.officialTimeout",
  [OFFICIAL_TOO_LARGE]: "error.officialTooLarge",
  [OFFICIAL_NOT_JSON]: "error.officialNotJson",
  [BROAD_QUERY_FAILED]: "warning.relaxedQuery",
  [BOUNDARY_UNAVAILABLE]: "warning.boundary",
  [OFFICIAL_TRUNCATED]: "warning.officialTruncated",
  [OVERPASS_TIMEOUT]: "error.overpassTimeout",
  [OVERPASS_INVALID_RESPONSE]: "error.invalidOsmData",
  [DATASET_INVALID]: "error.invalidDataset",
  [PACK_INVALID]: "error.packInvalid",
  [PACK_TOO_LARGE]: "error.packTooLarge",
  [PACK_URL_INVALID]: "error.packUrl",
  [PACK_EMPTY]: "error.packEmpty",
  [PACK_CITY_RESERVED]: "error.packCityReserved",
  [PACK_DATASET_RESERVED]: "error.packDatasetReserved",
  [PACK_LIMIT_REACHED]: "error.packLimit",
  [OFFICIAL_NOT_FEATURE_COLLECTION]: "error.invalidOfficialData",
  [OFFICIAL_NO_FEATURES]: "error.invalidOfficialData",
};

export const resources: Record<
  Language,
  { translation: Record<TranslationKey, string> }
> = {
  en: { translation: en },
  de: { translation: de },
};

void i18next.use(initReactI18next).init({
  resources,
  lng: detectLanguage(),
  fallbackLng: "en",
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: {
    escapeValue: false,
  },
  initAsync: false,
});

i18next.on("languageChanged", (language) => {
  if (typeof window === "undefined" || !isLanguage(language)) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Language persistence is optional.
  }
});

export function getLanguage(): Language {
  const language = i18next.resolvedLanguage ?? i18next.language;
  return isLanguage(language) ? language : "en";
}

export function setLanguage(language: Language): void {
  void i18next.changeLanguage(language);
}

export function t(key: TranslationKey, variables: Variables = {}): string {
  return i18next.t(key, variables);
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(getLanguage(), options).format(value);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(getLanguage(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(getLanguage(), { dateStyle: "medium" }).format(
    new Date(iso),
  );
}

export function translateMessage(message: string): string {
  const key = TRANSLATED_MESSAGES[message];
  if (key) return t(key);
  if (/^(Invalid|Unsupported) GeoJSON /.test(message)) {
    return t("error.invalidOfficialData");
  }
  if (message.startsWith("Invalid WGS84 coordinate at GeoJSON ")) {
    return t("error.officialNotWgs84");
  }
  const officialStatus = /^Official data request failed with (.+)\.$/.exec(message);
  if (officialStatus) return t("error.officialRequest", { status: officialStatus[1] });
  if (/^Invalid (Overpass|WGS84 coordinate at Overpass)/.test(message)) {
    return t("error.invalidOsmData");
  }
  const packStatus = /^City pack request failed with (.+)\.$/.exec(message);
  if (packStatus) return t("error.packRequest", { status: packStatus[1] });
  const overpassStatus = /^Overpass returned (.+)$/.exec(message);
  return overpassStatus
    ? t("error.overpassReturned", { status: overpassStatus[1] })
    : message;
}

function detectLanguage(): Language {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isLanguage(stored)) return stored;
    } catch {
      // Fall back to the browser language when storage is unavailable.
    }
  }
  const browserLanguage = typeof navigator === "undefined" ? "en" : navigator.language;
  return browserLanguage.toLowerCase().startsWith("de") ? "de" : "en";
}

function isLanguage(value: unknown): value is Language {
  return SUPPORTED_LANGUAGES.includes(value as Language);
}

export default i18next;
