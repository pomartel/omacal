import QtQuick
import Quickshell
import Quickshell.Wayland
import qs.Commons as Commons
import qs.Commons
import "Calendar.js" as Cal
import "Changes.js" as Changes

// Quick Add uses the same sources and write lock as all calendar panels.
Item {
  id: root

  property var shell: null
  property var manifest: null
  property bool opened: false

  readonly property string moduleName: "pomartel.omacal"

  property var calendarService: null
  readonly property var calendars: calendarService ? calendarService.writableCalendars : []
  readonly property bool busy: !!calendarService && calendarService.writing
  readonly property string error: {
    if (!calendarService) return ""
    if (calendarService.writeOwner === root && calendarService.writeError) return calendarService.writeError
    return calendars.length ? "" : calendarService.lastError
  }
  Component.onCompleted: Changes.subscribe(root)
  Component.onDestruction: Changes.unsubscribe(root)

  function open(payload) {
    root.opened = true
    if (calendarService) {
      if (calendarService.writeOwner === root && !busy) calendarService.writeError = ""
      calendarService.prepareQuickAdd()
    }
    Qt.callLater(function() { form.reset() })
  }

  onCalendarServiceChanged: if (opened && calendarService) calendarService.prepareQuickAdd()

  function setting(key, fallback) {
    var entry = widgetEntry()
    return entry && entry[key] !== undefined && entry[key] !== null ? entry[key] : fallback
  }

  function close() {
    root.opened = false
  }

  function dismiss() {
    close()
    if (root.shell) root.shell.hide(root.moduleName)
  }

  function toggle() {
    if (root.opened) dismiss()
    else open("{}")
  }

  function widgetEntry() {
    return calendarService ? calendarService.widgetEntry : null
  }

  function lastCalendarKey() {
    var entry = widgetEntry()
    return entry ? Cal.normalizedCalendarKey(entry.lastCalendarId) : ""
  }

  function rememberCalendar(key) {
    var entry = widgetEntry()
    if (!entry || !root.shell || typeof root.shell.updateEntryInline !== "function") return
    if (String(entry.lastCalendarId) === key) return
    var next = {}
    for (var field in entry) next[field] = entry[field]
    next.lastCalendarId = key
    root.shell.updateEntryInline(root.moduleName, next)
  }

  function submit(formValues) {
    if (!calendarService || busy) return
    if (calendarService.addEvent(formValues, root)) rememberCalendar(formValues.calendarKey)
  }

  Connections {
    target: root.calendarService
    function onWriteFinished(ok, message, owner) {
      if (owner === root && ok) root.dismiss()
    }
  }

  PanelWindow {
    id: window
    visible: root.opened
    anchors { top: true; bottom: true; left: true; right: true }
    exclusionMode: ExclusionMode.Ignore
    color: "transparent"
    WlrLayershell.namespace: "omarchy-omacal-quick-add"
    WlrLayershell.layer: WlrLayer.Overlay
    WlrLayershell.keyboardFocus: root.opened ? WlrKeyboardFocus.Exclusive : WlrKeyboardFocus.None

    // Focus asked for before the compositor has handed the window the
    // keyboard is lost, so the title is focused again once it has.
    onVisibleChanged: if (visible) focusAfterMap.restart()

    Timer {
      id: focusAfterMap
      interval: 80
      onTriggered: form.focusTitle()
    }

    MouseArea {
      anchors.fill: parent
      onClicked: root.dismiss()
    }

    Rectangle {
      id: card
      anchors.centerIn: parent
      width: Math.min(Style.space(480), window.width - Style.space(32))
      height: Math.min(form.implicitHeight + Style.space(36), window.height - Style.space(32))
      color: Commons.Color.popups.background
      border.color: Commons.Color.popups.border
      border.width: 1
      radius: Style.cornerRadius

      // Swallows clicks so the card does not close itself.
      MouseArea { anchors.fill: parent }

      EventForm {
        id: form
        anchors.fill: parent
        anchors.margins: Style.space(18)
        todayKey: Cal.keyForDate(new Date())
        calendars: root.calendars
        defaultCalendarKey: root.lastCalendarKey()
        placeSuggestions: Cal.settingOn(root.setting("placeSuggestions"), false)
        busy: root.busy
        error: root.error
        foreground: Commons.Color.popups.text
        onSubmitted: function(values) { root.submit(values) }
        onCanceled: root.dismiss()
      }
    }
  }
}
