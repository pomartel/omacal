import "i18n/Fr.js" as Fr
import "i18n/Backend.js" as Backend
import QtQuick
import Quickshell
import Quickshell.Io
import "Calendar.js" as Cal
import "Changes.js" as Changes
// The calendar services Calendar for Omarchy reads, each a Source: HEY, Google, and the
// calendar feeds. Time tracking is HEY's own, so it is read from HEY.
import "backends/Hey.js" as Hey
import "backends/Google.js" as Google
import "backends/Feeds.js" as Feeds
import "backends/HeyApi.js" as Api
import "ShortcutModel.js" as ShortcutModel

// One instance per shell owns all network requests, writes, reminders and IPC.
// Panels and the quick-add card keep their own UI state.
Item {
  id: root

  property var shell: null
  property var manifest: null

  readonly property string moduleName: "pomartel.omacal"

  readonly property var widgetEntry: {
    var config = root.shell ? root.shell.barConfig : null
    var layout = config && config.layout ? config.layout : {}
    for (var section in layout) {
      var entries = Array.isArray(layout[section]) ? layout[section] : []
      for (var i = 0; i < entries.length; i++)
        if (entries[i] && entries[i].id === root.moduleName) return entries[i]
    }
    return null
  }

  readonly property string quickAddShortcut: widgetEntry && widgetEntry.quickAddShortcut !== undefined && widgetEntry.quickAddShortcut !== null
    ? String(widgetEntry.quickAddShortcut)
    : ShortcutModel.DEFAULT

  ShortcutManager {
    enabled: root.shell !== null
    value: root.quickAddShortcut
  }

  Component.onCompleted: Changes.publish(root)
  Component.onDestruction: Changes.withdraw(root)

  // The shell injects its configuration after construction. Never start a
  // default-account request while waiting for the configured account.
  property bool quickAddRequested: false
  property var settings: widgetEntry
  readonly property bool readingWeeks: !!settings
  readonly property bool active: readingWeeks || (quickAddRequested && !!shell)

  onReadingWeeksChanged: if (readingWeeks && quickAddRequested) Qt.callLater(root.refreshCalendar, false)

  function prepareQuickAdd() {
    quickAddRequested = true
    for (var source of sources)
      if (source.enabled && !source.ready) source.probe()
  }

  function setting(key, fallback) {
    var value = settings ? settings[key] : undefined
    return value === undefined || value === null ? fallback : value
  }

  property date displayDate: clock.date
  // ---- Calendar settings
  readonly property int alertLeadMinutes: Cal.normalizedAlertLead(setting("alertLeadMinutes", 15))
  readonly property int refreshIntervalSec: Cal.normalizedRefreshInterval(setting("refreshIntervalSec", 300))
  readonly property bool notificationsEnabled: Cal.settingOn(setting("notifications"), true)
  readonly property bool liveSync: Cal.settingOn(setting("liveSync"), true)
  readonly property string timeFormat: String(setting("timeFormat", "auto"))
  readonly property var hiddenCalendars: Cal.parseHiddenCalendars(setting("hiddenCalendars", []))
  onHiddenCalendarsChanged: { indexedCaches = []; Qt.callLater(root.rebuildIndex) }
  // Whether a place writes half past four as 16:30 or 4:30pm is a regional
  // convention, so "auto" reads it off the locale.
  readonly property bool hour24: timeFormat === "24"
    ? true
    : (timeFormat === "12" ? false : String(Qt.locale().timeFormat(Locale.ShortFormat)).indexOf("AP") === -1)

  // ---- The calendar services
  readonly property bool heyEnabled: Cal.settingOn(setting("heyEnabled"), false)
  readonly property bool googleEnabled: Cal.settingOn(setting("googleEnabled"), true)
  readonly property bool feedsEnabled: Cal.settingOn(setting("feedsEnabled"), false)
  // Where the plugin is, for the backends that run a helper next to their
  // file.
  readonly property string googleAccount: String(setting("googleAccount", ""))
  readonly property var sourceContext: ({ dir: Cal.localPath(Qt.resolvedUrl(".")), account: root.googleAccount })

  Source {
    id: heySource
    onReadyChanged: if (ready) root.refreshTimeTrack()
    backend: Hey
    enabled: root.active && root.heyEnabled
    context: root.sourceContext
    refreshIntervalSec: root.refreshIntervalSec
    liveSync: root.liveSync
    readsWeeks: root.readingWeeks
    keepWeeks: root.baseWeeks().concat(root.visibleWeeks)
    onUpdated: root.sourceUpdated()
    onChangedRemotely: changeDebounce.restart()
  }

  Source {
    id: googleSource
    backend: Google
    enabled: root.active && root.googleEnabled
    context: root.sourceContext
    refreshIntervalSec: root.refreshIntervalSec
    liveSync: root.liveSync
    readsWeeks: root.readingWeeks
    keepWeeks: root.baseWeeks().concat(root.visibleWeeks)
    onUpdated: root.sourceUpdated()
  }

  Source {
    id: feedSource
    backend: Feeds
    enabled: root.readingWeeks && root.feedsEnabled
    context: root.sourceContext
    refreshIntervalSec: root.refreshIntervalSec
    liveSync: root.liveSync
    readsWeeks: root.readingWeeks
    keepWeeks: root.baseWeeks().concat(root.visibleWeeks)
    onUpdated: root.sourceUpdated()
  }

  readonly property var sources: [heySource, googleSource, feedSource]
  // Bumped whenever a source changes, so the bindings below that walk the
  // sources are read again.
  property int sourcesRevision: 0
  readonly property var activeSources: {
    root.sourcesRevision
    var out = []
    for (var i = 0; i < root.sources.length; i++) if (root.sources[i].ready) out.push(root.sources[i])
    return out
  }

  // ---- What the panel reads, across every source.
  readonly property bool anySourceReady: activeSources.length > 0
  // Kept for the panel's "is there anything to write to?" checks: "" until
  // some service has answered.
  readonly property string backendMode: anySourceReady ? "ready" : ""
  readonly property string backendName: {
    root.sourcesRevision
    var names = []
    for (var i = 0; i < root.sources.length; i++)
      if (root.sources[i].enabled && !root.sources[i].missing) names.push(root.sources[i].name)
    return names.length > 0 ? names.join(", ") : heySource.name
  }
  readonly property var capabilities: {
    root.sourcesRevision
    var caps = { create: false, edit: false, delete: false, watch: false, timeTracking: heySource.ready, dayLink: daySource !== null }
    for (var i = 0; i < root.activeSources.length; i++) {
      var c = root.activeSources[i].capabilities
      if (c.create) caps.create = true
      if (c.edit) caps.edit = true
      if (c.delete) caps.delete = true
      if (c.watch) caps.watch = true
    }
    return caps
  }
  // The service whose web app the "open this day" button goes to: the first
  // with a page per day.
  readonly property var daySource: {
    root.sourcesRevision
    for (var i = 0; i < root.activeSources.length; i++)
      if (root.activeSources[i].capabilities.dayLink) return root.activeSources[i]
    return null
  }
  readonly property string dayLinkName: daySource ? daySource.name : ""

  property var events: []
  property var byDay: ({})
  property var calendars: []
  property var writableCalendars: []
  property var timeTrack: null
  // Finished time tracks by day, and the one waiting to be named: set when
  // a Stop lands, so the panel can ask for a name right away.
  property var timeTracks: []
  property var tracksByDay: ({})
  signal trackStopped(string trackId, var owner)
  property QtObject stopOwner: null
  property real stoppedAt: 0
  readonly property bool loading: {
    root.sourcesRevision
    for (var i = 0; i < root.sources.length; i++) if (root.sources[i].loading) return true
    return false
  }
  // "Nothing on today" and "we have not looked yet" are the same empty list
  // and very different things to put on screen.
  property bool loaded: false
  property string lastError: ""
  // Google's error would go away by signing in again through gws.
  readonly property bool googleNeedsSignIn: googleSource.enabled && googleSource.needsSignIn && googleSource.error !== ""
  readonly property bool signingIn: signInProcess.running
  readonly property string todayKey: Cal.keyForDate(displayDate)
  readonly property var todayEvents: byDay[todayKey] || []
  readonly property string barEventMode: String(setting("barEvent", "soon"))
  readonly property var shownEvents: Cal.barSelection(barEventMode, events, todayEvents, displayDate.getTime(), alertLeadMinutes)
  readonly property var nextEvent: Cal.currentOrNextEvent(todayEvents, displayDate.getTime())
  readonly property var alertEvent: Cal.imminentEvent(todayEvents, displayDate.getTime(), alertLeadMinutes)

  // Reminders that came due before the shell started are not replayed.
  readonly property real startedAt: Date.now()
  property var shownReminders: ({})

  // ---- Fetching

  // This week and next are always kept: they are the reminders that can
  // come due. Whatever the panel is showing rides along.
  function baseWeeks() {
    var monday = Cal.weekStartKey(root.todayKey)
    return [monday, Cal.addDays(monday, 7)]
  }

  function signInToGoogle() {
    if (!signInProcess.running) signInProcess.running = true
  }

  function refreshCalendar(force) {
    var keys = baseWeeks().concat(root.visibleWeeks)
    for (var i = 0; i < root.sources.length; i++) root.sources[i].refresh(keys, force === true)
    refreshTimeTrack()
  }

  function refreshTimeTrack() {
    if (!heySource.ready) return
    if (!timeTrackProcess.running) timeTrackProcess.running = true
    if (!timeTracksProcess.running) timeTracksProcess.running = true
  }

  function applyTimeTracks(text) {
    var parsed = Cal.parseTimeTracks(text)
    if (parsed === null) return
    root.timeTracks = parsed
    root.tracksByDay = Cal.tracksByDay(parsed)
    if (root.stoppedAt > 0) {
      var stopped = Cal.newestTrackSince(parsed, root.stoppedAt - 120000)
      if (stopped) root.trackStopped(stopped.id, root.stopOwner)
      root.stopOwner = null
      root.stoppedAt = 0
    }
  }


  // Each panel owns its selection. Fetch the union, retaining the other
  // panel's weeks when a screen disappears or a popout closes.
  property var panelRanges: []
  readonly property var visibleWeeks: {
    var keys = []
    for (var range of panelRanges)
      for (var key of range.keys)
        if (keys.indexOf(key) < 0) keys.push(key)
    return keys
  }

  function showWeeks(keys, panel) {
    var ranges = panelRanges.filter(function(entry) { return entry.panel !== panel })
    if (keys.length) ranges.push({panel: panel, keys: keys})
    panelRanges = ranges
    if (!keys.length) return
    for (var source of sources)
      if (source.ready) source.requestWeeks(keys, false)
  }

  function cacheNote(dayKey) {
    var entry = googleSource.weekCache[Cal.weekStartKey(dayKey)];
    return entry && entry.cached ? Fr.t("text.donnees_en_cache") + new Date(entry.at).toLocaleString(Qt.locale("fr_CA"), "d MMM HH:mm") : "";
  }
  function sourceUpdated() {
    if (!root.sources || !root.activeSources) return;
    root.sourcesRevision++
    if (!heySource.ready) {
      root.timeTrack = null
      root.timeTracks = []
      root.tracksByDay = ({})
    }
    Qt.callLater(root.rebuildIndex)
  }

  // Calendar labels and status can change without replacing any event data.
  property var indexedCaches: []
  function rebuildIndex() {
    var caches = root.sources.map(function(s) { return s.enabled ? s.weekCache : null })
    var changed = caches.some(function(cache, i) { return cache !== root.indexedCaches[i] })
    var all = []
    var lists = []
    var errors = []
    var anyReady = false
    var allLoaded = true
    for (var i = 0; i < root.sources.length; i++) {
      var source = root.sources[i]
      if (!source.enabled) continue
      if (source.ready) anyReady = true
      if (!source.loaded) allLoaded = false
      if (changed) all = all.concat(source.mergedEvents())
      if (source.ready || (source.sourceId === "google" && source.cacheLoaded))
        lists.push({ name: source.name, calendars: source.calendars })
    }
    // A source with nothing set up (no feeds) has nothing to say, and HEY,
    // on by default, says its CLI is missing only when nothing else answers.
    var speaking = []
    for (var k = 0; k < root.sources.length; k++) {
      var s = root.sources[k]
      if (!s.enabled || s.error === "" || s.quiet || (s.missing && s === heySource && anyReady)) continue
      speaking.push(s)
    }
    for (var e = 0; e < speaking.length; e++)
      errors.push(speaking.length > 1 || root.activeSources.length > 0 ? speaking[e].name + ": " + speaking[e].error : speaking[e].error)
    if (changed) {
      root.indexedCaches = caches
      var pending = {}
      root.events = Cal.withoutDeclined(Cal.withoutHidden(all.filter(function(e) {
        if (!root.deletedEventKeys[e.key]) return true
        pending[e.key] = true
        return false
      }), root.hiddenCalendars))
      root.deletedEventKeys = pending
      root.byDay = Cal.indexByDay(root.events)
    }
    root.calendars = Cal.mergeCalendars(lists)
    // The calendars a new event can go on, labelled as in the full list.
    root.writableCalendars = Cal.writableCalendars(root.calendars.filter(function(c) {
      var from = sourceById(c.source)
      return !!from && from.ready && from.capabilities.create === true
    }))
    root.lastError = errors.join("\n")
    root.loaded = allLoaded || anyReady
    if (changed) checkReminders()
  }

  function sourceById(id) {
    for (var i = 0; i < root.sources.length; i++) if (root.sources[i].sourceId === id) return root.sources[i]
    return null
  }

  function sourceOf(event) {
    return event ? sourceById(event.source) : null
  }

  // Forgets the cached copy of the weeks a change touched, and re-reads them.
  function refreshDays(sourceId, days) {
    var source = sourceById(sourceId)
    if (!source || !source.enabled || !source.readsWeeks) return
    var keys = days.filter(Cal.isDayKey).map(function(day) { return Cal.weekStartKey(day) })
    source.invalidate(keys.concat(root.visibleWeeks))
  }

  // Probes a service again: after its setup changed (a feed added, a
  // sign-in), so it is read without restarting the shell.
  function reloadSource(id) {
    var source = sourceById(id)
    if (!source || !source.enabled) return
    source.checked = false
    source.mode = ""
    source.weekCache = ({})
    source.calendars = []
    source.probe()
  }

  // ---- Reminders

  function checkReminders() {
    if (!root.readingWeeks || !root.notificationsEnabled || !root.loaded) return
    var now = Date.now()
    var due = Cal.dueReminders(root.events, now, root.startedAt - 60000, root.shownReminders)
    if (due.length === 0) return
    var shown = {}
    for (var key in root.shownReminders) shown[key] = root.shownReminders[key]
    for (var i = 0; i < due.length; i++) {
      shown[due[i].key] = now
      var source = sourceOf(due[i].event)
      var reminder = Cal.notifyCommand(due[i].event, now, root.hour24,
        source ? source.dayUrl(Cal.eventDayKeys(due[i].event)[0] || "") : "", due[i].remindMs)
      notifyProcess.command = reminder.command
      notifyProcess.environment = reminder.environment
      notifyProcess.startDetached()
    }
    // Forgets what is long past, so the set does not grow for as long as the
    // shell runs.
    for (var old in shown) if (now - shown[old] > 2 * 86400000) delete shown[old]
    root.shownReminders = shown
  }

  // ---- Writes. Each one goes to the service it belongs to (Writer.qml),
  //      and re-reads what it changed once that service has answered.

  property string writeError: ""
  property bool writing: false
  property string writingDayKey: ""
  property var writingSource: null
  property QtObject writeOwner: null
  signal writeFinished(bool ok, string message, var owner)

  // Only the initiating form receives errors and dismisses on success.
  function claimWrite(owner) {
    if (root.writing || writer.running) return false
    root.writeOwner = owner || null
    root.writeError = ""
    return true
  }

  property string previousDay: ""
  function beginWrite(dayKey, source, send, fromDay) {
    root.writing = true
    root.previousDay = fromDay || ""
    root.writingDayKey = dayKey || ""
    root.writingSource = source || null
    if (!send()) {
      root.writing = false
      return false
    }
    return true
  }

  function refuseWrite(message) {
    root.writeError = message
    root.writeFinished(false, message, root.writeOwner)
    return false
  }

  function finishWrite(ok, message) {
    if (ok && root.deletingEventKey) {
      var deleted = Object.assign({}, root.deletedEventKeys);
      deleted[root.deletingEventKey] = true;
      root.deletedEventKeys = deleted;
      root.events = root.events.filter(function(e) { return !deleted[e.key]; });
      root.byDay = Cal.indexByDay(root.events)
    }
    root.deletingEventKey = "";
    root.writing = false
    root.writeError = ok ? "" : message
    if (!ok) root.stoppedAt = 0
    if (ok && root.writingDayKey !== "")
      root.refreshDays(root.writingSource.sourceId, [root.writingDayKey, root.previousDay])
    refreshTimeTrack()
    root.writeFinished(ok, message, root.writeOwner)
  }

  function addEvent(form, owner) {
    if (!claimWrite(owner)) return false
    var checked = Cal.validateEvent(form)
    if (checked.error) return refuseWrite(checked.error)
    var source = sourceById(checked.request.source)
    if (!source || !source.ready || !source.capabilities.create)
      return refuseWrite("Pick a calendar to put the event on.")
    if (source === heySource)
      return beginWrite(form.date, source, function() { return writer.heyCreate(checked.request) })
    var write = source.backend.writeCommand("create", checked.request, root.sourceContext)
    return beginWrite(form.date, source, function() { return writer.run(source.backend, write.command, write.input) })
  }

  function canEdit(event) {
    var source = sourceOf(event)
    return !!source && source.ready && source.capabilities.edit === true && event.editable !== false
  }

  property string deletingEventKey: ""
  property var deletedEventKeys: ({})
  function canDelete(event) {
    if (root.writing || (event && root.deletedEventKeys[event.key])) return false;
    var source = sourceOf(event)
    if (!source || !source.ready || !source.capabilities.delete || !event || event.recurring || event.editable === false) return false
    return source.backend.canDelete(event)
  }

  // One day of a series can be edited alone: HEY's API and Google's take
  // occurrences.
  function editsOneDay(event) {
    return Cal.editsOneDay(event, true)
  }

  // The service an event belongs to, by name, for the form's "Open in".
  function serviceName(event) {
    var source = sourceOf(event)
    return source ? source.name : root.backendName
  }

  // The calendars an event can be moved to: its own service's.
  function calendarsFor(event) {
    if (!event) return root.writableCalendars
    return root.writableCalendars.filter(function(c) { return c.source === event.source })
  }

  // `before` is what the form opened with (Cal.eventFormValues), `form`
  // what it holds now; only the difference is sent.
  function editEvent(event, before, form, owner) {
    if (!claimWrite(owner)) return false
    var source = sourceOf(event)
    if (!source || !source.ready) return refuseWrite("Calendar for Omarchy is not reading that event's calendar right now.")
    var checked = Cal.editRequest(event, before, form, form.scope, true,
      { service: source.name, clearsReminders: source.capabilities.clearsReminders === true })
    if (checked.error) return refuseWrite(checked.error)
    if (checked.unchanged) {
      root.writeError = ""
      root.writeFinished(true, "", root.writeOwner)
      return true
    }
    // The day it was on and the day it moves to both need reading again.
    var from = Cal.eventDayKeys(event)
    if (source === heySource) {
      if (Api.editTarget(checked.request) === null)
        return refuseWrite("Calendar for Omarchy cannot name that event to " + source.name + ". Edit it there.")
      return beginWrite(form.date, source, function() { return writer.heyEdit(checked.request) }, from[0])
    }
    var write = source.backend.writeCommand("edit", checked.request, root.sourceContext)
    return beginWrite(form.date, source, function() { return writer.run(source.backend, write.command, write.input) }, from[0])
  }

  function deleteEvent(event, dayKey, owner) {
    if (!canDelete(event) || !claimWrite(owner)) return false
    var source = sourceOf(event)
    var write = source.backend.writeCommand("delete", { event: event }, root.sourceContext)
    root.deletingEventKey = event.key;
    var started = beginWrite(dayKey, source, function() { return writer.run(source.backend, write.command, write.input) });
    if (!started) root.deletingEventKey = "";
    return started;
  }

  function startTimeTrack(owner) {
    if (!claimWrite(owner)) return false
    return beginWrite("", heySource, function() { return writer.run(Hey, Hey.trackStartCommand(), "") })
  }

  function stopTimeTrack(owner) {
    if (!claimWrite(owner)) return false
    root.stopOwner = owner || null
    root.stoppedAt = Date.now()
    return beginWrite("", heySource, function() { return writer.run(Hey, Hey.trackStopCommand(), "") })
  }

  function renameTimeTrack(id, name, owner) {
    if (!claimWrite(owner)) return false
    return beginWrite("", heySource, function() { return writer.heyRenameTrack(id, name) })
  }

  function deleteTimeTrack(id, owner) {
    if (!claimWrite(owner)) return false
    return beginWrite("", heySource, function() { return writer.run(Hey, Hey.trackDeleteCommand(id), "") })
  }

  // The page for a day in the service that has one, or "".
  function dayUrl(dayKey) {
    return root.daySource ? root.daySource.dayUrl(dayKey) : ""
  }

  // What each service says about which of its calendars are left out.
  function modeNote() {
    var notes = []
    for (var i = 0; i < root.activeSources.length; i++) {
      var note = Backend.message(root.activeSources[i].modeNote())
      if (note !== "") notes.push(note)
    }
    return notes.join(" ")
  }

  // The settings' view of one service: whether it is on, answering, and as
  // whom, or what is wrong.
  function sourceStatus(id) {
    root.sourcesRevision
    var source = sourceById(id)
    if (!source) return { enabled: false, ready: false, account: "", error: "", name: "" }
    return { enabled: source.enabled, ready: source.ready, account: source.account, error: source.error,
      name: source.name, missing: source.missing, checked: source.checked, calendars: source.calendars.length }
  }

  function openUrl(url) {
    var safe = Cal.safeUrl(url)
    if (safe !== "") Quickshell.execDetached(["xdg-open", safe])
  }

  SystemClock {
    id: clock
    precision: SystemClock.Minutes
    onDateChanged: {
      var wasKey = root.todayKey
      root.displayDate = date
      // Midnight moved the day, and on Mondays the week with it.
      if (Cal.keyForDate(date) !== wasKey) root.refreshCalendar(false)
    }
  }

  Timer {
    interval: root.refreshIntervalSec * 1000
    running: root.readingWeeks
    repeat: true
    onTriggered: root.refreshCalendar(true)
  }

  // Reminders are checked off the cached events, not off the services, so this is
  // cheap enough to run often and lands within seconds of the minute.
  Timer {
    interval: 15000
    running: root.readingWeeks && root.notificationsEnabled
    repeat: true
    triggeredOnStart: true
    onTriggered: root.checkReminders()
  }

  // Asked again once the terminal closes, signed in or not.
  Process {
    id: signInProcess
    running: false
    command: Google.signInCommand
    onExited: root.reloadSource("google")
  }

  // Detached reminders receive event text via the environment.
  Process {
    id: notifyProcess
    running: false
    command: []
  }

  Process {
    id: timeTrackProcess
    running: false
    command: Hey.currentTrackCommand
    stdout: StdioCollector {
      onStreamFinished: {
        var parsed = Cal.parseCurrentTrack(text)
        if (parsed !== undefined) root.timeTrack = parsed
      }
    }
  }

  Process {
    id: timeTracksProcess
    running: false
    command: Hey.tracksCommand
    stdout: StdioCollector {
      onStreamFinished: root.applyTimeTracks(text)
    }
  }

  Writer {
    id: writer
    // Release the process before a completion handler submits another write.
    onFinished: function(ok, message) { Qt.callLater(root.finishWrite, ok, message) }
  }

  // Any change a service streams re-reads what is on screen, debounced so a
  // burst of edits costs one fetch.
  Timer {
    id: changeDebounce
    interval: 1500
    onTriggered: root.refreshCalendar(true)
  }

  // Route commands to the open panel or the focused monitor.
  property var pendingPanelCommands: []

  function invokeFocusedPanel(method) {
    root.pendingPanelCommands = root.pendingPanelCommands.concat([method])
    if (!panelMonitorProcess.running) panelMonitorProcess.running = true
  }

  function routePanelCommand(method, focused) {
    var widgets = Changes.bars()
    var widget = null
    for (var i = 0; i < widgets.length; i++) {
      var candidate = widgets[i]
      if (!candidate || candidate.width <= 0 || candidate.height <= 0) continue
      if (!widget) widget = candidate
      if (candidate.opened) {
        widget = candidate
        break
      }
      if (candidate.panelScreenName === focused) widget = candidate
    }
    if (widget && typeof widget[method] === "function") widget[method]()
  }

  // Read the compositor directly: Quickshell's focusedMonitor can be empty
  // with the installed Hyprland version even when an output is focused.
  Process {
    id: panelMonitorProcess
    command: ["hyprctl", "monitors", "-j"]
    stdout: StdioCollector { id: panelMonitorOutput; waitForEnd: true }
    onExited: function(exitCode) {
      var focused = ""
      try {
        var monitors = JSON.parse(panelMonitorOutput.text)
        for (var i = 0; i < monitors.length; i++) {
          if (monitors[i].focused) { focused = monitors[i].name; break }
        }
      } catch (e) {}
      var commands = root.pendingPanelCommands
      root.pendingPanelCommands = []
      for (var j = 0; j < commands.length; j++) root.routePanelCommand(commands[j], focused)
    }
  }

  IpcHandler {
    target: "pomartel.omacal"

    function refresh(): void { root.invokeFocusedPanel("refresh") }
    function cycleFormat(): void { root.invokeFocusedPanel("cycleFormat") }
    function toggleWeekStart(): void { root.invokeFocusedPanel("toggleWeekStart") }
    function open(): void { root.invokeFocusedPanel("open") }
    function close(): void { root.invokeFocusedPanel("close") }
    function show(): void { root.invokeFocusedPanel("open") }
    function hide(): void { root.invokeFocusedPanel("close") }
    function toggle(): void { root.invokeFocusedPanel("togglePanel") }
    function newEvent(): void { root.invokeFocusedPanel("newEvent") }
    function settings(): void { root.invokeFocusedPanel("openSettings") }
  }
}
