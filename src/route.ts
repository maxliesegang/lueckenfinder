/**
 * The app's pages, addressed by query parameters so every view can be linked,
 * bookmarked and reached with the back button on a static host. The `city` and
 * `pack` parameters and a shared `#d=` definition belong to other modules and
 * are carried along untouched.
 */
export type DatasetView = "map" | "analysis";

export type Route =
  | { page: "overview" }
  | { page: "dataset"; datasetId: string; view: DatasetView; findingId?: string }
  | { page: "sources" }
  | { page: "help" };

const PARAM_PAGE = "page";
const PARAM_DATASET = "dataset";
const PARAM_VIEW = "view";
const PARAM_FINDING = "object";
const ROUTE_PARAMS = [PARAM_PAGE, PARAM_DATASET, PARAM_VIEW, PARAM_FINDING];

export function parseRoute(href: string): Route {
  const { searchParams } = new URL(href);
  const datasetId = searchParams.get(PARAM_DATASET);
  if (datasetId) {
    const findingId = searchParams.get(PARAM_FINDING);
    return {
      page: "dataset",
      datasetId,
      view: searchParams.get(PARAM_VIEW) === "analysis" ? "analysis" : "map",
      ...(findingId ? { findingId } : {}),
    };
  }
  const page = searchParams.get(PARAM_PAGE);
  return page === "sources" || page === "help" ? { page } : { page: "overview" };
}

export function routeUrl(href: string, route: Route): string {
  const url = new URL(href);
  for (const param of ROUTE_PARAMS) url.searchParams.delete(param);
  if (route.page === "dataset") {
    url.searchParams.set(PARAM_DATASET, route.datasetId);
    if (route.view !== "map") url.searchParams.set(PARAM_VIEW, route.view);
    if (route.findingId) url.searchParams.set(PARAM_FINDING, route.findingId);
  } else if (route.page !== "overview") {
    url.searchParams.set(PARAM_PAGE, route.page);
  }
  return url.toString();
}
