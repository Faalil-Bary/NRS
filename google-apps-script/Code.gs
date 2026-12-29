/**
 * Nabaviyyah Religious School, Dadalla, Galle
 * Google Sheets Automatic Backup Receiver (Apps Script)
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Paste this entire script and replace SYNC_SECRET with the secret from your NRS App
 * 3. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL and paste it into NRS App -> Google Sheets Backup
 */

const SYNC_SECRET = "REPLACE_WITH_YOUR_SYNC_SECRET";

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");

    if (SYNC_SECRET && payload.secret !== SYNC_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Invalid sync secret." })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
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

      // Style header row cleanly
      const headerRange = sheet.getRange(1, 1, 1, numCols);
      headerRange.setBackground("#0f5132");
      headerRange.setFontColor("#ffffff");
      headerRange.setFontWeight("bold");
      sheet.setFrozenRows(1);
    }

    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        updatedAt: new Date().toISOString(),
        sheetsUpdated: sheetNames.length,
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
