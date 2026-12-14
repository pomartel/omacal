.pragma library
.import "i18n/Fr.js" as Fr
.import "Dates.js" as Dates
.import "Events.js" as Events

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

// A reminder older than this when first seen is history, not news: the shell
// was off, or asleep, when it came due.
var reminderGraceMs = 10 * 60000

function reminderKey(event, remindMs) {
  return event.key + "#" + remindMs
}

// The reminders that have come due since the last look and not been shown.
// `sinceMs` is the floor: nothing that came due before the plugin started
// is replayed, so restarting the shell does not re-announce the afternoon.
function dueReminders(events, nowMs, sinceMs, shown) {
  return plan(events, nowMs, sinceMs, shown).due
}

// Find due reminders and the next wake-up in a single pass.
function plan(events, nowMs, sinceMs, shown) {
  var next = 0
  var out = []
  var seen = shown || {}
  var floor = Math.max(Number(sinceMs) || 0, nowMs - reminderGraceMs)
  var list = Array.isArray(events) ? events : []
  for (var i = 0; i < list.length; i++) {
    var event = list[i]
    if (Events.isDeclined(event)) continue
    var reminders = event.reminders || []
    for (var r = 0; r < reminders.length; r++) {
      var at = reminders[r]
      if (at < floor) continue
      if (seen[reminderKey(event, at)]) continue
      if (at > nowMs) {
        if (!next || at < next) next = at
        continue
      }
      out.push({ event: event, remindMs: at, key: reminderKey(event, at) })
    }
  }
  out.sort(function(a, b) { return a.remindMs - b.remindMs })
  return {due: out, next: next}
}

// "In 30 minutes", "Maintenant", "Demain": what a notification leads with.
function reminderLead(event, nowMs) {
  if (!event) return ""
  if (event.allDay) {
    var days = Dates.daysBetween(Dates.keyForDate(new Date(nowMs)), String(event.startsAt).substr(0, 10))
    if (days <= 0) return Fr.t("text.aujourdhui")
    if (days === 1) return Fr.t("text.demain")
    return Fr.t("time.in_days", days)
  }
  var minutes = Math.round((event.startMs - nowMs) / 60000)
  if (minutes <= 0) return Fr.t("text.maintenant")
  if (minutes < 60) return Fr.t("time.in_minutes", minutes)
  var hours = Math.floor(minutes / 60)
  var rest = minutes % 60
  if (hours < 24) return Fr.t("text.dans") + hours + " h" + (rest > 0 ? " " + rest + " min" : "")
  var d = Math.round(hours / 24)
  return d === 1 ? Fr.t("text.demain") : Fr.t("time.in_days", d)
}

function notificationBody(event, nowMs, hour24) {
  var lines = [reminderLead(event, nowMs) + " · " + Events.eventRangeLabel(event, hour24)]
  // A meeting link is whoever sent the invitation's. It goes second because
  // a collapsed toast shows two lines.
  var host = Events.urlHost(event.joinUrl)
  if (host !== "") lines.push(host)
  if (event.calendar !== "") lines.push(event.calendar)
  if (event.location !== "") lines.push(event.location)
  return lines.join("\n")
}

