function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const expectedToken = props.getProperty('WEBHOOK_TOKEN');
    if (!expectedToken) return json({ ok: false, error: 'WEBHOOK_TOKEN belum diatur.' });

    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (data.token !== expectedToken) return json({ ok: false, error: 'Token tidak valid.' });

    const spreadsheetId = props.getProperty('SPREADSHEET_ID');
    if (!spreadsheetId) return json({ ok: false, error: 'SPREADSHEET_ID belum diatur.' });
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('Absensi');
    if (!sheet) return json({ ok: false, error: 'Tab Absensi tidak ditemukan.' });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow([data.date, data.name, data.time, data.status]);
    } finally {
      lock.releaseLock();
    }
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: String(error) });
  }
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
