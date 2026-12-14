.pragma library
.import "i18n/Fr.js" as Fr
.import "Dates.js" as Dates
.import "Events.js" as Events

// ---------------------------------------------------------------------------
// Creating events
// ---------------------------------------------------------------------------

// Loose clock input: "9", "930", "9:30", "21.30", "9pm", "9:30 am".
// Returns "HH:MM", or "" when it is not a time.
function parseClock(value) {
  var text = String(value === undefined || value === null ? "" : value)
    .toLowerCase().replace(/\s+/g, "")
  if (text === "") return ""
  var match = /^(\d{1,2})(?:[:.h]?(\d{2}))?(a|am|p|pm)?$/.exec(text)
  if (!match) return ""
  var hours = parseInt(match[1], 10)
  var minutes = match[2] ? parseInt(match[2], 10) : 0
  var suffix = match[3] || ""
  if (minutes > 59) return ""
  if (suffix !== "") {
    if (hours < 1 || hours > 12) return ""
    if (suffix.charAt(0) === "p" && hours !== 12) hours += 12
    if (suffix.charAt(0) === "a" && hours === 12) hours = 0
  }
  if (hours > 23) return ""
  return Dates.pad2(hours) + ":" + Dates.pad2(minutes)
}

var WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]

function matchName(word, names, minimum) {
  if (word.length < minimum) return -1
  for (var i = 0; i < names.length; i++) if (names[i].indexOf(word) === 0) return i
  return -1
}

// Loose day input, relative to today: "aujourd’hui", "tomorrow", "ven." (the next
// Friday, today included), "next fri" (the one after), "in 3 days", "+3",
// "3 oct", "oct 3", "3" (the next 3rd), or "2026-10-03". Returns a day key,
// or "" when it is not a day. Blank means today.
function parseDay(value, todayKey) {
  var text = String(value === undefined || value === null ? "" : value)
    .toLowerCase().replace(/[,.]/g, " ").replace(/\s+/g, " ").replace(/^ | $/g, "")
  // Accept French date input while retaining the original English forms.
  text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "")
  var frenchWords = {
    aujourdhui: "today", demain: "tomorrow", hier: "yesterday",
    dimanche: "sunday", dim: "sunday", lundi: "monday", lun: "monday",
    mardi: "tuesday", mercredi: "wednesday", mer: "wednesday",
    jeudi: "thursday", jeu: "thursday", vendredi: "friday", ven: "friday", samedi: "saturday", sam: "saturday",
    janvier: "january", janv: "january", fevrier: "february", fevr: "february",
    mars: "march", avril: "april", avr: "april", mai: "may", juin: "june",
    juillet: "july", juil: "july", juill: "july", aout: "august", septembre: "september", sept: "september",
    octobre: "october", novembre: "november", decembre: "december", dec: "december",
    dans: "in", jour: "day", jours: "days", j: "d", semaine: "week", semaines: "weeks", sem: "weeks"
  }
  text = text.replace(/[a-z]+/g, function(word) { return frenchWords[word] || word })
  text = text.replace(/^(\w+) prochain$/, "next $1")
  if (!Dates.isDayKey(todayKey)) return ""
  if (text === "" || text === "today" || text === "tod") return todayKey
  if (text === "tomorrow" || text === "tmr" || text === "tom") return Dates.addDays(todayKey, 1)
  if (text === "yesterday") return Dates.addDays(todayKey, -1)
  if (Dates.isDayKey(text)) {
    var exact = Dates.dateFromKey(text)
    return Dates.keyForDate(exact) === text ? text : ""
  }

  var match = /^(?:in )?\+?(\d{1,3}) ?(d|day|days|w|wk|week|weeks)?$/.exec(text)
  if (match && (match[2] || /^(in |\+)/.test(text))) {
    var n = parseInt(match[1], 10)
    return Dates.addDays(todayKey, /^w/.test(match[2] || "") ? n * 7 : n)
  }

  match = /^(next )?([a-z]+)$/.exec(text)
  if (match) {
    var weekday = matchName(match[2], WEEKDAYS, 2)
    if (weekday !== -1) {
      var delta = (weekday - Dates.dateFromKey(todayKey).getDay() + 7) % 7
      return Dates.addDays(todayKey, delta + (match[1] ? 7 : 0))
    }
  }

  var today = Dates.dateFromKey(todayKey)
  var day = -1
  var month = -1
  match = /^(\d{1,2})(?:st|nd|rd|th)?(?: ([a-z]+))?(?: (\d{4}))?$/.exec(text)
  if (match) {
    day = parseInt(match[1], 10)
    month = match[2] ? matchName(match[2], Dates.MONTH_NAMES, 3) : -2
    if (match[2] && month === -1) return ""
  } else {
    match = /^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/.exec(text)
    if (!match) return ""
    month = matchName(match[1], Dates.MONTH_NAMES, 3)
    day = parseInt(match[2], 10)
    if (month === -1) return ""
    match = [match[0], match[2], match[1], match[3]]
  }
  var year = match[3] ? parseInt(match[3], 10) : today.getFullYear()

  // A bare day number is the next one to come: "3" on the 28th is the 3rd
  // of next month. A day and month without a year is the next one too.
  var candidate
  if (month === -2) {
    candidate = new Date(today.getFullYear(), today.getMonth(), day)
    if (candidate.getDate() !== day || Dates.keyForDate(candidate) < todayKey)
      candidate = new Date(today.getFullYear(), today.getMonth() + 1, day)
    if (candidate.getDate() !== day) return ""
    return Dates.keyForDate(candidate)
  }
  candidate = new Date(year, month, day)
  if (candidate.getDate() !== day) return ""
  if (!match[3] && Dates.keyForDate(candidate) < todayKey) candidate = new Date(year + 1, month, day)
  return candidate.getDate() === day ? Dates.keyForDate(candidate) : ""
}

