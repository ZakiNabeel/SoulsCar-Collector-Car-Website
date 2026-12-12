/**
 * SoulCars.pk — automatic listings script.
 *
 * Paste this into the SoulCars Google Sheet: Extensions → Apps Script.
 * Then follow docs/auto-listings-setup.md (set SECRET, deploy as a web app).
 *
 * The website calls this script to:
 *   check    – stop duplicates and too many submissions from one phone
 *   submit   – add a new car to the Pending tab
 *   pending  – list cars waiting for approval
 *   live     – list cars on the site (Cars tab)
 *   approve  – copy a pending car (with the owner's edits) to the Cars tab
 *   reject   – mark a pending car as rejected
 *   sold     – move a car from the Cars tab to the Sold tab
 *
 * Script properties (Project Settings → Script properties):
 *   SECRET                 required, same value as LISTINGS_SCRIPT_SECRET on the site
 *   PRIVATE_SPREADSHEET_ID optional, a separate private sheet for the Pending and
 *                          Sold tabs (they hold sellers' phone numbers and emails).
 *                          Leave blank to keep them in this sheet.
 *   DAILY_LIMIT            optional, submissions allowed per phone per 24 hours (default 3)
 */

var CARS_TAB = 'Cars';
var PENDING_TAB = 'Pending';
var SOLD_TAB = 'Sold';

var CAR_FIELDS = ['slug', 'name', 'year', 'make', 'model', 'spec', 'price', 'image', 'mileage',
  'engine', 'transmission', 'color', 'condition', 'location', 'description', 'seller',
  'images_folder', 'featured', 'pinned', 'category'];

var PENDING_META = ['id', 'submitted_at', 'status', 'seller_name', 'seller_phone', 'seller_email',
  'notes', 'reviewed_at', 'reason'];
var PENDING_HEADERS = PENDING_META.concat(CAR_FIELDS);
var SOLD_HEADERS = ['sold_at'].concat(CAR_FIELDS);

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || body.secret !== secret) return json_({ ok: false, error: 'unauthorized' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy, try again' });
  try {
    switch (body.action) {
      case 'check': return json_(check_(body));
      case 'submit': return json_(submit_(body));
      case 'pending': return json_(pending_());
      case 'live': return json_(live_());
      case 'approve': return json_(approve_(body));
      case 'reject': return json_(reject_(body));
      case 'sold': return json_(sold_(body));
      default: return json_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

// ── Sheets ────────────────────────────────────────────────────────────────────
function publicBook_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function privateBook_() {
  var id = PropertiesService.getScriptProperties().getProperty('PRIVATE_SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : publicBook_();
}
function tab_(book, name, headers) {
  var sh = book.getSheetByName(name);
  if (!sh) {
    sh = book.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows_(sh, width) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, width).getDisplayValues();
}
function phone_(p) { return String(p || '').replace(/\D/g, '').slice(-10); }
function low_(v) { return String(v || '').trim().toLowerCase(); }
function now_() { return new Date().toISOString(); }
// Values that start with = + - @ could be read as formulas; keep them as text.
function safe_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
function carValues_(car) {
  return CAR_FIELDS.map(function (f) { return safe_(car && car[f]); });
}
function carFromRow_(row, offset) {
  var car = {};
  CAR_FIELDS.forEach(function (f, i) { car[f] = row[offset + i] || ''; });
  return car;
}

// ── Actions ───────────────────────────────────────────────────────────────────
function check_(b) {
  var sh = tab_(privateBook_(), PENDING_TAB, PENDING_HEADERS);
  var limit = Number(PropertiesService.getScriptProperties().getProperty('DAILY_LIMIT')) || 3;
  var phone = phone_(b.phone);
  var since = Date.now() - 24 * 60 * 60 * 1000;
  var today = 0;
  var rows = rows_(sh, PENDING_HEADERS.length);
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (phone_(r[4]) !== phone) continue;
    var car = carFromRow_(r, PENDING_META.length);
    if (r[2] === 'Pending' && low_(car.make) === low_(b.make) && low_(car.model) === low_(b.model) &&
        String(car.year).trim() === String(b.year).trim()) {
      return { ok: true, allowed: false, reason: 'duplicate' };
    }
    if (new Date(r[1]).getTime() > since) today++;
  }
  if (today >= limit) return { ok: true, allowed: false, reason: 'limit' };
  return { ok: true, allowed: true };
}

function submit_(b) {
  var sh = tab_(privateBook_(), PENDING_TAB, PENDING_HEADERS);
  var meta = [b.id, b.submittedAt || now_(), 'Pending', b.sellerName, b.sellerPhone, b.sellerEmail,
    b.notes, '', ''].map(safe_);
  sh.appendRow(meta.concat(carValues_(b.car)));
  return { ok: true };
}

function pending_() {
  var sh = tab_(privateBook_(), PENDING_TAB, PENDING_HEADERS);
  var listings = rows_(sh, PENDING_HEADERS.length)
    .filter(function (r) { return r[2] === 'Pending'; })
    .map(function (r) {
      return {
        id: r[0], submittedAt: r[1], sellerName: r[3], sellerPhone: r[4], sellerEmail: r[5],
        notes: r[6], car: carFromRow_(r, PENDING_META.length)
      };
    });
  return { ok: true, listings: listings };
}

function live_() {
  var sh = publicBook_().getSheetByName(CARS_TAB);
  if (!sh) return { ok: true, cars: [] };
  var cars = rows_(sh, CAR_FIELDS.length)
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { return { slug: r[0], name: r[1], year: r[2], price: r[6], image: r[7] }; });
  return { ok: true, cars: cars };
}

function findPending_(sh, id) {
  var rows = rows_(sh, PENDING_HEADERS.length);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] === id) return { index: i + 2, row: rows[i] };
  }
  return null;
}

