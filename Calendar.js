.pragma library
.import "i18n/Fr.js" as Fr
.import "Dates.js" as Dates
.import "Events.js" as Events
.import "Reminders.js" as Reminders
.import "EventEditor.js" as EventEditor

// Public API shared by the views and backends.
var isDayKey = Dates.isDayKey
var MONTH_NAMES = Dates.MONTH_NAMES
var dateKey = Dates.dateKey
var keyForDate = Dates.keyForDate
var dateFromKey = Dates.dateFromKey
var addDays = Dates.addDays
var daysBetween = Dates.daysBetween
var weekStartKey = Dates.weekStartKey
var weekKeysBetween = Dates.weekKeysBetween

var boundedString = Events.boundedString
var safeUrl = Events.safeUrl
var urlHost = Events.urlHost
var withHost = Events.withHost
var localPath = Events.localPath
var parseInstant = Events.parseInstant
var calendarKey = Events.calendarKey
var splitCalendarKey = Events.splitCalendarKey
var normalizedCalendarKey = Events.normalizedCalendarKey
var eventKey = Events.eventKey
var normalizeEvent = Events.normalizeEvent
var eventDayKeys = Events.eventDayKeys
var compareEvents = Events.compareEvents
var indexByDay = Events.indexByDay
var eventsForDay = Events.eventsForDay
var spanPosition = Events.spanPosition
var dayChips = Events.dayChips
var hasEnded = Events.hasEnded
var isNow = Events.isNow
var isDeclined = Events.isDeclined
var withoutDeclined = Events.withoutDeclined
var currentOrNextEvent = Events.currentOrNextEvent
var formatTime = Events.formatTime
var eventRangeLabel = Events.eventRangeLabel
var eventTimeOnDay = Events.eventTimeOnDay
var durationLabel = Events.durationLabel
var relativeDayLabel = Events.relativeDayLabel
var calendarLabel = Events.calendarLabel
var calendarPalette = Events.calendarPalette
var calendarInk = Events.calendarInk
var todayColor = Events.todayColor
var calendarColor = Events.calendarColor

var reminderKey = Reminders.reminderKey
var dueReminders = Reminders.dueReminders
var reminderLead = Reminders.reminderLead
var notificationBody = Reminders.notificationBody
var notificationIcon = Reminders.notificationIcon
var reminderMarker = Reminders.reminderMarker
var notifyCommand = Reminders.notifyCommand

var parseClock = EventEditor.parseClock
var parseDay = EventEditor.parseDay
var nudgeClock = EventEditor.nudgeClock
var shiftClock = EventEditor.shiftClock
var cycle = EventEditor.cycle
var suggestedStart = EventEditor.suggestedStart
var reminderChoices = EventEditor.reminderChoices
var zonesCommand = EventEditor.zonesCommand
var isZoneName = EventEditor.isZoneName
var parseZones = EventEditor.parseZones
var matchZones = EventEditor.matchZones
var zoneLabel = EventEditor.zoneLabel
var zoneCity = EventEditor.zoneCity
var validateEvent = EventEditor.validateEvent
var eventFormValues = EventEditor.eventFormValues
var editsOneDay = EventEditor.editsOneDay
var editRequest = EventEditor.editRequest

// Calendar for Omarchy's calendar model: every piece of date, event and bar math, and
// nothing about any one calendar service.
//
// Model.js is Omarchy's own clock model and stays byte-for-byte stock, so a
// newer Omarchy can be dropped in over it. Where events come from is a
// backend's business (backends/*.js). Like Model.js this is Qt-free, so it
// runs under plain node (tests/run); the QML owns every pixel and process.
//
// ---- Backends
//
// A backend is a file of command lines, and every command prints one of
// these standard shapes, so this file is the only one that parses:
//
//   Events, one JSON line per week or span:
//     {"week": "YYYY-MM-DD", "events": [event...]}       a Monday-named week
//     {"week": "YYYY-MM-DD", "error": true}               that week failed
//     {"list": true, "first": KEY, "last": KEY, "events": [event...]}
//       a whole span, with repeating series given once, to be unrolled
//     {"list": true, "first": KEY, "last": KEY, "error": true}
//   where an event is { id, title, all_day, starts_at, ends_at (ISO 8601),
//     calendar, color (a name or #hex), calendar_id, location, url,
//     join_url, join_title, status, reminders: [ISO 8601...],
//     reminder_leads: [seconds...], recurring, occurrence_id, parent_id,
//     repeat_kind, repeat_description, editable }; only id, title and
//     starts_at are required. An all-day event's ends_at is its last day.
//
//   Calendars: [{ id, name, color, kind, owned }]
//   Time tracks: [{ id, name, named, notes, starts_at, ends_at }]
//   The track under way: { ok: true, track: { id, name, starts_at } | null }
//
// Several backends can be read at once (HEY, Google, calendar feeds). Each
// is a source, named by its backend's id, and what it prints is parsed with
// that name: an event or calendar carries its `source`, and a calendar is
// known everywhere by its key, "source:id", so two services' ids never meet.
//
// Writes are built from validateEvent's checked request, and go to the
// backend the calendar belongs to.


