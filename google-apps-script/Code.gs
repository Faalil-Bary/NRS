/**
 * Nabaviyyah Religious School, Dadalla, Galle
 * Google Sheets Live Attendance Sync + Full Backup Receiver (Apps Script)
 *
 * Supports TWO actions automatically:
 * 1. "updateAttendance" (triggered live whenever a teacher saves Sunday attendance):
 *    - Finds each student by ADMISSION NO in your existing main sheet tab
 *    - Finds (or creates) the Sunday date column (matches M/D like "1/11", "12/6", YYYY-MM-DD, or Date cells)
 *    - Sets TRUE / FALSE checkboxes directly — preserving ALL your existing formulas & summary tables!
 * 2. "fullBackup" (triggered when Admin clicks "Sync All Data Now"):
 *    - Refreshes 4 separate backup tabs ("NRS Backup - Students", "NRS Backup - Classwise",
 *      "NRS Backup - Matrix", "NRS Backup - Log") without overwriting your main sheet.
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Paste this script and set SYNC_SECRET to match your NRS App -> Google Sheets Backup page
 * 3. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)
 * 4. Copy the Web App URL (/exec) into NRS App -> Google Sheets Backup
 */

const SYNC_SECRET = "REPLACE_WITH_YOUR_SYNC_SECRET";

function headerMatchesDate(cellValue, isoDate) {
  const parts = isoDate.split("-"); // [YYYY, MM, DD]
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);

  if (cellValue instanceof Date && !isNaN(cellValue.getTime())) {
    return (
      cellValue.getFullYear() === y &&
      cellValue.getMonth() + 1 === m &&
      cellValue.getDate() === d
    );
  }

  const s = String(cellValue || "").trim();
  if (!s) return false;
  if (s === isoDate) return true;
  if (s === m + "/" + d) return true; // M/D format e.g. "1/11", "12/6"
  if (s === (m < 10 ? "0" + m : m) + "/" + (d < 10 ? "0" + d : d)) return true;
  if (s === d + "/" + m + "/" + y) return true;
  if (s === m + "/" + d + "/" + y) return true;
  return false;
}

function handleLiveAttendanceUpdate(ss, payload) {
  const sheetName = (payload.mainSheetName || "").trim();
  const sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) {
    return { ok: false, error: "Could not find sheet tab: " + sheetName };
  }

  const sessionDate = payload.sessionDate; // YYYY-MM-DD
  const records = payload.records || [];
  if (!sessionDate || !records.length) {
    return { ok: true, updatedRows: 0 };
  }

  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headerValues = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  // 1. Find ADMISSION NO column (defaults to Column B = index 1)
  let admColIdx = 1;
  for (let c = 0; c < headerValues.length; c++) {
    const h = String(headerValues[c] || "").trim().toUpperCase();
    if (h.indexOf("ADMISSION") !== -1 || h.indexOf("INDEX") !== -1) {
      admColIdx = c;
      break;
    }
  }

  // 2. Find matching Sunday date column in Row 1 (or create one automatically!)
  let dateColIdx = -1;
  let parentsMeetingColIdx = -1;
  for (let c = 0; c < headerValues.length; c++) {
    if (headerMatchesDate(headerValues[c], sessionDate)) {
      dateColIdx = c;
      break;
    }
    const hUpper = String(headerValues[c] || "").trim().toUpperCase();
    if (hUpper.indexOf("PARENTS") !== -1 && hUpper.indexOf("MEETING") !== -1) {
      parentsMeetingColIdx = c;
    }
  }

  const dateParts = sessionDate.split("-");
  const shortHeader = Number(dateParts[1]) + "/" + Number(dateParts[2]); // e.g. "1/4"

  if (dateColIdx === -1) {
    if (parentsMeetingColIdx !== -1) {
      // Insert new Sunday column right before PARENTS' MEETING so existing formulas expand cleanly
      sheet.insertColumnBefore(parentsMeetingColIdx + 1);
      dateColIdx = parentsMeetingColIdx;
    } else {
      dateColIdx = lastCol;
    }
    sheet.getRange(1, dateColIdx + 1).setValue(shortHeader);
    // Row 2 in NRS sheet has TRUE check row
    if (lastRow >= 2 && sheet.getRange(2, admColIdx + 1).getValue() === "") {
      sheet.getRange(2, dateColIdx + 1).insertCheckboxes().setValue(true);
    }
  }

  // 3. Build Admission No -> Row Index map
  const admValues = sheet.getRange(1, admColIdx + 1, lastRow, 1).getValues();
  const rowByAdm = {};
  for (let r = 1; r < admValues.length; r++) {
    const adm = String(admValues[r][0] || "").trim().toUpperCase();
    if (adm) {
      rowByAdm[adm] = r + 1; // 1-indexed sheet row
    }
  }

  // 4. Update ONLY matching student cells with boolean TRUE / FALSE checkboxes
  let updatedRows = 0;
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const admKey = String(rec.admissionNo || "").trim().toUpperCase();
    const rowNum = rowByAdm[admKey];
    if (!rowNum) continue;

    const cell = sheet.getRange(rowNum, dateColIdx + 1);
    const val = rec.status === "PRESENT";
    cell.insertCheckboxes();
    cell.setValue(val);
    updatedRows++;
  }

  return {
    ok: true,
    updatedRows: updatedRows,
    columnHeader: shortHeader,
    sheetName: sheet.getName(),
    updatedAt: new Date().toISOString(),
  };
}

function handleFullBackup(ss, payload) {
  const sheetsData = payload.sheets || {};
  const sheetNames = Object.keys(sheetsData);

  for (let i = 0; i < sheetNames.length; i++) {
    const name = sheetNames[i];
    const rows = sheetsData[name];
    if (!Array.isArray(rows) || rows.length === 0) continue;

    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    } else {
      sheet.clearContents();
    }

    const numRows = rows.length;
    const numCols = rows[0].length;
    sheet.getRange(1, 1, numRows, numCols).setValues(rows);

    const headerRange = sheet.getRange(1, 1, 1, numCols);
    headerRange.setBackground("#0f5132");
    headerRange.setFontColor("#ffffff");
    headerRange.setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    sheetsUpdated: sheetNames.length,
  };
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");

    if (SYNC_SECRET && payload.secret !== SYNC_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Invalid sync secret." })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const result =
      payload.action === "updateAttendance"
        ? handleLiveAttendanceUpdate(ss, payload)
        : handleFullBackup(ss, payload);

    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
