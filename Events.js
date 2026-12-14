.pragma library
.import "i18n/Fr.js" as Fr
.import "Dates.js" as Dates

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

function boundedString(value, limit) {
  var text = String(value === undefined || value === null ? "" : value)
  return text.length > limit ? text.substr(0, limit) : text
}

// What sits between https:// and the path, query or fragment.
function urlAuthority(url) {
  return url.slice("https://".length).split(/[\/?#]/)[0]
}

// Only ever handed to a browser launcher, so anything that is not plainly a
// web URL is dropped rather than passed along. So is a link with a username
// in it (https://meet.google.com@evil.example/): the host is what a person
// can check, and everything before the @ exists to pass for one.
function safeUrl(value) {
  var text = boundedString(value, 2048).replace(/^\s+|\s+$/g, "")
  if (!/^https:\/\/[^\s"'<>\\]+$/.test(text)) return ""
  var authority = urlAuthority(text)
  return authority !== "" && authority.indexOf("@") === -1 ? text : ""
}

// The host a link opens, to show beside it, or "". A long one keeps its end,
// which is the part that says whose it is: elided the usual way,
// meet.google.com.evil.example would read as Google.
var maximumHostLength = 32

function urlHost(value) {
  var url = safeUrl(value)
  if (url === "") return ""
  var host = urlAuthority(url).replace(/:\d+$/, "").toLowerCase()
  return host.length > maximumHostLength ? "…" + host.slice(1 - maximumHostLength) : host
}

// A tooltip's label, followed by the host its link opens.
function withHost(label, url) {
  var host = urlHost(url)
  return host === "" ? label : label + " · " + host
}

// A file:// URL (Qt.resolvedUrl's) as the path it names.
function localPath(url) {
  var text = String(url || "").replace(/^file:\/\//, "")
  try {
    return decodeURIComponent(text)
  } catch (e) {
    return text
  }
}

function parseInstant(value) {
  var ms = Date.parse(String(value || ""))
  return isFinite(ms) ? ms : null
}

// "hey" and "7" are "hey:7": a calendar's name across every source.
function calendarKey(source, id) {
  var name = boundedString(source, 32)
  var raw = boundedString(id, 256)
  return name !== "" && raw !== "" && raw !== "0" ? name + ":" + raw : ""
}

// "hey:7" as { source: "hey", id: "7" }. A bare number is a HEY calendar,
// as Calendar for Omarchy stored the last one used before there was more than HEY.
function splitCalendarKey(key) {
  var text = String(key === undefined || key === null ? "" : key)
  if (/^[1-9]\d*$/.test(text)) return { source: "hey", id: text }
  var colon = text.indexOf(":")
  if (colon <= 0 || colon === text.length - 1) return { source: "", id: "" }
  return { source: text.substr(0, colon), id: text.substr(colon + 1) }
}

function normalizedCalendarKey(value) {
  // This fork stored raw Google IDs before upstream introduced source keys.
  var raw = String(value || "");
  if (raw && raw.indexOf(":") < 0 && !/^\d+$/.test(raw)) return calendarKey("google", raw);
  var parts = splitCalendarKey(value)
  return calendarKey(parts.source, parts.id)
}

function eventKey(source, id, startsAt) {
  return (source ? source + "/" : "") + id + "@" + startsAt
}

// Titles, locations and calendar names are text somebody else wrote, so every
// string that reaches a binding is length-capped here and rendered as
// PlainText there. `source` names the backend the event came from.
function normalizeEvent(raw, source) {
  if (!raw || typeof raw !== "object") return null

  var startsAt = boundedString(raw.starts_at, 64)
  if (startsAt === "") return null

  var allDay = raw.all_day === true
  var reminders = []
  var rawReminders = Array.isArray(raw.reminders) ? raw.reminders : []
  for (var i = 0; i < rawReminders.length && reminders.length < 8; i++) {
    var at = parseInstant(rawReminders[i])
    if (at !== null) reminders.push(at)
  }

  var leads = []
  var rawLeads = Array.isArray(raw.reminder_leads) ? raw.reminder_leads : []
  for (var j = 0; j < rawLeads.length && leads.length < 8; j++) {
    var lead = Number(rawLeads[j])
    if (isFinite(lead) && lead >= 0) leads.push(Math.round(lead))
  }

  var from = boundedString(source, 32)
  var birthday = from === "google" && raw.event_type === "birthday"
  var title = boundedString(raw.title, 256) || "(untitled)"
  if (birthday && title.indexOf("🎁 ") !== 0) title = "🎁 " + title
  var idLimit = from === "google" ? 512 : 160
  var seriesId = boundedString(raw.id, idLimit)
  var occurrenceId = boundedString(raw.occurrence_id, idLimit)
  var calendarId = raw.calendar_id === 0 ? "" : boundedString(raw.calendar_id, 256)
  return {
    // A repeating series shares one id across every day it lands on, so the
    // start is part of the identity: two Mondays of a standup are two rows.
    key: eventKey(from, (from === "google" ? calendarId + "/" : "") + (occurrenceId || seriesId), startsAt),
    source: from,
    seriesId: seriesId,
    occurrenceId: occurrenceId,
    // A day of a series that HEY has written out on its own keeps its own
    // id in `id` and the series' here.
    parentId: boundedString(raw.parent_id, idLimit),
    recurring: raw.recurring === true,
    title: title,
    birthday: birthday,
    allDay: allDay,
    startsAt: startsAt,
    endsAt: boundedString(raw.ends_at, 64) || startsAt,
    location: boundedString(raw.location, 256),
    calendarId: calendarId,
    calendarKey: calendarKey(from, calendarId),
    calendar: boundedString(raw.calendar, 128),
    color: birthday ? "#d81b60" : boundedString(raw.color, 32).toLowerCase(),
    joinUrl: safeUrl(raw.join_url),
    joinTitle: boundedString(raw.join_title, 64),
    url: safeUrl(raw.url),
    status: boundedString(raw.status, 32),
    reminders: reminders,
    // How long before the start each reminder goes off, in seconds.
    reminderLeads: leads,
    repeatKind: boundedString(raw.repeat_kind, 32),
    repeatDescription: boundedString(raw.repeat_description, 256),
    // Whether the service lets you change it: an invitation you are a guest
    // on, or a calendar you can only read, is not.
    editable: raw.editable !== false,
    // Resolved once, here, so nothing downstream has to remember that an
    // all-day event is a floating date rather than an instant.
    startMs: allDay ? null : parseInstant(startsAt),
    endMs: allDay ? null : parseInstant(raw.ends_at || startsAt)
  }
}

// The days an event occupies, in local terms.
//
// A timed event is an instant, so its days are whatever days that span
// covers here: an 8pm UTC start is tomorrow in Tokyo and today in New York,
// and both are right. One that ends exactly at midnight does not spill onto
// the next day, which it only touches.
//
// An all-day event is not an instant at all: HEY stores it as a midnight-UTC
// pair, and reading that as a moment would slide it onto yesterday for
// everyone west of Greenwich. So its dates are read off the text, never
// converted. The end date is the last day, as HEY draws it: a trip from the
// 13th to the 16th covers four days, and a single day repeats its own date.
function eventDayKeys(event) {
  if (!event) return []
  var keys = []
  var cursor
  var endKey

  if (!event.allDay) {
    if (event.startMs === null) return []
    var startKey = Dates.keyForDate(new Date(event.startMs))
    var endMs = event.endMs === null || event.endMs < event.startMs ? event.startMs : event.endMs
    var end = new Date(endMs)
    endKey = Dates.keyForDate(end)
    if (endMs > event.startMs && end.getHours() === 0 && end.getMinutes() === 0 && end.getSeconds() === 0 && end.getMilliseconds() === 0 && endKey > startKey)
      endKey = Dates.addDays(endKey, -1)
    cursor = startKey
    // Bounded so a corrupt or absurd end cannot spin here.
    while (cursor <= endKey && keys.length < 90) {
      keys.push(cursor)
      cursor = Dates.addDays(cursor, 1)
    }
    return keys
  }

  var first = String(event.startsAt).substr(0, 10)
  endKey = String(event.endsAt).substr(0, 10)
  if (!Dates.isDayKey(first)) return []
  if (!Dates.isDayKey(endKey) || endKey <= first) return [first]
  cursor = first
  while (cursor <= endKey && keys.length < 90) {
    keys.push(cursor)
    cursor = Dates.addDays(cursor, 1)
  }
  return keys.length > 0 ? keys : [first]
}

// All-day events first, then by start, then by title, so two events at the
// same minute keep their order between refreshes.
function compareEvents(a, b) {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  if (!a.allDay) {
    var delta = (a.startMs || 0) - (b.startMs || 0)
    if (delta !== 0) return delta
  }
  return a.title < b.title ? -1 : (a.title > b.title ? 1 : 0)
}

// Day key → that day's events, sorted. Built once per refresh so the month
// grid and the day view read the same answer without walking the list again.
function indexByDay(events) {
  var index = {}
  var list = Array.isArray(events) ? events : []
  for (var i = 0; i < list.length; i++) {
    var keys = eventDayKeys(list[i])
    for (var k = 0; k < keys.length; k++) {
      if (!index[keys[k]]) index[keys[k]] = []
      index[keys[k]].push(list[i])
    }
  }
  for (var key in index) index[key].sort(compareEvents)
  return index
}

function eventsForDay(events, dayKey) {
  return indexByDay(events)[String(dayKey || "")] || []
}

// A multi-day event seen from one of its days: does it begin here, carry on
// from yesterday, or run into tomorrow? The day view says so instead of
// pretending a flight that left last night takes off again this morning.
function spanPosition(event, dayKey) {
  var keys = eventDayKeys(event)
  if (keys.length <= 1) return "single"
  if (keys[0] === dayKey) return "first"
  if (keys[keys.length - 1] === dayKey) return "last"
  return "middle"
}

// The grid's per-day chips: one per calendar color, carrying how many of the
// day's events wear it. Grouped by color rather than by calendar, because a
// chip is only ever read as a color, and two blue calendars as two blue
// chips would look like a rendering bug. Ordered by the day's first event in
// each color, so the chips read in the same order as the day itself.
//
// Past `limit` colors, the last chip becomes "+N" for everything left over.
function dayChips(dayEvents, limit) {
  var max = Math.max(1, Number(limit) || 3)
  var groups = []
  var byColor = {}
  var list = Array.isArray(dayEvents) ? dayEvents : []
  for (var i = 0; i < list.length; i++) {
    var color = list[i].color || ""
    if (!(color in byColor)) {
      byColor[color] = groups.length
      groups.push({ color: color, count: 0, calendars: [] })
    }
    var group = groups[byColor[color]]
    group.count++
    if (group.calendars.indexOf(list[i].calendar) === -1) group.calendars.push(list[i].calendar)
  }
  if (groups.length <= max) return groups

  var kept = groups.slice(0, max - 1)
  var rest = 0
  for (var j = max - 1; j < groups.length; j++) rest += groups[j].count
  kept.push({ color: "", count: rest, calendars: [], overflow: true })
  return kept
}

// ---------------------------------------------------------------------------
// Now
// ---------------------------------------------------------------------------

function hasEnded(event, nowMs) {
  if (!event || event.allDay) return false
  var end = event.endMs === null ? event.startMs : event.endMs
  return end !== null && end <= nowMs
}

function isNow(event, nowMs) {
  if (!event || event.allDay || event.startMs === null) return false
  var end = event.endMs === null ? event.startMs : event.endMs
  return event.startMs <= nowMs && nowMs < end
}

function isDeclined(event) {
  return !!event && String(event.status) === "declined"
}

// Hide declined invitations in every view, including cached events.
function withoutDeclined(events) {
  return events.filter(function(event) { return !isDeclined(event) })
}

// The thing you are in, or the thing you are about to be in. An all-day
// event only when nothing timed is left, so a birthday does not sit in the
// tooltip over a standup in ten minutes.
function currentOrNextEvent(events, nowMs) {
  var list = Array.isArray(events) ? events : []
  var upcoming = null
  var allDay = null
  for (var i = 0; i < list.length; i++) {
    var event = list[i]
    if (isDeclined(event)) continue
    if (event.allDay) {
      if (!allDay) allDay = event
      continue
    }
    if (isNow(event, nowMs)) return event
    if (event.startMs !== null && event.startMs > nowMs) {
      if (!upcoming || event.startMs < upcoming.startMs) upcoming = event
    }
  }
  return upcoming || allDay
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

function formatTime(date, hour24) {
  if (!date) return ""
  var hours = date.getHours()
  var minutes = Dates.pad2(date.getMinutes())
  if (hour24) return Dates.pad2(hours) + ":" + minutes
  var suffix = hours < 12 ? "am" : "pm"
  var hour12 = hours % 12
  if (hour12 === 0) hour12 = 12
  return hour12 + ":" + minutes + suffix
}

function eventRangeLabel(event, hour24) {
  if (!event) return ""
  if (event.allDay) return Fr.t("text.toute_la_journee")
  if (event.startMs === null) return ""
  var start = formatTime(new Date(event.startMs), hour24)
  if (event.endMs === null || event.endMs <= event.startMs) return start
  return start + " – " + formatTime(new Date(event.endMs), hour24)
}

// What the day view prints above a title. A multi-day event names the part
// of it this day holds: "from 09:00", "until 10:00", or "toute la journée".
function eventTimeOnDay(event, dayKey, hour24) {
  if (!event) return ""
  if (event.allDay) return ""
  switch (spanPosition(event, dayKey)) {
  case "first": return Fr.t("text.a_partir_de") + formatTime(new Date(event.startMs), hour24)
  case "last": return Fr.t("text.jusqua") + formatTime(new Date(event.endMs), hour24)
  case "middle": return Fr.t("text.toute_la_journee_db9066")
  default: return eventRangeLabel(event, hour24)
  }
}

function durationLabel(ms) {
  var minutes = Math.max(0, Math.floor(Number(ms) / 60000))
  var hours = Math.floor(minutes / 60)
  var rest = minutes % 60
  if (hours === 0) return rest + " min"
  return hours + " h" + (rest > 0 ? " " + Dates.pad2(rest) : "")
}

// "Aujourd’hui", "Demain", "Hier", or how far away it is.
function relativeDayLabel(dayKey, todayKey) {
  var delta = Dates.daysBetween(todayKey, dayKey)
  if (delta === 0) return Fr.t("text.aujourdhui")
  if (delta === 1) return Fr.t("text.demain")
  if (delta === -1) return Fr.t("text.hier")
  if (delta > 1) return Fr.t("time.in_days", delta)
  return Fr.t("time.days_ago", -delta)
}

// External calendars come through as the address they were subscribed from.
// The local part carries the whole distinction between one account and
// another, and fits.
function calendarLabel(name) {
  var text = String(name || "").replace(/^\s+|\s+$/g, "")
  var at = text.indexOf("@")
  if (at > 0 && text.indexOf(" ") === -1) text = text.substr(0, at)
  return text.length > 22 ? text.substr(0, 21) + "…" : text
}

// ---------------------------------------------------------------------------
// Colors, in HEY's palette
// ---------------------------------------------------------------------------

// HEY names its calendar colors rather than giving hex. These are the fills
// HEY's own dark calendar paints (blue, red, gold and teal sampled from it),
// with the rest matched in the same key: light pastels that carry dark text.
var calendarPalette = {
  "black": "#c3cad3",
  "blue": "#6baffc",
  "brown": "#dcc1a0",
  "gold": "#f6da93",
  "green": "#a9e8a0",
  "orange": "#ffc08a",
  "pink": "#ffb0d9",
  "purple": "#cdb6fb",
  "red": "#fe9a99",
  "teal": "#aefbec",
  "yellow": "#fbf09a"
}

// The ink HEY sets on those fills.
var calendarInk = "#1b2632"

// HEY's "aujourd’hui" marker: the warm orange blob behind the day's name.
var todayColor = "#fcb55b"

// Other services give colors as hex, which pass through as they are.
// Anything else falls through to the caller's accent, so a calendar the
// plugin has never heard of is never invisible.
function calendarColor(name, fallback) {
  var key = String(name || "").toLowerCase().replace(/^\s+|\s+$/g, "")
  if (/^#[0-9a-f]{6}$/.test(key)) return key
  return calendarPalette[key] || fallback
}
