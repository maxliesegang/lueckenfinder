import assert from "node:assert/strict";
import test from "node:test";
import { parseRoute, type Route, routeUrl } from "../src/route";

const HREF = "https://app.example/lueckenfinder/?city=karlsruhe&pack=x#d=abc";

test("every route survives a round trip through its URL", () => {
  const routes: Route[] = [
    { page: "overview" },
    { page: "sources" },
    { page: "help" },
    { page: "dataset", datasetId: "ka-toilets", view: "map" },
    { page: "dataset", datasetId: "ka-toilets", view: "analysis" },
    {
      page: "dataset",
      datasetId: "ka-toilets",
      view: "map",
      findingId: "49.010000,8.400000~2",
    },
  ];
  for (const route of routes)
    assert.deepEqual(parseRoute(routeUrl(HREF, route)), route);
});

test("navigating replaces the route and keeps what belongs to other modules", () => {
  const dataset = routeUrl(HREF, { page: "dataset", datasetId: "a", view: "analysis" });
  const help = new URL(routeUrl(dataset, { page: "help" }));
  assert.deepEqual(Object.fromEntries(help.searchParams), {
    city: "karlsruhe",
    pack: "x",
    page: "help",
  });
  assert.equal(help.hash, "#d=abc");
});

test("unknown pages lead to the overview", () => {
  assert.deepEqual(parseRoute("https://app.example/?page=nope"), { page: "overview" });
});
