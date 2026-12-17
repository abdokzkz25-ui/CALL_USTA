// Run: npx tsx src/lib/data/fleet-csv.test.ts
import assert from "node:assert/strict";
import { parseFleetTruckCsv } from "./fleet-csv";

const HEADER = "plate,truck_type,make,model,year,depot_name,depot_address,depot_latitude,depot_longitude";
const ROW = "34 ABC 123,Tır,Mercedes,Actros,2020,Merkez Depo,Kadıköy İstanbul,41.0082,28.9784";

// all-quoted file is accepted
{
  const csv = [
    '"plate","truck_type","make","model","year","depot_name","depot_address","depot_latitude","depot_longitude"',
    '"34 ABC 123","Tır","Mercedes","Actros","2020","Merkez Depo","Kadıköy İstanbul","41.0082","28.9784"',
  ].join("\n");
  const result = parseFleetTruckCsv(csv, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.rows[0].plate, "34 ABC 123");
  assert.equal(result.rows[0].year, 2020);
}

// escaped quotes
{
  const csv = `${HEADER}\n34 ABC 1,Tır,,,,"Depo ""A"" girişi",Kadıköy,41.0,28.9`;
  const result = parseFleetTruckCsv(csv, 1);
  assert.equal(result.rows[0].depot_name, 'Depo "A" girişi');
}

// comma inside quotes stays in one field
{
  const csv = `${HEADER}\n34 ABC 1,Tır,,,,Merkez,"Kadıköy, İstanbul",41.0,28.9`;
  const result = parseFleetTruckCsv(csv, 1);
  assert.equal(result.rows[0].depot_address, "Kadıköy, İstanbul");
}

// CRLF line endings
{
  const result = parseFleetTruckCsv(`${HEADER}\r\n${ROW}\r\n`, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.rows.length, 1);
}

// UTF-8 BOM before the header
{
  const result = parseFleetTruckCsv(`﻿${HEADER}\n${ROW}`, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.rows.length, 1);
}

// unterminated quote is malformed
{
  const result = parseFleetTruckCsv(`${HEADER}\n"34 ABC 1,Tır,,,,Merkez,Kadıköy,41.0,28.9`, 1);
  assert.deepEqual(result, { rows: [], error: "malformed" });
}

// text after a closing quote is malformed; trailing spaces are not
{
  const bad = parseFleetTruckCsv(`${HEADER}\n"34 ABC 1"x,Tır,,,,Merkez,Kadıköy,41.0,28.9`, 1);
  assert.deepEqual(bad, { rows: [], error: "malformed" });
  const ok = parseFleetTruckCsv(`${HEADER}\n"34 ABC 1"   ,Tır,,,,Merkez,Kadıköy,41.0,28.9`, 1);
  assert.equal(ok.error, undefined);
  assert.equal(ok.rows[0].plate, "34 ABC 1");
}

// plates differing only by spaces are duplicates, reported with the spreadsheet row
{
  const csv = `${HEADER}\n${ROW}\n34  ABC 123,Tır,,,,Merkez,Kadıköy,41.0,28.9`;
  assert.deepEqual(parseFleetTruckCsv(csv, 2), { rows: [], error: "duplicatePlate", line: 3 });
}

// count mismatch when expectedCount is given
{
  assert.deepEqual(parseFleetTruckCsv(`${HEADER}\n${ROW}`, 2), { rows: [], error: "countMismatch" });
}

// expectedCount omitted: any row count is accepted, zero rows is empty
{
  assert.equal(parseFleetTruckCsv(`${HEADER}\n${ROW}`).rows.length, 1);
  assert.deepEqual(parseFleetTruckCsv(HEADER), { rows: [], error: "empty" });
  assert.deepEqual(parseFleetTruckCsv(`${HEADER}\n\n`), { rows: [], error: "empty" });
}

// semicolon file with decimal commas in coordinates; commas inside text are plain text
{
  const csv = [
    "plate;truck_type;make;model;year;depot_name;depot_address;depot_latitude;depot_longitude",
    "34 ABC 1;Tır;Mercedes;Actros;2020;Merkez;Kadıköy, İstanbul;40,8123;29,0500",
  ].join("\n");
  const result = parseFleetTruckCsv(csv, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.rows[0].depot_latitude, 40.8123);
  assert.equal(result.rows[0].depot_longitude, 29.05);
  assert.equal(result.rows[0].depot_address, "Kadıköy, İstanbul");
}

// invalid year reports its spreadsheet row; a blank row before it still counts
{
  const csv = `${HEADER}\n\n${ROW.replace(",2020,", ",1800,")}`;
  assert.deepEqual(parseFleetTruckCsv(csv, 1), { rows: [], error: "invalidYear", line: 3 });
}

// destination is optional: old files import as null, unknown or repeated columns are rejected
{
  assert.equal(parseFleetTruckCsv(`${HEADER}\n${ROW}`).rows[0].destination, null);
  assert.equal(parseFleetTruckCsv(`${HEADER},destination\n${ROW},Bursa`).rows[0].destination, "Bursa");
  assert.equal(parseFleetTruckCsv(`${HEADER},destination\n${ROW},`).rows[0].destination, null);
  assert.equal(parseFleetTruckCsv(`${HEADER},colour\n${ROW},red`).error, "headers");
  assert.equal(parseFleetTruckCsv(`${HEADER},destination,destination\n${ROW},a,b`).error, "headers");
  assert.equal(parseFleetTruckCsv(`${HEADER},destination\n${ROW},${"x".repeat(241)}`).error, "invalidText");
}

console.log("fleet-csv: all passed");