function approve_(b) {
  var sh = tab_(privateBook_(), PENDING_TAB, PENDING_HEADERS);
  var found = findPending_(sh, b.id);
  if (!found) return { ok: false, error: 'Listing not found' };
  if (found.row[2] !== 'Pending') return { ok: false, error: 'Already ' + found.row[2] };
  var values = carValues_(b.car);
  var cars = publicBook_().getSheetByName(CARS_TAB);
  if (!cars) return { ok: false, error: 'Cars tab not found' };
  cars.appendRow(values);
  sh.getRange(found.index, 3).setValue('Approved');
  sh.getRange(found.index, 8).setValue(now_());
  sh.getRange(found.index, PENDING_META.length + 1, 1, values.length).setValues([values]);
  return { ok: true };
}

function reject_(b) {
  var sh = tab_(privateBook_(), PENDING_TAB, PENDING_HEADERS);
  var found = findPending_(sh, b.id);
  if (!found) return { ok: false, error: 'Listing not found' };
  if (found.row[2] !== 'Pending') return { ok: false, error: 'Already ' + found.row[2] };
  sh.getRange(found.index, 3).setValue('Rejected');
  sh.getRange(found.index, 8).setValue(now_());
  sh.getRange(found.index, 9).setValue(safe_(b.reason));
  return { ok: true };
}

function sold_(b) {
  var cars = publicBook_().getSheetByName(CARS_TAB);
  if (!cars) return { ok: false, error: 'Cars tab not found' };
  var rows = rows_(cars, CAR_FIELDS.length);
  var target = -1;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === String(b.slug).trim() &&
        (!b.name || String(rows[i][1]).trim() === String(b.name).trim())) {
      target = i;
      break;
    }
  }
  if (target < 0) return { ok: false, error: 'Car not found on the Cars tab' };
  var sold = tab_(privateBook_(), SOLD_TAB, SOLD_HEADERS);
  sold.appendRow([now_()].concat(rows[target].map(safe_)));
  cars.deleteRow(target + 2);
  return { ok: true };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