var cliOutputByteLimit = 4 * 1024 * 1024
var maximumEventCount = 2000

function normalizeEvents(list, source) {
  var events = []
  var raw = Array.isArray(list) ? list : []
  for (var i = 0; i < raw.length && events.length < maximumEventCount; i++) {
    var event = normalizeEvent(raw[i], source)
    if (event) events.push(event)
  }
  return events
}

// One line per week: { week, events } or { week, error: true }. Returns a map
// from week key to its events, with `null` for a week that failed, or null
// when the output as a whole is unusable.
function parseRangeOutput(raw, source, metadata) {
  var text = String(raw === undefined || raw === null ? "" : raw)
  if (text.length > cliOutputByteLimit) return null

  var weeks = {}
  var found = false
  var lines = text.split("\n")
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/^\s+|\s+$/g, "")
    if (line === "") continue
    var parsed
    try {
      parsed = JSON.parse(line)
    } catch (e) {
      continue
    }
    if (metadata && parsed && Array.isArray(parsed.calendars))
      metadata.calendars = parseCalendars(JSON.stringify(parsed.calendars), source)
    if (parsed && parsed.list === true && isDayKey(parsed.first) && isDayKey(parsed.last)) {
      found = true
      var listed = parsed.error === true || !Array.isArray(parsed.events)
        ? null
        : expandAll(normalizeEvents(parsed.events, source), parsed.first, parsed.last)
      var spanWeeks = weekKeysBetween(parsed.first, parsed.last)
      var bucketed = listed === null ? null : bucketByWeek(listed, spanWeeks)
      for (var w = 0; w < spanWeeks.length; w++)
        weeks[spanWeeks[w]] = bucketed === null ? null : bucketed[spanWeeks[w]]
      continue
    }
    if (!parsed || !isDayKey(parsed.week)) continue
    found = true
    weeks[parsed.week] = parsed.error === true || !Array.isArray(parsed.events)
      ? null
      : normalizeEvents(parsed.events, source)
  }
  return found ? weeks : null
}

// What a helper said went wrong while reading weeks, from the
// { ok: false, error } line it adds after the failed weeks, or "".
function rangeOutputError(raw) {
  var lines = String(raw === undefined || raw === null ? "" : raw).split("\n")
  for (var i = 0; i < lines.length && i < 64; i++) {
    var line = lines[i].replace(/^\s+|\s+$/g, "")
    if (line.indexOf("\"error\"") === -1) continue
    try {
      var parsed = JSON.parse(line)
      if (parsed && parsed.ok === false && typeof parsed.error === "string") return boundedString(parsed.error, 300)
    } catch (e) {
      continue
    }
  }
  return ""
}

// Whether that failure asks to sign in again.
function rangeOutputSignIn(raw) {
  var lines = String(raw === undefined || raw === null ? "" : raw).split("\n")
  for (var i = 0; i < lines.length && i < 64; i++) {
    var line = lines[i].replace(/^\s+|\s+$/g, "")
    if (line.indexOf("\"signIn\"") === -1) continue
    try {
      var parsed = JSON.parse(line)
      if (parsed && parsed.ok === false && parsed.signIn === true) return true
    } catch (e) {
      continue
    }
  }
  return false
}

function parseCalendars(raw, source) {
  var text = String(raw === undefined || raw === null ? "" : raw).replace(/^\s+|\s+$/g, "")
  if (text === "") return null
  var parsed
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return null
  }
  if (!Array.isArray(parsed)) return null

  var from = boundedString(source, 32)
  var calendars = []
  for (var i = 0; i < parsed.length && calendars.length < 100; i++) {
    var c = parsed[i]
    var id = c ? boundedString(c.id, 256) : ""
    if (id === "" || id === "0") continue
    calendars.push({
      id: id,
      key: calendarKey(from, id),
      source: from,
      name: boundedString(c.name, 128),
      color: boundedString(c.color, 32).toLowerCase(),
      kind: boundedString(c.kind, 32),
      owned: c.owned === true
    })
  }
  return calendars
}

