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
import { SITE } from "./site";

export const SUPPORTED_LANGUAGES = ["en", "de"] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export type Variables = Record<string, string | number>;

const STORAGE_KEY = "lueckenfinder:language";

const en = {
  "app.title": "{{siteName}} – open city data and OpenStreetMap compared",
  "app.skipToContent": "Skip to content",
  "language.label": "Language",
  "theme.label": "Theme",
  "theme.system": "System",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "city.label": "City",
  "dataset.heading": "Dataset",
  "dataset.customBadge": "custom",
  "dataset.importedBadge": "imported",
  "dataset.sourceLink": "Open data source",
  "dataset.all": "All datasets",
  "dataset.views": "Views",
  "dataset.viewMap": "Map and list",
  "dataset.viewAnalysis": "Analysis",
  "dataset.coverage": "{{found}} of {{total}} official records are in OSM",
  "dataset.notFound": "Dataset not found",
  "dataset.notFoundHint":
    "It may have been removed, or it only exists in someone else's browser.",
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
  "error.location": "Your location is not available.",
  "freshness.osm": "OSM data as of {{time}}",
  "freshness.official": "Official data fetched {{time}}",
  "freshness.officialFallback":
    "Official data: stored copy, because the source was unreachable when this site was built",
  "freshness.refetchOsm": "Reload OSM data",
  "settings.title": "Settings",
  "settings.open": "Settings",
  "actions.remove": "Remove",
  "actions.test": "Test",
  "actions.testing": "Testing…",
  "actions.save": "Save",
  "actions.copyShareLink": "Copy share link",
  "actions.retry": "Try again",
  "sourceForm.heading": "Add a dataset",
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
  "status.networkError":
    "Could not connect. Check your network and the data source URL.",
  "status.error": "Error: {{message}}",
  "status.loadingOfficial": "Loading official data…",
  "status.queryingOsm": "Querying OpenStreetMap ({{count}} official points)…",
  "status.checkingPartial": "Checking for partially-tagged OSM objects…",
  "status.comparing": "Comparing…",
  "status.shareCopied": "Link copied.",
  "status.tagsCopied": "Tags copied.",
  "validation.bboxToken": 'Include the literal "{{bboxToken}}" token in the query.',
  "validation.osmCriteria": "Enter OSM tags or an Overpass query — not both.",
  "validation.tagLines": "Use one key=value per line.",
  "validation.overpassSettings":
    "Remove the [out:…] / [timeout:…] header — the app adds its own.",
  "validation.overpassOut": "Remove the out statement — the app adds its own.",
  "source.customAttribution": "Custom source — verify licence before editing OSM.",
  "source.title": "Source",
  "source.geojson": "Official data as GeoJSON",
  "source.overpassTurbo": "OSM query in Overpass Turbo",
  "source.copyLink": "Copy link to this dataset",
  "warning.boundary":
    "The city boundary could not be loaded, so OSM-only results may include objects outside the city.",
  "warning.relaxedQuery":
    "The relaxed OSM query failed, so some missing items may only need tags.",
  "warning.officialTruncated":
    "The official source returned only part of its data, so some results may be wrong. Its URL probably needs paging parameters.",
  "bucket.missing.name": "Not in OSM",
  "bucket.needsTagging.name": "Tags missing",
  "bucket.valueConflicts.name": "Values differ",
  "bucket.matched.name": "In agreement",
  "bucket.onlyInOsm.name": "Only in OSM",
  "bucket.missing.meaning": "On the official list, but no matching OSM object nearby.",
  "bucket.missing.todo": "Check on site whether it exists, then add it.",
  "bucket.needsTagging.meaning":
    "The object is in OSM, but lacks details the official list has.",
  "bucket.needsTagging.todo": "Check the details on site, then add them.",
  "bucket.valueConflicts.meaning": "OSM and the official list give different values.",
  "bucket.valueConflicts.todo":
    "Either one may be outdated. Check on site which is right.",
  "bucket.matched.meaning": "Found in OSM with all expected details.",
  "bucket.matched.todo": "Nothing to do.",
  "bucket.onlyInOsm.meaning": "In OSM, but not on the official list.",
  "bucket.onlyInOsm.todo":
    "It may be new, run by someone else, or gone. Check before changing anything.",
  "bucket.onlyInOsm.partialTodo":
    "The official list is not complete here, so this is usually fine.",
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
  "nav.label": "Main menu",
  "nav.overview": "Overview",
  "nav.sources": "My data",
  "nav.help": "Help",
  "overview.title": "{{city}}: official data and OpenStreetMap",
  "overview.lead":
    "The city publishes where its bottle banks, playgrounds or toilets are. Pick a list to see which of them OpenStreetMap lacks and where the two disagree.",
  "overview.checkAll": "Compare all",
  "overview.recheckAll": "Compare all again",
  "overview.checkRest": "Compare remaining ({{count}})",
  "overview.checkAllHint": "Shows where most is missing. Takes a few minutes.",
  "overview.stop": "Stop",
  "overview.remaining": "{{count}} still to go",
  "overview.checkedDatasets": "Compared",
  "overview.ofTotal": "{{count}} of {{total}}",
  "overview.tableCaption": "Datasets and the result of their last comparison",
  "overview.coverage": "Found in OSM",
  "overview.checking": "Comparing…",
  "overview.checkedAt": "As of {{date}}",
  "overview.unchecked": "Not compared yet",
  "list.filterLegend": "Show results",
  "list.search": "Search name, address…",
  "list.sort": "Sort by",
  "list.sort.bucket": "By result",
  "list.sort.name": "By name",
  "list.sort.distance": "Near me",
  "list.tagFilter": "Only where {{tag}} is missing or differs",
  "list.clearFilter": "Clear",
  "list.empty": "Nothing to show. Turn on more results above or change the search.",
  "list.more": "Show more ({{count}} left)",
  "finding.unnamed": "Unnamed",
  "finding.unnamedRef": "Unnamed ({{ref}})",
  "note.nearest": "Nearest OSM object: {{distance}}",
  "note.nothingNear": "No similar OSM object nearby",
  "note.missingTags": "Missing: {{tags}}",
  "note.conflict": "{{tag}}: OSM {{osm}}, official {{official}}",
  "note.apart": "{{distance}} apart",
  "detail.back": "Back to list",
  "detail.position": "{{index}} of {{total}}",
  "detail.previous": "Previous result",
  "detail.next": "Next result",
  "detail.distance": "The two positions are {{distance}} apart.",
  "detail.insideArea": "The official position lies inside the OSM area.",
  "detail.distant": "That is a lot: check that this is the same object.",
  "detail.comparison": "Details compared",
  "detail.tag": "Tag",
  "detail.official": "Official",
  "detail.absent": "missing",
  "detail.suggestedTags": "Matching OSM tags",
  "detail.copyTags": "Copy",
  "detail.editId": "Edit in iD",
  "detail.addId": "Open place in iD",
  "detail.viewOsm": "View in OSM",
  "detail.route": "Directions",
  "detail.josmAdd": "Prepare in JOSM",
  "detail.josmZoom": "Open in JOSM",
  "detail.officialFields": "All official fields",
  "detail.osmFields": "All OSM tags",
  "nearest.title": "Nearest OSM object: {{distance}} away",
  "nearest.claimed":
    "It already belongs to another official record. One of the lists may hold a duplicate.",
  "nearest.beyondRadius":
    "Too far away to count as the same object. If it is the same, one position is off.",
  "nearest.criteria": "Close enough, but its tags do not fit this dataset.",
  "nearest.none": "There is no similar OSM object nearby.",
  "nearest.fields": "Its OSM tags",
  "map.officialPosition": "official position",
  "map.osmPosition": "OSM position",
  "map.enlarge": "Enlarge map",
  "map.showList": "Show list",
  "analysis.tags": "Details compared",
  "analysis.tagsIntro":
    "For objects found in both sources. Select a tag to list the open cases.",
  "analysis.share": "Share",
  "analysis.same": "Agrees",
  "analysis.missing": "Tag missing",
  "analysis.differs": "Differs",
  "analysis.showTag": "List open cases",
  "analysis.distance": "Distance between positions",
  "analysis.distanceIntro":
    "Half of the pairs are at most {{median}} apart. Many pairs close to the radius suggest wrong matches: try a smaller one.",
  "analysis.bin": "{{from}}–{{to}} m",
  "analysis.districts": "Not in OSM, by district",
  "analysis.districtsIntro":
    "Missing records out of all official records in the district.",
  "analysis.officialFields": "Fields in the official data",
  "analysis.officialFieldsIntro":
    "Share of records with a value, and the OSM tag compared with it.",
  "analysis.osmTags": "What OSM knows beyond that",
  "analysis.osmTagsIntro": "Share of the objects found that carry the tag.",
  "analysis.showAll": "Show all {{count}}",
  "analysis.noFields": "None.",
  "radius.label": "Match radius",
  "radius.hint":
    "An official record and an OSM object count as the same place up to this distance.",
  "radius.apply": "Apply",
  "export.title": "Export",
  "export.intro":
    "Exports the list as currently filtered. Check the licence of the official data before you reuse it.",
  "export.csv": "CSV ({{count}})",
  "export.geojson": "GeoJSON ({{count}})",
  "sources.lead":
    "Compare any other open dataset. Your entries are stored in this browser only.",
  "sources.saved": "Saved datasets",
  "sources.confirmRemove": 'Remove "{{label}}"?',
  "help.lead":
    "{{siteName}} compares lists published by cities with OpenStreetMap. It only points out differences. Editing OSM is up to you.",
  "help.steps": "How to close a gap",
  "help.step1":
    "Open a dataset and pick a result from the list or the map. “Near me” sorts by distance from where you are.",
  "help.step2": "Go there and check what is actually on the ground.",
  "help.step3":
    "Open the place in iD, OpenStreetMap's editor. You need a free OSM account.",
  "help.step4":
    "Enter what you saw. After a few minutes, “Reload OSM data” shows the change here.",
  "help.results": "What the results mean",
  "help.licence": "Before you copy official data",
  "help.licenceText":
    "Not every open licence allows copying into OpenStreetMap. Without a compatible licence, enter only what you have seen yourself.",
  "help.terms": "Terms",
  "help.term.tag": "Tag",
  "help.term.tagText":
    "A detail of an OSM object, written as key=value, for example capacity=12.",
  "help.term.radius": "Match radius",
  "help.term.radiusText":
    "How far apart an official record and an OSM object may be to count as the same. You can change it under “Analysis”.",
  "help.term.id": "iD",
  "help.term.idText": "The OSM editor in the browser. The easiest way to start.",
  "help.term.josm": "JOSM",
  "help.term.josmText":
    "The OSM editor for the desktop. For the links to work, JOSM must be running with remote control enabled.",
  "help.term.overpass": "Overpass",
  "help.term.overpassText":
    "The service this app queries OSM data from. When it is busy, a comparison takes longer or fails.",
  "help.keys": "Keyboard",
  "value.yes": "yes",
  "value.no": "no",
} as const;

