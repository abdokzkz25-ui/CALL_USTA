export type FleetTruckCsvRow = {
  plate: string;
  truck_type: string;
  make: string | null;
  model: string | null;
  year: number | null;
  depot_name: string;
  depot_address: string;
  depot_latitude: number;
  depot_longitude: number;
  destination: string | null;
};

export type FleetCsvError =
  | "empty"
  | "malformed"
  | "headers"
  | "tooManyRows"
  | "rowShape"
  | "invalidPlate"
  | "duplicatePlate"
  | "invalidYear"
  | "invalidLocation"
  | "invalidText"
  | "countMismatch";

const HEADERS = [
  "plate",
  "truck_type",
  "make",
  "model",
  "year",
  "depot_name",
  "depot_address",
  "depot_latitude",
  "depot_longitude",
] as const;
// Optional, so files made from the older template still import.
const OPTIONAL_HEADER = "destination";

export const MAX_FLEET_CSV_BYTES = 512 * 1024;
export const MAX_FLEET_CSV_ROWS = 500;

// Header line decides the separator: Turkish Excel saves ';' and uses ',' for decimals.
function detectDelimiter(input: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  for (const char of input) {
    if (char === '"') inQuotes = !inQuotes;
    else if (inQuotes) continue;
    else if (char === "\r" || char === "\n") break;
    else if (char === ",") commas += 1;
    else if (char === ";") semicolons += 1;
  }
  return semicolons > commas ? ";" : ",";
}

function parseRecords(input: string, delimiter: string): string[][] | null {
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteClosed = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
        quoteClosed = true;
      } else {
        field += char;
      }
      continue;
    }

    if (char === delimiter) {
      row.push(field);
      field = "";
      quoteClosed = false;
      continue;
    }
    if (char === "\r" || char === "\n") {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field);
      records.push(row);
      row = [];
      field = "";
      quoteClosed = false;
      continue;
    }
    if (char === '"' && field.length === 0 && !quoteClosed) {
      inQuotes = true;
      continue;
    }
    if (quoteClosed && char.trim() !== "") return null;
    field += char;
  }

  if (inQuotes) return null;
  if (field.length || row.length || quoteClosed) {
    row.push(field);
    records.push(row);
  }
  return records;
}

export function parseFleetTruckCsv(
  source: string,
  expectedCount?: number,
): { rows: FleetTruckCsvRow[]; error?: FleetCsvError; line?: number } {
  const csv = source.replace(/^﻿/, "");
  if (!csv.trim()) return { rows: [], error: "empty" };
  const delimiter = detectDelimiter(csv);
  const records = parseRecords(csv, delimiter);
  if (!records || records.length === 0) return { rows: [], error: "malformed" };

  const headers = records[0].map((value) => value.trim().toLowerCase());
  if (new Set(headers).size !== headers.length ||
    HEADERS.some((header) => !headers.includes(header)) ||
    headers.length !== HEADERS.length + (headers.includes(OPTIONAL_HEADER) ? 1 : 0)) {
    return { rows: [], error: "headers" };
  }

  // Spreadsheet row = record position + 1 (header is 1); blank rows keep their place.
  const dataRows = records
    .map((record, position) => ({ record, line: position + 1 }))
    .slice(1)
    .filter(({ record }) => record.some((value) => value.trim() !== ""));
  if (dataRows.length > MAX_FLEET_CSV_ROWS) return { rows: [], error: "tooManyRows" };
  if (expectedCount === undefined) {
    if (dataRows.length === 0) return { rows: [], error: "empty" };
  } else if (dataRows.length !== expectedCount) {
    return { rows: [], error: "countMismatch" };
  }

  const index = new Map(headers.map((header, position) => [header, position]));
  const seenPlates = new Set<string>();
  const rows: FleetTruckCsvRow[] = [];

  for (const { record, line } of dataRows) {
    if (record.length !== headers.length) return { rows: [], error: "rowShape", line };
    const get = (header: (typeof HEADERS)[number] | typeof OPTIONAL_HEADER) => (record[index.get(header) ?? -1] ?? "").trim();
    // ';' files use a decimal comma (40,8123); ',' files never do.
    const getCoordinate = (header: (typeof HEADERS)[number]) =>
      delimiter === ";" ? get(header).replace(",", ".") : get(header);
    const plate = get("plate").toLocaleUpperCase("tr-TR");
    const truckType = get("truck_type");
    const make = get("make");
    const model = get("model");
    const yearText = get("year");
    const depotName = get("depot_name");
    const depotAddress = get("depot_address");
    const destination = get(OPTIONAL_HEADER);
    const latitudeText = getCoordinate("depot_latitude");
    const longitudeText = getCoordinate("depot_longitude");
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);

    if (!plate || plate.length > 32) return { rows: [], error: "invalidPlate", line };
    const normalizedPlate = plate.replace(/\s+/g, "");
    if (seenPlates.has(normalizedPlate)) return { rows: [], error: "duplicatePlate", line };
    seenPlates.add(normalizedPlate);
    if (!truckType || truckType.length > 60 || make.length > 60 || model.length > 60 || depotName.length > 120 || depotAddress.length > 240 || destination.length > 240) {
      return { rows: [], error: "invalidText", line };
    }

    let year: number | null = null;
    if (yearText) {
      year = Number(yearText);
      if (!Number.isInteger(year) || year < 1950 || year > 2100) return { rows: [], error: "invalidYear", line };
    }
    if (
      !depotName ||
      !depotAddress ||
      !latitudeText ||
      !longitudeText ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 ||
      longitude < -180 || longitude > 180
    ) {
      return { rows: [], error: "invalidLocation", line };
    }

    rows.push({
      plate,
      truck_type: truckType,
      make: make || null,
      model: model || null,
      year,
      depot_name: depotName,
      depot_address: depotAddress,
      depot_latitude: latitude,
      depot_longitude: longitude,
      destination: destination || null,
    });
  }

  return expectedCount === undefined || rows.length === expectedCount ? { rows } : { rows: [], error: "countMismatch" };
}