// Calendars a new event can go on: the ones you own. "Maybe" is HEY's own
// holding pen for tentative plans and is kept, last among its service's
// calendars, the way HEY lists it.
function writableCalendars(calendars) {
  var list = Array.isArray(calendars) ? calendars : []
  var out = []
  var maybe = []
  for (var i = 0; i < list.length; i++) {
    if (i > 0 && list[i].source !== list[i - 1].source) {
      out = out.concat(maybe)
      maybe = []
    }
    if (!list[i].owned) continue
    if (list[i].kind === "maybe") maybe.push(list[i])
    else out.push(list[i])
  }
  return out.concat(maybe)
}

// A list of calendars with a heading before each service's, for the pills,
// when they come from more than one service: { heading, key } entries
// between the calendars. One service's calendars come back as they are.
function groupedCalendars(calendars) {
  var list = Array.isArray(calendars) ? calendars : []
  var sources = {}
  for (var i = 0; i < list.length; i++) sources[list[i].source] = true
  if (Object.keys(sources).length < 2) return list
  var out = []
  for (var j = 0; j < list.length; j++) {
    if (j === 0 || list[j].source !== list[j - 1].source)
      out.push({ heading: String(list[j].service || list[j].source || ""), key: "heading:" + list[j].source })
    out.push(list[j])
  }
  return out
}

// Every source's calendars in one list, each with the label the panel shows:
// its name, and the service's after it where two services share a name
// ("Personal · Google"). `sources` is [{ name, calendars }], in order.
function mergeCalendars(sources) {
  var all = []
  var counts = {}
  var list = Array.isArray(sources) ? sources : []
  for (var s = 0; s < list.length; s++) {
    var calendars = Array.isArray(list[s].calendars) ? list[s].calendars : []
    for (var i = 0; i < calendars.length; i++) {
      var name = String(calendars[i].name).toLowerCase()
      if (!counts[name]) counts[name] = {}
      counts[name][s] = true
      all.push({ calendar: calendars[i], source: s })
    }
  }
  var out = []
  for (var j = 0; j < all.length; j++) {
    var copy = {}
    for (var field in all[j].calendar) copy[field] = all[j].calendar[field]
    var shared = Object.keys(counts[String(copy.name).toLowerCase()]).length > 1
    copy.service = String(list[all[j].source].name || "")
    copy.label = shared ? copy.name + " · " + copy.service : copy.name
    out.push(copy)
  }
  return out
}

// The track under way, from its standard shape: the track, null when
// nothing is running, or undefined when the answer was unusable.
function parseCurrentTrack(raw) {
  var text = String(raw === undefined || raw === null ? "" : raw).replace(/^\s+|\s+$/g, "")
  if (text === "") return undefined
  var parsed
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return undefined
  }
  if (!parsed || parsed.ok !== true) return undefined
  var track = parsed.track
  if (!track || typeof track !== "object") return null
  var startMs = parseInstant(track.starts_at)
  if (startMs === null) return null
  return {
    id: boundedString(track.id, 32),
    title: boundedString(track.name, 256),
    startMs: startMs
  }
}

// A finished track, shaped enough like a timed event that the same day
// math files it: the days it covers, where it starts and ends.
function normalizeTimeTrack(raw) {
  if (!raw || typeof raw !== "object") return null
  var startMs = parseInstant(raw.starts_at)
  var endMs = parseInstant(raw.ends_at)
  if (startMs === null) return null
  return {
    key: "track:" + boundedString(raw.id, 32),
    id: boundedString(raw.id, 32),
    name: boundedString(raw.name, 256) || "Time track",
    named: raw.named === true,
    notes: boundedString(raw.notes, 1024),
    allDay: false,
    startMs: startMs,
    endMs: endMs === null || endMs < startMs ? startMs : endMs
  }
}

function parseTimeTracks(raw) {
  var text = String(raw === undefined || raw === null ? "" : raw).replace(/^\s+|\s+$/g, "")
  if (text === "") return null
  var parsed
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return null
  }
  if (!Array.isArray(parsed)) return null
  var tracks = []
  for (var i = 0; i < parsed.length && tracks.length < 1000; i++) {
    var track = normalizeTimeTrack(parsed[i])
    if (track) tracks.push(track)
  }
  return tracks
}

// Day key → that day's tracks, earliest first.
function tracksByDay(tracks) {
  var index = {}
  var list = Array.isArray(tracks) ? tracks : []
  for (var i = 0; i < list.length; i++) {
    var keys = eventDayKeys(list[i])
    for (var k = 0; k < keys.length; k++) {
      if (!index[keys[k]]) index[keys[k]] = []
      index[keys[k]].push(list[i])
    }
  }
  for (var key in index) index[key].sort(function(a, b) { return a.startMs - b.startMs })
  return index
}