function clockMinutes(hhmm) {
  var parts = String(hhmm).split(":")
  return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10)
}

function clockFromMinutes(total) {
  var wrapped = ((total % 1440) + 1440) % 1440
  return Dates.pad2(Math.floor(wrapped / 60)) + ":" + Dates.pad2(wrapped % 60)
}

// Up and Down in a time field: moves it by `delta` minutes, landing on the
// grid of that step ("9:07" up by 15 is 9:15, not 9:22). A blank or
// unreadable field starts from `fallback`.
function nudgeClock(text, delta, fallback) {
  var current = parseClock(text)
  if (current === "") current = parseClock(fallback)
  if (current === "") return ""
  var minutes = clockMinutes(current)
  var step = Math.abs(delta) || 15
  var snapped = delta > 0 ? Math.floor(minutes / step) * step + step : Math.ceil(minutes / step) * step - step
  return clockFromMinutes(snapped)
}

// "09:30" plus 60 is "10:30", unsnapped. "" when the time is unreadable.
function shiftClock(text, minutes) {
  var current = parseClock(text)
  return current === "" ? "" : clockFromMinutes(clockMinutes(current) + minutes)
}

// Steps through a list, wrapping at both ends. Unknown current values
// start from the first entry.
function cycle(list, current, delta) {
  if (!list || list.length === 0) return current
  var index = list.indexOf(current)
  if (index === -1) return list[0]
  return list[((index + delta) % list.length + list.length) % list.length]
}

// The next half hour from now, which is what a fresh event on today starts at.
// Other days start at nine, the way HEY's own form fills in.
function suggestedStart(dayKey, now) {
  if (dayKey !== Dates.keyForDate(now)) return "09:00"
  var minutes = now.getHours() * 60 + now.getMinutes()
  var next = Math.ceil((minutes + 1) / 30) * 30
  return next >= 1440 ? "23:30" : clockFromMinutes(next)
}

var reminderChoices = ["", "10m", "30m", "1h", "1d"]

// ---------------------------------------------------------------------------
// Time zones
// ---------------------------------------------------------------------------
//
// A timed event is always written with the zone its clock times are in.
// Left to itself, hey-cli up to 1.7 sends no zone on a machine without $TZ
// (Go calls that zone "Local", which names nothing HEY knows), and HEY reads
// a zoneless time as UTC: 18:30 typed in Berlin was stored as 20:30. Later
// hey-cli uses the HEY account's zone, which is not this machine's while
// travelling. So the form names one: this machine's, unless another is
// picked, the way HEY's own event form offers a zone.