// The notification, and what to open if it is clicked. It waits for the
// answer, which is why this runs detached.
//
// Event titles, calendars, places and links are private, and a process's
// arguments are readable by every user on the machine (/proc/<pid>/cmdline),
// so none of it goes on a command line: it travels in the environment, which
// only this user can read, and the notification is sent over D-Bus from
// Python instead of through notify-send, which only takes it as arguments.
// The system Python, because it has PyGObject on Omarchy and a mise or
// virtualenv one first on PATH may not.
//
// The body is markup to a notification daemon, so it is escaped, or a place
// like "AT&T <HQ>" reads as tags. The summary is plain text and is not.
//
// Every monitor's bar runs its own widget, and each would send the same
// reminder. The first to create the reminder's marker directory claims it
// (mkdir either creates or fails, atomically); the rest stay quiet. Markers
// live in the runtime directory, private to this user, and are swept after
// two days. There is no shared fallback like /tmp, where another user could
// claim a reminder first or put a link in place of the icon: without the
// runtime directory the reminder is skipped.
//
// The icon is a small calendar page in the event's calendar colour with its
// day on it, written once per colour and day next to the markers.
var notifyScript = [
  "import os, shutil, sys, time",
  "from gi.repository import Gio, GLib",
  "env = {k: os.environ.pop('OMACAL_' + k, '') for k in ('TITLE', 'BODY', 'LINK', 'MARKER', 'ICON', 'SVG')}",
  "runtime = os.environ.get('XDG_RUNTIME_DIR', '')",
  "if not runtime.startswith('/'):",
  "    sys.exit(0)",
  "os.umask(0o077)",
  "base = os.path.join(runtime, 'omacal')",
  "shown = os.path.join(base, 'shown')",
  "try:",
  "    os.makedirs(shown, exist_ok=True)",
  "    for name in os.listdir(shown):",
  "        path = os.path.join(shown, name)",
  "        if os.path.getmtime(path) < time.time() - 2 * 86400:",
  "            shutil.rmtree(path, ignore_errors=True)",
  "    os.mkdir(os.path.join(shown, env['MARKER']))",
  "except OSError:",
  "    sys.exit(0)",
  "icon = os.path.join(base, env['ICON'])",
  "if not os.path.isfile(icon) or os.path.getsize(icon) == 0:",
  "    with open(icon, 'w') as f:",
  "        f.write(env['SVG'])",
  "loop = GLib.MainLoop()",
  "sent = [None]",
  "def answered(bus, sender, path, iface, signal, params, data):",
  "    if params[0] != sent[0]: return",
  "    if signal == 'ActionInvoked' and params[1] == 'default' and env['LINK']:",
  "        Gio.AppInfo.launch_default_for_uri(env['LINK'], None)",
  "    loop.quit()",
  "try:",
  "    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)",
  "    bus.signal_subscribe('org.freedesktop.Notifications', 'org.freedesktop.Notifications', None,",
  "        '/org/freedesktop/Notifications', None, Gio.DBusSignalFlags.NONE, answered, None)",
  "    sent[0] = bus.call_sync('org.freedesktop.Notifications', '/org/freedesktop/Notifications',",
  "        'org.freedesktop.Notifications', 'Notify',",
  "        GLib.Variant('(susssasa{sv}i)', ('Calendar for Omarchy', 0, icon, env['TITLE'], env['BODY'], ['default', 'Open'], {}, -1)),",
  "        GLib.VariantType('(u)'), Gio.DBusCallFlags.NONE, -1, None).unpack()[0]",
  "except GLib.Error:",
  "    sys.exit(0)",
  "GLib.timeout_add_seconds(86400, loop.quit)",
  "loop.run()"
].join("\n")

function escapeMarkup(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

// A calendar page: the calendar's colour, a darker band with two rings,
// and the day of the month in the calendar ink.
function notificationIcon(color, day) {
  var fill = Events.calendarColor(color, Events.todayColor)
  var number = String(Math.max(1, Math.min(31, Math.round(Number(day) || 1))))
  return '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">'
    + '<rect x="10" y="16" width="108" height="104" rx="22" fill="' + fill + '"/>'
    + '<path d="M10 38a22 22 0 0 1 22-22h64a22 22 0 0 1 22 22v8H10z" fill="' + Events.calendarInk + '" fill-opacity="0.22"/>'
    + '<rect x="36" y="6" width="10" height="24" rx="5" fill="' + Events.calendarInk + '"/>'
    + '<rect x="82" y="6" width="10" height="24" rx="5" fill="' + Events.calendarInk + '"/>'
    + '<text x="64" y="102" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700"'
    + ' font-size="52" fill="' + Events.calendarInk + '">' + number + '</text></svg>'
}

// A marker name no event text can escape from: only letters, digits, _ and -.
function reminderMarker(key) {
  return String(key || "").replace(/[^A-Za-z0-9_-]/g, "_").substr(0, 200)
}

// `fallbackLink` is where a click goes when the event has no link of its
// own: the backend's page for its day, if it has one. `remindMs` names the
// reminder, so each of an event's reminders is claimed separately. Returns a
// command with no event text in it, and the environment that carries it.
function notifyCommand(event, nowMs, hour24, fallbackLink, remindMs) {
  var link = event.joinUrl || event.url || Events.safeUrl(fallbackLink)
  var firstDay = Events.eventDayKeys(event)[0] || Dates.keyForDate(new Date(nowMs))
  var day = parseInt(firstDay.substr(8, 2), 10)
  var color = Events.calendarColor(event.color, Events.todayColor).replace("#", "")
  return {
    command: ["/usr/bin/python3", "-c", notifyScript],
    environment: {
      OMACAL_TITLE: String(event.title || ""),
      OMACAL_BODY: escapeMarkup(notificationBody(event, nowMs, hour24)),
      OMACAL_LINK: link || "",
      OMACAL_MARKER: reminderMarker(reminderKey(event, remindMs === undefined ? nowMs : remindMs)),
      OMACAL_ICON: "icon-" + color + "-" + day + ".svg",
      OMACAL_SVG: notificationIcon(event.color, day)
    }
  }
}