// Time tracked on a day: only the part of each track that falls on it.
function trackedOnDay(tracks, dayKey) {
  var dayStart = dateFromKey(dayKey).getTime()
  var dayEnd = dateFromKey(addDays(dayKey, 1)).getTime()
  var total = 0
  var list = Array.isArray(tracks) ? tracks : []
  for (var i = 0; i < list.length; i++)
    total += Math.max(0, Math.min(list[i].endMs, dayEnd) - Math.max(list[i].startMs, dayStart))
  return total
}

// The track a stop just finished: the newest one that ended after `sinceMs`.
function newestTrackSince(tracks, sinceMs) {
  var best = null
  var list = Array.isArray(tracks) ? tracks : []
  for (var i = 0; i < list.length; i++)
    if (list[i].endMs >= sinceMs && (!best || list[i].endMs > best.endMs)) best = list[i]
  return best
}

// ---------------------------------------------------------------------------
// Repeats, for backends that list a series once
// ---------------------------------------------------------------------------

// A span line lists each series once, on the day it began, with only the
// name of its schedule (hey-cli 1.3's `hey event list` answers this way). These are HEY's presets, which is
// what its own form creates. A custom schedule ("rrule") is opaque except
// for its description; the common yearly one is recognised from that, and
// anything else shows on its first day only.
var repeatSteps = {
  "every_day": { days: 1 },
  "every_weekday": { days: 1, weekdays: true },
  "every_week": { days: 7 },
  "every_other_week": { days: 14 },
  "every_day_of_month": { months: 1 },
  "every_year": { months: 12 }
}

function repeatStep(event) {
  if (repeatSteps[event.repeatKind]) return repeatSteps[event.repeatKind]
  if (event.repeatKind === "rrule" && /^yearly on the \d+\w* day of the month in \w+$/i.test(event.repeatDescription))
    return repeatSteps.every_year
  return null
}

// "every week until September  3, 2026" → "2026-09-03".
function repeatUntil(description) {
  var match = /until\s+([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})/.exec(String(description || ""))
  if (!match) return ""
  var month = MONTH_NAMES.indexOf(match[1].toLowerCase())
  if (month === -1) return ""
  return dateKey(parseInt(match[3], 10), month, parseInt(match[2], 10))
}

// "every day 5 times" → 5.
function repeatTimes(description) {
  var match = /(\d+)\s+times/.exec(String(description || ""))
  return match ? parseInt(match[1], 10) : 0
}

// The n-th occurrence's local start date, or null when that month or year
// has no such day (the 31st, or February 29th), which HEY skips.
function occurrenceDate(start, step, n) {
  var date
  if (step.months) {
    date = new Date(start.getFullYear(), start.getMonth() + step.months * n, start.getDate(),
      start.getHours(), start.getMinutes(), start.getSeconds())
    return date.getDate() === start.getDate() ? date : null
  }
  date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + step.days * n,
    start.getHours(), start.getMinutes(), start.getSeconds())
  return date
}

function shiftEvent(event, startDate, firstDayKey) {
  var copy = {}
  for (var field in event) copy[field] = event[field]
  if (event.allDay) {
    // Floating dates: moved as text, never through a timezone.
    var span = daysBetween(String(event.startsAt).substr(0, 10), String(event.endsAt).substr(0, 10))
    var newKey = keyForDate(startDate)
    copy.startsAt = newKey + "T00:00:00Z"
    copy.endsAt = addDays(newKey, Math.max(0, span)) + "T00:00:00Z"
  } else {
    var length = (event.endMs || event.startMs) - event.startMs
    copy.startMs = startDate.getTime()
    copy.endMs = copy.startMs + length
    copy.startsAt = new Date(copy.startMs).toISOString()
    copy.endsAt = new Date(copy.endMs).toISOString()
  }
  copy.recurring = true
  copy.key = eventKey(event.source, event.seriesId, copy.startsAt)
  return copy
}