// Prints this machine's IANA zone on the first line (empty when it cannot
// tell), then every zone name it knows, one per line.
var zonesCommand = ["sh", "-c",
  "z=''; case \"${TZ#:}\" in */*) z=${TZ#:} ;; esac; " +
  "[ -n \"$z\" ] || z=$(timedatectl show -p Timezone --value 2>/dev/null); " +
  "[ -n \"$z\" ] || z=$(readlink -f /etc/localtime 2>/dev/null | sed -n 's|.*/zoneinfo/||p'); " +
  "printf '%s\\n' \"$z\"; " +
  "timedatectl list-timezones 2>/dev/null || " +
  "(cd /usr/share/zoneinfo 2>/dev/null && find . -type f | sed 's|^\\./||' | sort)"]

// An IANA name as HEY takes it: Area/Location (Europe/Berlin,
// America/Argentina/Buenos_Aires), or UTC.
function isZoneName(name) {
  var text = String(name || "")
  return text === "UTC" || /^[A-Z][A-Za-z]+(\/[A-Za-z0-9_+-]+)+$/.test(text)
}

// zonesCommand's output as { local, zones }: local is "" when the machine
// did not say. The backward-compatible aliases (posix/, right/, Etc/) and
// bare names are left out, as HEY's own picker does.
function parseZones(output) {
  var lines = String(output || "").split("\n")
  var local = String(lines[0] || "").replace(/^\s+|\s+$/g, "")
  var seen = {}
  var zones = []
  for (var i = 1; i < lines.length; i++) {
    var name = lines[i].replace(/^\s+|\s+$/g, "")
    if (!isZoneName(name) || seen[name]) continue
    if (/^(posix|right|Etc|SystemV)\//.test(name)) continue
    seen[name] = true
    zones.push(name)
  }
  if (!seen.UTC) zones.push("UTC")
  if (isZoneName(local) && !seen[local]) zones.push(local)
  zones.sort()
  return { local: isZoneName(local) ? local : "", zones: zones }
}

// The zones a typed filter could mean, best first: the name itself, then a
// city that starts with it ("new y" is America/New_York), then any part
// that does, then any name containing it. Spaces match underscores.
// Among equals the shorter city comes first: "lon" is London, not Longyearbyen.
function matchZones(zones, query, limit) {
  var q = String(query || "").replace(/^\s+|\s+$/g, "").toLowerCase().replace(/\s+/g, "_")
  if (q === "") return []
  var ranked = []
  for (var i = 0; i < (zones || []).length; i++) {
    var name = zones[i]
    var lower = name.toLowerCase()
    var parts = lower.split("/")
    var rank = -1
    if (lower === q) rank = 0
    else if (parts[parts.length - 1].indexOf(q) === 0) rank = 1
    else if (lower.indexOf(q) === 0 || parts.some(function(p) { return p.indexOf(q) === 0 })) rank = 2
    else if (lower.indexOf(q) !== -1) rank = 3
    if (rank !== -1) ranked.push({ name: name, rank: rank, city: parts[parts.length - 1].length })
  }
  ranked.sort(function(a, b) {
    return a.rank - b.rank || a.city - b.city || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  })
  var out = []
  for (var j = 0; j < ranked.length && (limit === undefined || j < limit); j++) out.push(ranked[j].name)
  return out
}

// "America/New_York" reads as "America/New York".
function zoneLabel(name) {
  return String(name || "").replace(/_/g, " ")
}

// The city a zone is named for, as HEY shows it under a time:
// "America/New_York" is "New York", "America/Argentina/Buenos_Aires" is
// "Buenos Aires".
function zoneCity(name) {
  var parts = String(name || "").split("/")
  return parts[parts.length - 1].replace(/_/g, " ")
}

// Checks the new-event form and turns it into the request a backend's
// writer takes: { title, date, allDay, startTime, endTime, endDate,
// timeZone, endTimeZone, source, calendarId, location, remind }, times as
// HH:MM. The form names its calendar by key ("google:work@example.com");
// the request carries the source and that service's own id for it.
// A timed event must name its zone (the form passes this machine's unless
// another is picked). The end is in timeZone too, with its date worked out,
// unless endTimeZone names another: then the end's clock is in that zone,
// and it is the backend's to place it (the end date is the first on which
// it falls after the start, or the until day when the form gives one).
// Returns { error } or { request }.
function validateEvent(form) {
  var f = form || {}
  var title = String(f.title || "").replace(/^\s+|\s+$/g, "")
  if (title === "") return { error: Fr.t("text.donnez_un_titre_a_levenement") }
  if (title.length > 256) return { error: Fr.t("text.le_titre_est_trop_long") }
  if (!Dates.isDayKey(f.date)) return { error: Fr.t("text.choisissez_une_date") }

  var source = ""
  var calendarId = Number(f.calendarId) > 0 ? Math.round(Number(f.calendarId)) : 0
  if (f.calendarKey !== undefined && f.calendarKey !== null && String(f.calendarKey) !== "") {
    var named = Events.splitCalendarKey(f.calendarKey)
    if (named.source === "") return { error: "Pick a calendar." }
    source = named.source
    calendarId = named.id
  }
  var request = { title: title, date: f.date, allDay: f.allDay === true, startTime: "", endTime: "",
    endDate: f.date, timeZone: "", endTimeZone: "", source: source, calendarId: calendarId,
    location: String(f.location || "").replace(/^\s+|\s+$/g, "").substr(0, 256), remind: "" }

  // How many days after the start the end falls: the form's "until" day.
  // A timed event's end time is on that day, so it has to have one.
  var spanDays = Math.max(0, Math.min(366, Math.round(Number(f.spanDays) || 0)))

  if (request.allDay) {
    if (spanDays > 0) request.endDate = Dates.addDays(f.date, spanDays)
    else if (f.endDate && f.endDate !== f.date) {
      if (!Dates.isDayKey(f.endDate) || f.endDate < f.date) return { error: Fr.t("text.la_fin_doit_etre_apres_le_debut") }
      request.endDate = f.endDate
    }
  } else {
    var zone = String(f.timeZone || "")
    if (zone === "") return { error: "Pick a time zone: I could not tell this machine's." }
    if (!isZoneName(zone)) return { error: "“" + zone + "” is not a time zone I know." }
    request.timeZone = zone
    var start = parseClock(f.startTime)
    if (start === "") return { error: Fr.t("text.lheure_de_debut_est_invalide") }
    request.startTime = start
    var endText = String(f.endTime || "").replace(/\s+/g, "")
    if (endText === "" && spanDays > 0) return { error: "Give it an end time on its last day." }
    if (endText !== "") {
      var end = parseClock(endText)
      if (end === "") return { error: Fr.t("text.lheure_de_fin_est_invalide") }
      request.endTime = end
      var endZone = String(f.endTimeZone || "")
      if (endZone !== "" && endZone !== zone) {
        // Clocks in two zones do not compare; the backend works out the day.
        if (!isZoneName(endZone)) return { error: "“" + endZone + "” is not a time zone I know." }
        request.endTimeZone = endZone
        if (spanDays > 0) request.endDate = Dates.addDays(f.date, spanDays)
      } else if (spanDays > 0) {
        request.endDate = Dates.addDays(f.date, spanDays)
      } else {
        if (clockMinutes(end) === clockMinutes(start)) return { error: Fr.t("text.la_fin_doit_etre_apres_le_debut") }
        // An end before the start is read as the next morning, the way you
        // mean "22:00 to 01:00".
        if (clockMinutes(end) < clockMinutes(start)) request.endDate = Dates.addDays(f.date, 1)
      }
    }
  }

  var remind = String(f.remind || "")
  if (remind !== "" && reminderChoices.indexOf(remind) !== -1) request.remind = remind
  return { request: request }
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------

var reminderLeadChoices = { 600: "10m", 1800: "30m", 3600: "1h", 86400: "1d" }

// The new-event form's values for an existing event, to edit it: times on
// this machine's clock (HEY's listings do not say which zone an event was
// written in), the reminder when it is one the form offers ("keep" when it
// is several or another lead), and how many days after the start it ends.
function eventFormValues(event, localZone) {
  if (!event) return null
  var values = { title: event.title, allDay: event.allDay, location: event.location,
    calendarKey: event.calendarKey || "", calendarId: event.calendarId, timeZone: localZone || "", endTimeZone: "",
    startTime: "", endTime: "", date: "", spanDays: 0, remind: "" }
  if (event.allDay) {
    var keys = Events.eventDayKeys(event)
    if (keys.length === 0) return null
    values.date = keys[0]
    values.spanDays = keys.length - 1
  } else {
    if (event.startMs === null) return null
    var start = new Date(event.startMs)
    var end = new Date(event.endMs !== null && event.endMs > event.startMs ? event.endMs : event.startMs + 3600000)
    values.date = Dates.keyForDate(start)
    values.startTime = Events.formatTime(start, true)
    values.endTime = Events.formatTime(end, true)
    values.spanDays = Math.max(0, Dates.daysBetween(values.date, Dates.keyForDate(end)))
    // An end at the start's clock the next day is a full day, not nothing.
    if (values.spanDays === 1 && clockMinutes(values.endTime) < clockMinutes(values.startTime)) values.spanDays = 0
  }
  var leads = event.reminderLeads || []
  if (leads.length === 1 && reminderLeadChoices[leads[0]]) values.remind = reminderLeadChoices[leads[0]]
  else if (leads.length > 0) values.remind = "keep"
  return values
}

// Can one day of this series be edited on its own? A day HEY wrote out has
// its own id; any other day needs the occurrence (and a CLI that takes it).
function editsOneDay(event, occurrencesSupported) {
  if (!event || !event.recurring) return false
  if (event.parentId !== "" && event.parentId !== event.seriesId) return true
  return occurrencesSupported === true && event.occurrenceId !== ""
}

// What an edit changes: the edited form (`after`) against what it opened
// with (`before`, from eventFormValues). Only what changed is sent, since
// the service keeps the rest, the reminders included. `scope` is "one"
// (this day of a series) or "all" (the whole event or series). `options`
// says what the event's service can do: { service: its name, clearsReminders:
// whether an edit can leave it with none }. Returns { error },
// { unchanged: true } or { request: { event, scope, changes } }.
function editRequest(event, before, after, scope, occurrencesSupported, options) {
  var o = options || {}
  var service = o.service || "HEY"
  if (!event || !before) return { error: "That event is gone. Refresh and try again." }
  if (event.editable === false) return { error: service + " does not let you change that event here. Open it in " + service + "." }
  var one = scope === "one" && event.recurring
  if (one && !editsOneDay(event, occurrencesSupported))
    return { error: "This hey-cli can only change the whole series. Update it to change one day." }

  var checked = validateEvent(after)
  if (checked.error) return checked
  var opened = validateEvent(before)
  if (opened.error) return { error: "Calendar for Omarchy could not read that event's times. Edit it in " + service + "." }
  var was = opened.request
  var now = checked.request
  var changes = {}

  if (now.title !== was.title) changes.title = now.title
  if (now.location !== was.location) changes.location = now.location
  if (now.source !== was.source && now.source !== "" && was.source !== "")
    return { error: "Calendar for Omarchy moves an event only between calendars of one service." }
  if (now.calendarId && String(now.calendarId) !== "0" && String(now.calendarId) !== String(was.calendarId))
    changes.calendarId = now.calendarId

  var remind = String(after.remind || "")
  if (remind !== String(before.remind || "") && remind !== "keep") {
    // hey-cli sends back what an edit does not name, and has no way to say
    // "none": an event keeps at least the reminders it has.
    if (remind === "" && !o.clearsReminders) return { error: "Calendar for Omarchy cannot remove reminders yet. Turn them off in HEY." }
    changes.remind = remind
  }

  var moved = now.allDay !== was.allDay || now.date !== was.date || now.endDate !== was.endDate
  var retimed = !now.allDay && (now.startTime !== was.startTime || now.endTime !== was.endTime
    || now.timeZone !== was.timeZone || now.endTimeZone !== was.endTimeZone)
  if (moved || retimed) {
    if (event.recurring && !one && (now.date !== was.date || now.endDate !== was.endDate))
      return { error: "Move one day of a series at a time, or move the whole series in " + service + "." }
    if (event.recurring && !one && now.endTimeZone !== "")
      return { error: "Give the end its own zone on one day at a time." }
    changes.schedule = { allDay: now.allDay, date: now.date, endDate: now.endDate,
      startTime: now.startTime, endTime: now.endTime, timeZone: now.timeZone,
      endTimeZone: now.endTimeZone, dates: !(event.recurring && !one) }
  }

  var any = false
  for (var k in changes) any = true
  if (!any) return { unchanged: true }
  return { request: { event: event, scope: one ? "one" : "all", changes: changes } }
}
