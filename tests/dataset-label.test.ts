import assert from "node:assert/strict";
import test from "node:test";
import { shortDatasetLabel } from "../src/datasets";

const city = { id: "karlsruhe", name: "Karlsruhe" };

test("a dataset drops the name of the city it is listed under", () => {
  const short = (label: string, cityId?: string) =>
    shortDatasetLabel({ label, cityId }, city);
  assert.equal(short("Spielplätze Karlsruhe", "karlsruhe"), "Spielplätze");
  assert.equal(short("Karlsruhe", "karlsruhe"), "Karlsruhe");
  // A custom dataset keeps the name its author gave it.
  assert.equal(short("Spielplätze Karlsruhe"), "Spielplätze Karlsruhe");
  assert.equal(
    shortDatasetLabel(
      { label: "Spielplätze Karlsruhe", cityId: "karlsruhe" },
      undefined,
    ),
    "Spielplätze Karlsruhe",
  );
});