// A series' occurrences that touch firstKey..lastKey. Occurrences are
// counted from the series' first day so "5 times" stops where HEY stops;
// the count is jumped ahead where the step allows, so a daily series from
// 1987 does not walk every day since.
function expandRecurring(event, firstKey, lastKey) {
  var step = repeatStep(event)
  if (!step) return [event]

  var allDay = event.allDay
  var start = allDay ? dateFromKey(String(event.startsAt).substr(0, 10)) : new Date(event.startMs)
  var firstKeyOfSeries = keyForDate(start)
  var until = repeatUntil(event.repeatDescription)
  var times = repeatTimes(event.repeatDescription)
  // The longest an occurrence can run back into the range from before it.
  var lookBack = Math.max(0, eventDayKeys(event).length)
  var from = addDays(firstKey, -lookBack)

  var n = 0
  if (!step.weekdays && !times) {
    var gap = daysBetween(firstKeyOfSeries, from)
    if (step.days && gap > 0) n = Math.floor(gap / step.days)
    else if (step.months && gap > 0) n = Math.max(0, Math.floor(gap / (31 * step.months)))
  }

  var out = []
  var counted = n
  for (var guard = 0; guard < 5000; guard++, n++) {
    var date = occurrenceDate(start, step, n)
    if (date === null) continue
    var key = keyForDate(date)
    if (key > lastKey) break
    if (until !== "" && key > until) break
    if (step.weekdays && (date.getDay() === 0 || date.getDay() === 6)) continue
    counted++
    if (times && counted > times) break
    var occurrence = n === 0 ? event : shiftEvent(event, date, firstKey)
    var days = eventDayKeys(occurrence)
    if (days.length > 0 && days[days.length - 1] >= firstKey && days[0] <= lastKey) out.push(occurrence)
  }
  return out
}

function expandAll(events, firstKey, lastKey) {
  var out = []
  for (var i = 0; i < events.length && out.length < maximumEventCount; i++) {
    var expanded = events[i].repeatKind !== "" ? expandRecurring(events[i], firstKey, lastKey) : [events[i]]
    for (var j = 0; j < expanded.length; j++) {
      var days = eventDayKeys(expanded[j])
      // `hey event list` is generous about its window; anything that does
      // not actually touch the span is dropped here.
      if (days.length > 0 && days[days.length - 1] >= firstKey && days[0] <= lastKey) out.push(expanded[j])
    }
  }
  return out
}

// Files each event under every HEY week it touches, the way `hey event
// week` would have answered.
function bucketByWeek(events, weekKeys) {
  var buckets = {}
  for (var w = 0; w < weekKeys.length; w++) buckets[weekKeys[w]] = []
  for (var i = 0; i < events.length; i++) {
    var days = eventDayKeys(events[i])
    var filed = {}
    for (var d = 0; d < days.length; d++) {
      var week = weekStartKey(days[d])
      if (buckets[week] && !filed[week]) {
        buckets[week].push(events[i])
        filed[week] = true
      }
    }
  }
  return buckets
}

// The live response wins if the disk snapshot arrives second.
function restoreWeeks(current, saved, source) {
  var cache = Object.assign({}, current)
  for (var key in saved) {
    var entry = saved[key]
    if (!isDayKey(key) || !entry || !Array.isArray(entry.events) || typeof entry.at !== "number" || cache[key]) continue
    cache[key] = {events: normalizeEvents(entry.events, source), at: entry.at * 1000, cached: true}
  }
  return cache
}

// Drop copies of events spanning multiple weeks.
function mergeWeeks(cache) {
  var seen = {}
  var out = []
  var map = cache || {}
  var keys = Object.keys(map).sort()
  for (var i = 0; i < keys.length; i++) {
    var entry = map[keys[i]]
    var events = entry && Array.isArray(entry.events) ? entry.events : []
    for (var j = 0; j < events.length; j++) {
      if (seen[events[j].key]) continue
      seen[events[j].key] = true
      out.push(events[j])
    }
  }
  return out
}

// The `hiddenCalendars` setting: calendar keys ("hey:7", as the settings
// write it, hiding that one calendar), and names typed by hand ("Todoist",
// hiding every calendar of that name, whatever the service). Names are
// matched without case; keys exactly.
var hiddenKeyPattern = /^(hey|google|feeds):\S/

function parseHiddenCalendars(value) {
  var list = Array.isArray(value) ? value : String(value || "").split(",")
  var out = []
  for (var i = 0; i < list.length; i++) {
    var entry = String(list[i] || "").replace(/^\s+|\s+$/g, "")
    if (!hiddenKeyPattern.test(entry)) entry = entry.toLowerCase()
    if (entry !== "" && out.indexOf(entry) === -1) out.push(entry)
  }
  return out
}

