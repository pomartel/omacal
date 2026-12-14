.pragma library
var MS_PER_DAY = 86400000
function isDayKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))
}

var MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july",
  "august", "september", "october", "november", "december"]

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

function pad2(value) {
  var n = Number(value)
  return (n < 10 ? "0" : "") + n
}

function dateKey(year, month, day) {
  return year + "-" + pad2(Number(month) + 1) + "-" + pad2(day)
}

function keyForDate(date) {
  return dateKey(date.getFullYear(), date.getMonth(), date.getDate())
}

function dateFromKey(key) {
  var parts = String(key || "").split("-")
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
}

function addDays(key, delta) {
  var date = dateFromKey(key)
  date.setDate(date.getDate() + delta)
  return keyForDate(date)
}

function daysBetween(fromKey, toKey) {
  var a = dateFromKey(fromKey)
  var b = dateFromKey(toKey)
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
    - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / MS_PER_DAY)
}

// Weeks run Monday to Sunday, as HEY draws them, and a Monday is the
// canonical name for a week in the event lines backends print.
function weekStartKey(dayKey) {
  var date = dateFromKey(dayKey)
  var weekday = (date.getDay() + 6) % 7
  return addDays(dayKey, -weekday)
}

// Every week touching the span, first to last inclusive.
function weekKeysBetween(firstKey, lastKey) {
  var keys = []
  if (!isDayKey(firstKey) || !isDayKey(lastKey) || lastKey < firstKey) return keys
  var cursor = weekStartKey(firstKey)
  while (cursor <= lastKey && keys.length < 12) {
    keys.push(cursor)
    cursor = addDays(cursor, 7)
  }
  return keys
}
