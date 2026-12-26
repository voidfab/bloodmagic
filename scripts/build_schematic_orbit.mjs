#!/usr/bin/env node
// Rebuild the offline Cassini track with a single Horizons API request.
// Optionally pass a previously saved JSON response instead.
import {readFileSync,writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";

const args = {
  COMMAND:"-82", CENTER:"500@699", MAKE_EPHEM:"YES", EPHEM_TYPE:"VECTORS",
  VEC_TABLE:"2", VEC_CORR:"NONE", CSV_FORMAT:"YES", OBJ_DATA:"NO",
  OUT_UNITS:"KM-S", REF_PLANE:"FRAME", REF_SYSTEM:"ICRF", TIME_TYPE:"TDB",
  START_TIME:"2017-04-22 00:00", STOP_TIME:"2017-09-15 10:40", STEP_SIZE:"10 m",
};
const url = new URL("https://ssd.jpl.nasa.gov/api/horizons.api?format=json");
for (const [k,v] of Object.entries(args)) url.searchParams.set(k,"'"+v+"'");
async function response(path) {
  if (path) return JSON.parse(readFileSync(path,"utf8"));
  const result = await fetch(url);
  if (!result.ok) throw Error("Horizons returned HTTP "+result.status);
  return result.json();
}
const data = await response(process.argv[2]);
const text = data.result;
assert.equal(data.signature.source,"NASA/JPL Horizons API");
for (const marker of ["Cassini (spacecraft) (-82)", "Saturn (699)", "BODY CENTER",
  "GEOMETRIC cartesian states", "KM-S", "ICRF", "2017-Apr-22 00:00:00.0000 TDB",
  "2017-Sep-15 10:40:00.0000 TDB", "$$SOE", "$$EOE"]) assert(text.includes(marker),marker);
const rows = text.split("$$SOE")[1].split("$$EOE")[0].trim().split("\n");
assert.equal(rows.length,21089);
// The next ten-minute sample after 10:30 TDB is past loss of signal.
// Stop at the last complete pre-entry interval.
rows.pop();
assert(rows.at(-1).includes("2017-Sep-15 10:30:00.0000"));
// Signed kilometres × 10^3 and km/s × 10^7. Save XYZ before velocity.
const raw = Buffer.alloc(rows.length*24);
for (const [i,line] of rows.entries()) {
  const cols = line.split(",");
  assert(Math.abs(Number(cols[0]) - (2457865.5 + i/144)) < 1e-8);
  assert.equal(cols.length,9);
  for (let j=0; j<6; j++) {
    const field = cols[2+j].trim();
    assert(field && Number.isFinite(Number(field)));
    raw.writeInt32LE(Math.round(Number(field)*(j < 3 ? 1e3 : 1e7)),24*i+4*j);
  }
}
const bytes = gzipSync(raw,{level:9});
writeFileSync(new URL("../docs/web_schematic_studio/data/finale.bin",import.meta.url),bytes);
console.log(url.href, rows.length, "states,",bytes.length,"bytes");