// Whether a calendar ({ key, name }) or an event ({ calendarKey, calendar })
// is hidden.
function isHidden(item, hidden) {
  var entries = Array.isArray(hidden) ? hidden : []
  if (entries.length === 0 || !item) return false
  var event = item.calendar !== undefined || item.calendarKey !== undefined
  var key = String(event ? item.calendarKey : item.key)
  var name = String(event ? item.calendar : item.name).toLowerCase()
  return entries.indexOf(key) !== -1 || entries.indexOf(name) !== -1
}

function withoutHidden(events, hidden) {
  var entries = Array.isArray(hidden) ? hidden : []
  if (entries.length === 0) return events
  var out = []
  for (var i = 0; i < events.length; i++)
    if (!isHidden(events[i], entries)) out.push(events[i])
  return out
}

// The setting with one calendar shown or hidden, and no other: a name that
// hid it along with others becomes the others' keys.
function toggleHidden(hidden, calendar, calendars) {
  var entries = Array.isArray(hidden) ? hidden.slice() : []
  var list = Array.isArray(calendars) ? calendars : []
  if (!calendar) return entries
  var key = String(calendar.key)
  var name = String(calendar.name).toLowerCase()
  if (!isHidden(calendar, entries)) {
    entries.push(key)
    return entries
  }
  var out = []
  for (var i = 0; i < entries.length; i++) {
    if (entries[i] === key) continue
    if (entries[i] !== name) { out.push(entries[i]); continue }
    for (var c = 0; c < list.length; c++) {
      var other = String(list[c].key)
      if (other !== key && String(list[c].name).toLowerCase() === name && out.indexOf(other) === -1) out.push(other)
    }
  }
  return out
}

var defaultAlertLeadMinutes = 15

function normalizedAlertLead(value) {
  var minutes = Math.round(Number(value))
  if (!isFinite(minutes) || minutes < 0) return defaultAlertLeadMinutes
  return Math.min(240, minutes)
}

// The event the bar's calendar glyph is warning about, or null. One under
// way still counts: an indicator that goes dark the moment the meeting
// starts tells you the opposite of what you need. All-day events never
// count; a birthday is not something you are late for.
function imminentEvent(events, nowMs, leadMinutes) {
  var lead = normalizedAlertLead(leadMinutes)
  if (lead <= 0) return null
  var horizon = nowMs + lead * 60000
  var list = Array.isArray(events) ? events : []
  var soonest = null
  for (var i = 0; i < list.length; i++) {
    var event = list[i]
    if (event.allDay || event.startMs === null || isDeclined(event)) continue
    if (isNow(event, nowMs)) return event
    if (event.startMs > nowMs && event.startMs <= horizon) {
      if (!soonest || event.startMs < soonest.startMs) soonest = event
    }
  }
  return soonest
}

// What the bar says about an event, after its title: "in 12m" while it is
// coming, "until 14:30" once it has started, "at 16:30" when it is further
// off, nothing for an all-day event.
// Further off it names the day: "tomorrow 09:00", "wed 09:00", "3 oct".
function barWhen(event, nowMs, hour24) {
  if (!event) return ""
  var todayKey = keyForDate(new Date(nowMs))
  if (event.allDay || event.startMs === null) {
    var first = String(event.startsAt).substr(0, 10)
    if (first <= todayKey) return "aujourd’hui"
    return dayWord(first, todayKey)
  }
  if (isNow(event, nowMs)) return event.endMs !== null ? Fr.t("text.jusqua") + formatTime(new Date(event.endMs), hour24) : Fr.t("text.maintenant_5382d6")
  var minutes = Math.max(0, Math.round((event.startMs - nowMs) / 60000))
  if (minutes === 0) return Fr.t("text.maintenant_5382d6")
  if (minutes < 60) return Fr.t("bar.in_minutes", minutes)
  var startKey = keyForDate(new Date(event.startMs))
  var time = formatTime(new Date(event.startMs), hour24)
  if (startKey === todayKey) return Fr.t("text.a_4c6ead") + time
  var days = daysBetween(todayKey, startKey)
  return days < 7 ? dayWord(startKey, todayKey) + " " + time : dayWord(startKey, todayKey)
}

var SHORT_WEEKDAYS = [Fr.t("text.dim"), Fr.t("text.lun"), Fr.t("text.mar"), Fr.t("text.mer"), Fr.t("text.jeu"), Fr.t("text.ven"), Fr.t("text.sam")]
var SHORT_MONTHS = [Fr.t("text.janv"), Fr.t("text.fevr"), Fr.t("text.mars"), Fr.t("text.avr"), Fr.t("text.mai"), Fr.t("text.juin"), Fr.t("text.juil"), Fr.t("text.aout"), Fr.t("text.sept"), Fr.t("text.oct"), Fr.t("text.nov"), Fr.t("text.dec")]