export type TranslationKey = keyof typeof en;

const de: Record<TranslationKey, string> = {
  "app.title": "{{siteName}} – amtliche Daten und OpenStreetMap im Vergleich",
  "app.skipToContent": "Zum Inhalt springen",
  "language.label": "Sprache",
  "theme.label": "Darstellung",
  "theme.system": "System",
  "theme.light": "Hell",
  "theme.dark": "Dunkel",
  "city.label": "Stadt",
  "dataset.heading": "Datensatz",
  "dataset.customBadge": "eigen",
  "dataset.importedBadge": "importiert",
  "dataset.sourceLink": "Datenquelle öffnen",
  "dataset.all": "Alle Datensätze",
  "dataset.views": "Ansichten",
  "dataset.viewMap": "Karte und Liste",
  "dataset.viewAnalysis": "Auswertung",
  "dataset.coverage": "{{found}} von {{total}} amtlichen Einträgen sind in OSM",
  "dataset.notFound": "Datensatz nicht gefunden",
  "dataset.notFoundHint":
    "Er wurde entfernt oder ist nur in einem anderen Browser gespeichert.",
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
  "error.location": "Dein Standort ist nicht verfügbar.",
  "freshness.osm": "OSM-Stand: {{time}}",
  "freshness.official": "Amtliche Daten abgerufen: {{time}}",
  "freshness.officialFallback":
    "Amtliche Daten: gespeicherte Kopie, weil die Quelle beim Erstellen dieser Seite nicht erreichbar war",
  "freshness.refetchOsm": "OSM-Daten neu laden",
  "settings.title": "Einstellungen",
  "settings.open": "Einstellungen",
  "actions.remove": "Entfernen",
  "actions.test": "Testen",
  "actions.testing": "Wird getestet…",
  "actions.save": "Speichern",
  "actions.copyShareLink": "Freigabelink kopieren",
  "actions.retry": "Erneut versuchen",
  "sourceForm.heading": "Datensatz hinzufügen",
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
  "status.networkError":
    "Verbindung fehlgeschlagen. Prüfe das Netzwerk und die URL der Datenquelle.",
  "status.error": "Fehler: {{message}}",
  "status.loadingOfficial": "Amtliche Daten werden geladen…",
  "status.queryingOsm": "OpenStreetMap wird abgefragt ({{count}} amtliche Objekte)…",
  "status.checkingPartial": "Teilweise getaggte OpenStreetMap-Objekte werden gesucht…",
  "status.comparing": "Daten werden verglichen…",
  "status.shareCopied": "Link kopiert.",
  "status.tagsCopied": "Tags kopiert.",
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
  "source.title": "Quelle",
  "source.geojson": "Amtliche Daten als GeoJSON",
  "source.overpassTurbo": "OSM-Abfrage in Overpass Turbo",
  "source.copyLink": "Link zu diesem Datensatz kopieren",
  "warning.boundary":
    "Die Stadtgrenze konnte nicht geladen werden. Die Ergebnisse „Nur in OSM“ können daher Objekte außerhalb der Stadt enthalten.",
  "warning.relaxedQuery":
    "Die erweiterte OSM-Abfrage ist fehlgeschlagen. Einige fehlende Objekte benötigen möglicherweise nur zusätzliche Tags.",
  "warning.officialTruncated":
    "Die amtliche Quelle hat nur einen Teil ihrer Daten geliefert, einige Ergebnisse können daher falsch sein. Vermutlich fehlen Paging-Parameter in der URL.",
  "bucket.missing.name": "Fehlt in OSM",
  "bucket.needsTagging.name": "Angaben fehlen",
  "bucket.valueConflicts.name": "Angaben weichen ab",
  "bucket.matched.name": "Stimmt überein",
  "bucket.onlyInOsm.name": "Nur in OSM",
  "bucket.missing.meaning":
    "Steht auf der amtlichen Liste, aber in der Nähe gibt es kein passendes OSM-Objekt.",
  "bucket.missing.todo": "Sieh vor Ort nach, ob es existiert, und trage es dann ein.",
  "bucket.needsTagging.meaning":
    "Das Objekt ist in OSM, aber dort fehlen Angaben aus der amtlichen Liste.",
  "bucket.needsTagging.todo": "Prüfe die Angaben vor Ort und ergänze sie.",
  "bucket.valueConflicts.meaning":
    "OSM und die amtliche Liste nennen verschiedene Werte.",
  "bucket.valueConflicts.todo":
    "Beide können veraltet sein. Prüfe vor Ort, was stimmt.",
  "bucket.matched.meaning": "In OSM gefunden, mit allen erwarteten Angaben.",
  "bucket.matched.todo": "Hier ist nichts zu tun.",
  "bucket.onlyInOsm.meaning": "In OSM vorhanden, aber nicht auf der amtlichen Liste.",
  "bucket.onlyInOsm.todo":
    "Es kann neu sein, jemand anderem gehören oder abgebaut sein. Prüfe das, bevor du etwas änderst.",
  "bucket.onlyInOsm.partialTodo":
    "Die amtliche Liste ist hier nicht vollständig, deshalb ist das meist in Ordnung.",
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
  "nav.label": "Hauptmenü",
  "nav.overview": "Übersicht",
  "nav.sources": "Eigene Daten",
  "nav.help": "Hilfe",
  "overview.title": "{{city}}: amtliche Daten und OpenStreetMap",
  "overview.lead":
    "Die Stadt veröffentlicht, wo Glascontainer, Spielplätze oder Toiletten stehen. Wähle eine Liste und sieh, was davon in OpenStreetMap fehlt und wo sich beide widersprechen.",
  "overview.checkAll": "Alle vergleichen",
  "overview.recheckAll": "Alle neu vergleichen",
  "overview.checkRest": "Übrige vergleichen ({{count}})",
  "overview.checkAllHint": "Zeigt, wo am meisten fehlt. Dauert ein paar Minuten.",
  "overview.stop": "Anhalten",
  "overview.remaining": "Noch {{count}} offen",
  "overview.checkedDatasets": "Verglichen",
  "overview.ofTotal": "{{count}} von {{total}}",
  "overview.tableCaption": "Datensätze und das Ergebnis ihres letzten Vergleichs",
  "overview.coverage": "In OSM gefunden",
  "overview.checking": "Wird verglichen…",
  "overview.checkedAt": "Stand {{date}}",
  "overview.unchecked": "Noch nicht verglichen",
  "list.filterLegend": "Ergebnisse anzeigen",
  "list.search": "Name, Adresse suchen…",
  "list.sort": "Sortieren nach",
  "list.sort.bucket": "Nach Ergebnis",
  "list.sort.name": "Nach Name",
  "list.sort.distance": "In meiner Nähe",
  "list.tagFilter": "Nur wo {{tag}} fehlt oder abweicht",
  "list.clearFilter": "Aufheben",
  "list.empty":
    "Keine Treffer. Schalte oben weitere Ergebnisse ein oder ändere die Suche.",
  "list.more": "Mehr anzeigen (noch {{count}})",
  "finding.unnamed": "Ohne Namen",
  "finding.unnamedRef": "Ohne Namen ({{ref}})",
  "note.nearest": "Nächstes OSM-Objekt: {{distance}}",
  "note.nothingNear": "Kein ähnliches OSM-Objekt in der Nähe",
  "note.missingTags": "Fehlt: {{tags}}",
  "note.conflict": "{{tag}}: OSM {{osm}}, amtlich {{official}}",
  "note.apart": "{{distance}} auseinander",
  "detail.back": "Zur Liste",
  "detail.position": "{{index}} von {{total}}",
  "detail.previous": "Vorheriges Ergebnis",
  "detail.next": "Nächstes Ergebnis",
  "detail.distance": "Die beiden Positionen liegen {{distance}} auseinander.",
  "detail.insideArea": "Die amtliche Position liegt innerhalb der OSM-Fläche.",
  "detail.distant": "Das ist viel: Prüfe, ob es dasselbe Objekt ist.",
  "detail.comparison": "Angaben im Vergleich",
  "detail.tag": "Angabe",
  "detail.official": "Amtlich",
  "detail.absent": "fehlt",
  "detail.suggestedTags": "Passende OSM-Tags",
  "detail.copyTags": "Kopieren",
  "detail.editId": "In iD bearbeiten",
  "detail.addId": "Stelle in iD öffnen",
  "detail.viewOsm": "In OSM ansehen",
  "detail.route": "Route",
  "detail.josmAdd": "In JOSM vorbereiten",
  "detail.josmZoom": "In JOSM öffnen",
  "detail.officialFields": "Alle amtlichen Felder",
  "detail.osmFields": "Alle OSM-Tags",
  "nearest.title": "Nächstes OSM-Objekt: {{distance}} entfernt",
  "nearest.claimed":
    "Es gehört schon zu einem anderen amtlichen Eintrag. Vielleicht ist in einer Liste etwas doppelt.",
  "nearest.beyondRadius":
    "Zu weit weg, um als dasselbe Objekt zu gelten. Ist es doch dasselbe, stimmt eine Position nicht.",
  "nearest.criteria": "Nah genug, aber seine Tags passen nicht zu diesem Datensatz.",
  "nearest.none": "In der Nähe gibt es kein ähnliches OSM-Objekt.",
  "nearest.fields": "Seine OSM-Tags",
  "map.officialPosition": "amtliche Position",
  "map.osmPosition": "OSM-Position",
  "map.enlarge": "Karte vergrößern",
  "map.showList": "Liste zeigen",
  "analysis.tags": "Angaben im Vergleich",
  "analysis.tagsIntro":
    "Für Objekte, die in beiden Quellen stehen. Wähle eine Angabe, um die offenen Fälle zu sehen.",
  "analysis.share": "Anteil",
  "analysis.same": "Gleich",
  "analysis.missing": "Angabe fehlt",
  "analysis.differs": "Weicht ab",
  "analysis.showTag": "Offene Fälle zeigen",
  "analysis.distance": "Abstand der Positionen",
  "analysis.distanceIntro":
    "Die Hälfte der Paare liegt höchstens {{median}} auseinander. Liegen viele nahe am Radius, sind falsche Paare dabei: Probiere einen kleineren.",
  "analysis.bin": "{{from}}–{{to}} m",
  "analysis.districts": "Fehlt in OSM, nach Stadtteil",
  "analysis.districtsIntro": "Fehlende von allen amtlichen Einträgen im Stadtteil.",
  "analysis.officialFields": "Felder der amtlichen Daten",
  "analysis.officialFieldsIntro":
    "Anteil der Einträge mit einem Wert und das OSM-Tag, mit dem er verglichen wird.",
  "analysis.osmTags": "Was OSM darüber hinaus weiß",
  "analysis.osmTagsIntro": "Anteil der gefundenen Objekte mit diesem Tag.",
  "analysis.showAll": "Alle {{count}} zeigen",
  "analysis.noFields": "Keine.",
  "radius.label": "Abgleichradius",
  "radius.hint":
    "Bis zu diesem Abstand gelten ein amtlicher Eintrag und ein OSM-Objekt als derselbe Ort.",
  "radius.apply": "Anwenden",
  "export.title": "Export",
  "export.intro":
    "Exportiert die Liste so, wie sie gerade gefiltert ist. Prüfe vor der Weitergabe die Lizenz der amtlichen Daten.",
  "export.csv": "CSV ({{count}})",
  "export.geojson": "GeoJSON ({{count}})",
  "sources.lead":
    "Vergleiche beliebige andere offene Daten. Deine Einträge bleiben nur in diesem Browser gespeichert.",
  "sources.saved": "Gespeicherte Datensätze",
  "sources.confirmRemove": "„{{label}}“ entfernen?",
  "help.lead":
    "{{siteName}} vergleicht veröffentlichte Listen von Städten mit OpenStreetMap. Die App zeigt nur Unterschiede. Eintragen musst du selbst.",
  "help.steps": "So schließt du eine Lücke",
  "help.step1":
    "Öffne einen Datensatz und wähle ein Ergebnis in der Liste oder auf der Karte. „In meiner Nähe“ sortiert nach Entfernung von deinem Standort.",
  "help.step2": "Geh hin und sieh nach, was wirklich dort ist.",
  "help.step3":
    "Öffne die Stelle in iD, dem Editor von OpenStreetMap. Du brauchst ein kostenloses OSM-Konto.",
  "help.step4":
    "Trage ein, was du gesehen hast. Nach ein paar Minuten zeigt „OSM-Daten neu laden“ die Änderung hier an.",
  "help.results": "Was die Ergebnisse bedeuten",
  "help.licence": "Bevor du amtliche Daten übernimmst",
  "help.licenceText":
    "Nicht jede offene Lizenz erlaubt die Übernahme nach OpenStreetMap. Ohne passende Lizenz trägst du nur ein, was du selbst gesehen hast.",
  "help.terms": "Begriffe",
  "help.term.tag": "Tag",
  "help.term.tagText":
    "Eine Angabe zu einem OSM-Objekt, geschrieben als Schlüssel=Wert, zum Beispiel capacity=12.",
  "help.term.radius": "Abgleichradius",
  "help.term.radiusText":
    "So weit dürfen ein amtlicher Eintrag und ein OSM-Objekt auseinanderliegen, um als dasselbe zu gelten. Du änderst ihn unter „Auswertung“.",
  "help.term.id": "iD",
  "help.term.idText": "Der OSM-Editor im Browser. Für den Einstieg am einfachsten.",
  "help.term.josm": "JOSM",
  "help.term.josmText":
    "Der OSM-Editor für den Desktop. Damit die Links funktionieren, muss JOSM laufen und die Fernsteuerung aktiviert sein.",
  "help.term.overpass": "Overpass",
  "help.term.overpassText":
    "Der Dienst, bei dem diese App OSM-Daten abfragt. Ist er ausgelastet, dauert ein Vergleich länger oder schlägt fehl.",
  "help.keys": "Tastatur",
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
    defaultVariables: { siteName: SITE.name },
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

export function formatDistance(metres: number): string {
  if (metres >= 1_000) {
    return `${formatNumber(metres / 1_000, { maximumFractionDigits: 1 })} km`;
  }
  return `${formatNumber(metres, { maximumFractionDigits: metres < 10 ? 1 : 0 })} m`;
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