function dayWord(key, todayKey) {
  var days = daysBetween(todayKey, key)
  if (days === 1) return Fr.t("date.tomorrow_lower")
  var date = dateFromKey(key)
  if (days > 1 && days < 7) return SHORT_WEEKDAYS[date.getDay()]
  return date.getDate() + " " + SHORT_MONTHS[date.getMonth()]
}

var barTitleLimit = 28

function barEventLabel(event, nowMs, hour24, titleOnly) {
  if (!event) return ""
  var title = String(event.title || "")
  if (title.length > barTitleLimit) title = title.substr(0, barTitleLimit - 1).replace(/\s+$/, "") + "…"
  if (titleOnly) return title
  var when = barWhen(event, nowMs, hour24)
  return when === "" ? title : title + " · " + when
}

// When the bar starts naming an event: at its earliest HEY reminder, so an
// event you asked to hear about a day ahead is in the bar a day ahead. One
// without reminders uses the lead time; an all-day one without reminders
// is never named, the way a birthday nobody set an alert for stays quiet.
function barWindowStart(event, leadMinutes) {
  var start = event.allDay ? dateFromKey(String(event.startsAt).substr(0, 10)).getTime() : event.startMs
  if (start === null) return null
  var earliest = null
  var reminders = event.reminders || []
  for (var i = 0; i < reminders.length; i++)
    if (reminders[i] <= start && (earliest === null || reminders[i] < earliest)) earliest = reminders[i]
  if (earliest !== null) return earliest
  if (event.allDay) return null
  var lead = normalizedAlertLead(leadMinutes)
  return lead > 0 ? start - lead * 60000 : null
}

// Where an event stops being named: its end, or the end of an all-day
// event's last day.
function barWindowEnd(event) {
  if (!event.allDay) return event.endMs === null ? event.startMs : event.endMs
  var days = eventDayKeys(event)
  return days.length === 0 ? null : dateFromKey(addDays(days[days.length - 1], 1)).getTime()
}

// Every event whose bar window is open now, most deserving first:
//   1. about to start (within the lead time), soonest first: you need to
//      move, whatever else is going on;
//   2. under way, the one ending soonest first;
//   3. coming, inside its reminder window, soonest first;
//   4. all-day ones.
function barEvents(events, nowMs, leadMinutes) {
  var lead = normalizedAlertLead(leadMinutes) * 60000
  var list = Array.isArray(events) ? events : []
  var open = []
  for (var i = 0; i < list.length; i++) {
    var event = list[i]
    if (isDeclined(event)) continue
    var from = barWindowStart(event, leadMinutes)
    var until = barWindowEnd(event)
    if (from === null || until === null || nowMs < from || nowMs >= until) continue
    var rank
    var order
    if (event.allDay) { rank = 4; order = from }
    else if (isNow(event, nowMs)) { rank = 2; order = until }
    else if (event.startMs - nowMs <= lead) { rank = 1; order = event.startMs }
    else { rank = 3; order = event.startMs }
    open.push({ event: event, rank: rank, order: order })
  }
  open.sort(function(a, b) { return a.rank - b.rank || a.order - b.order || compareEvents(a.event, b.event) })
  return open.map(function(o) { return o.event })
}

// Which events the bar names, by the `barEvent` setting: "soon" (the
// default) those inside their alert windows, "name" and "time" the same
// with only their titles or only when, "next" the next one left today all
// day, "off" none.
function barSelection(mode, events, todayEvents, nowMs, leadMinutes) {
  if (mode === "off") return []
  if (mode === "next") {
    var open = barEvents(events, nowMs, leadMinutes)
    if (open.length > 0) return open
    var next = currentOrNextEvent(todayEvents, nowMs)
    return next ? [next] : []
  }
  return barEvents(events, nowMs, leadMinutes)
}

// The first event and how many more: "Podcast · in 12m  +1". The `style`
// is the barEvent mode: "time" says only when ("in 12m  +1"), "name" only
// what ("Podcast  +1"), anything else both.
function barLabel(selection, nowMs, hour24, style) {
  if (!selection || selection.length === 0) return ""
  var label
  if (style === "time") label = barWhen(selection[0], nowMs, hour24) || "aujourd’hui"
  else if (style === "name") label = barEventLabel(selection[0], nowMs, hour24, true)
  else label = barEventLabel(selection[0], nowMs, hour24)
  return selection.length > 1 ? label + "  +" + (selection.length - 1) : label
}

function minutesUntil(event, nowMs) {
  if (!event || event.allDay || event.startMs === null) return 0
  return Math.round((event.startMs - nowMs) / 60000)
}

function normalizedRefreshInterval(value) {
  var seconds = Math.round(Number(value))
  if (!isFinite(seconds) || seconds < 30) return 300
  return Math.min(3600, seconds)
}

// Omarchy's settings UI writes booleans, while omarchy bar set writes text by default.
function settingOn(value, fallback) {
  if (value === true || value === false) return value
  if (typeof value === "string") {
    var text = value.trim().toLowerCase()
    if (text === "true") return true
    if (text === "false") return false
  }
  return fallback
}

if (typeof module !== "undefined") {
  module.exports = {
    isDayKey: isDayKey,
    boundedString: boundedString,
    safeUrl: safeUrl,
    urlHost: urlHost,
    withHost: withHost,
    localPath: localPath,
    parseInstant: parseInstant,
    normalizeEvent: normalizeEvent,
    normalizeEvents: normalizeEvents,
    parseRangeOutput: parseRangeOutput,
    rangeOutputError: rangeOutputError,
    rangeOutputSignIn: rangeOutputSignIn,
    parseCalendars: parseCalendars,
    writableCalendars: writableCalendars,
    mergeCalendars: mergeCalendars,
    calendarKey: calendarKey,
    splitCalendarKey: splitCalendarKey,
    normalizedCalendarKey: normalizedCalendarKey,
    parseCurrentTrack: parseCurrentTrack,
    normalizeTimeTrack: normalizeTimeTrack,
    parseTimeTracks: parseTimeTracks,
    tracksByDay: tracksByDay,
    trackedOnDay: trackedOnDay,
    newestTrackSince: newestTrackSince,
    repeatUntil: repeatUntil,
    repeatTimes: repeatTimes,
    expandRecurring: expandRecurring,
    expandAll: expandAll,
    bucketByWeek: bucketByWeek,
    restoreWeeks: restoreWeeks,
    mergeWeeks: mergeWeeks,
    parseHiddenCalendars: parseHiddenCalendars,
    withoutHidden: withoutHidden,
    isHidden: isHidden,
    toggleHidden: toggleHidden,
    groupedCalendars: groupedCalendars,
    dateKey: dateKey,
    keyForDate: keyForDate,
    dateFromKey: dateFromKey,
    addDays: addDays,
    daysBetween: daysBetween,
    weekStartKey: weekStartKey,
    weekKeysBetween: weekKeysBetween,
    eventDayKeys: eventDayKeys,
    compareEvents: compareEvents,
    indexByDay: indexByDay,
    eventsForDay: eventsForDay,
    spanPosition: spanPosition,
    dayChips: dayChips,
    hasEnded: hasEnded,
    isNow: isNow,
    isDeclined: isDeclined,
    withoutDeclined: withoutDeclined,
    currentOrNextEvent: currentOrNextEvent,
    normalizedAlertLead: normalizedAlertLead,
    imminentEvent: imminentEvent,
    barWhen: barWhen,
    barEventLabel: barEventLabel,
    barWindowStart: barWindowStart,
    barEvents: barEvents,
    barSelection: barSelection,
    barLabel: barLabel,
    minutesUntil: minutesUntil,
    normalizedRefreshInterval: normalizedRefreshInterval,
    settingOn: settingOn,
    reminderKey: reminderKey,
    dueReminders: dueReminders,
    reminderLead: reminderLead,
    notificationBody: notificationBody,
    notifyCommand: notifyCommand,
    notificationIcon: notificationIcon,
    reminderMarker: reminderMarker,
    parseClock: parseClock,
    parseDay: parseDay,
    nudgeClock: nudgeClock,
    shiftClock: shiftClock,
    cycle: cycle,
    suggestedStart: suggestedStart,
    validateEvent: validateEvent,
    eventFormValues: eventFormValues,
    editsOneDay: editsOneDay,
    editRequest: editRequest,
    zonesCommand: zonesCommand,
    isZoneName: isZoneName,
    parseZones: parseZones,
    matchZones: matchZones,
    zoneLabel: zoneLabel,
    zoneCity: zoneCity,
    formatTime: formatTime,
    eventRangeLabel: eventRangeLabel,
    eventTimeOnDay: eventTimeOnDay,
    durationLabel: durationLabel,
    relativeDayLabel: relativeDayLabel,
    calendarLabel: calendarLabel,
    calendarColor: calendarColor,
    calendarPalette: calendarPalette,
    calendarInk: calendarInk,
    todayColor: todayColor,
    reminderChoices: reminderChoices
  }
}
