import "i18n/Fr.js" as Fr
import "i18n/Backend.js" as Backend
import QtQuick
import Quickshell
import qs.Commons as Commons
import qs.Commons
import qs.Ui
import "Model.js" as Model
import "Calendar.js" as Cal
import "CalendarKeys.js" as CalendarKeys

// The clock’s calendar popup opens on the month grid.
//
// BarWidget.qml owns the bar label and hands this panel the button to
// anchor against.
//
// Your calendars (HEY, Google, feeds) are laid over the stock calendar
// rather than beside it. Under each day sits a chip per calendar color,
// carrying how many of that day's events wear it. Clicking a day selects
// it, and the day view under the grid shows what is on it the way HEY draws
// a day, with a button to add an event there. BarWidget.qml owns the
// calendar data, since reminders have to fire with this panel closed.
Panel {
  id: root
  moduleName: "pomartel.omacal"
  ipcTarget: "pomartel.omacal"
  manageIpc: false

  property var anchorItem: null

  // The bar tracks the widget mounted in its slot — BarWidget.qml — not this
  // nested panel. Everything the bar identifies a panel by has to be that
  // widget: the popout coordinator (and with it the open-panel dot under the
  // pill) compares against `slot.activeItem`, and switchPanelFrom looks the
  // slot up the same way.
  // Shared calendar service. barIdentity remains the local widget.
  property var hostWidget: null
  property var barIdentity: root
  property string renameTrackId: ""
  readonly property string localError: hostWidget && hostWidget.writeOwner === root ? hostWidget.writeError : ""

  // ---- Today. SystemClock keeps this honest across midnight so the
  //      highlight rolls over without the panel being reopened.
  property date today: new Date()
  readonly property string todayKey: Model.keyForDate(today)

  // The month on screen. Stepping moves this and nothing else: the grid is
  // a read-out, not a picker, so there is no per-day cursor to keep in sync.
  property int viewYear: today.getFullYear()
  property int viewMonth: today.getMonth()

  readonly property date viewDate: new Date(viewYear, viewMonth, 1)
  readonly property bool viewingCurrentMonth: viewYear === today.getFullYear() && viewMonth === today.getMonth()

  // Memento mori, for anyone who goes looking: double-tapping the month label
  // asks for a birth year and a life expectancy, and an optional bar tracks one
  // against the other. A birth year rather than an age, so it keeps counting
  // on its own. Without one the bar stays hidden.
  readonly property int birthYear: Model.parseBirthYear(setting("birthYear", 0), today.getFullYear())
  readonly property int age: Model.ageFromBirthYear(birthYear, today.getFullYear())
  readonly property int lifeExpectancy: Model.parseLifeExpectancy(setting("lifeExpectancy", 0))
  readonly property real lifeDone: Model.lifeProgress(age, lifeExpectancy)
  readonly property int lifeDonePercent: Model.lifeProgressPercent(age, lifeExpectancy)
  property bool editingLife: false

  // Unset falls through to the locale's own first day, so a fresh install
  // starts out matching the rest of the desktop rather than a hardcoded
  // convention. Clicking the grid's "W" heading writes the choice back to
  // shell.json.
  readonly property int weekStart: Model.normalizedWeekStart(setting("weekStartDay", null), Qt.locale().firstDayOfWeek)
  // The interface is French throughout, so day names are not taken from the
  // system locale. Where the week starts still is: that is a regional
  // convention rather than a translation, and it stays overridable above.
  readonly property var labelLocale: Qt.locale("fr_CA")
  readonly property string nextWeekStartLabel: labelLocale.dayName(Model.toggledWeekStart(weekStart), Locale.LongFormat)
  readonly property var weekdays: Model.weekdayOrder(weekStart)
  readonly property var weeks: Model.monthGrid(viewYear, viewMonth, weekStart, todayKey)

  // ---- The calendars. Everything below reads the host's state; nothing
  //      here fetches.
  readonly property var byDay: hostWidget ? hostWidget.byDay : ({})
  readonly property bool hour24: hostWidget ? hostWidget.hour24 === true : true
  // The host's clock ticks every minute, which is what "maintenant" and "past" are
  // measured against. `today` above only moves at midnight.
  readonly property real nowMs: hostWidget ? hostWidget.displayDate.getTime() : today.getTime()

  // The day the day view shows. Clicking a cell moves it; the month on
  // screen does not follow, so the grid never jumps under the pointer.
  property string selectedKey: todayKey
  readonly property var selectedEvents: byDay[selectedKey] || []
  readonly property bool selectedIsToday: selectedKey === todayKey
  property bool composing: false
  property bool showingSettings: false
  property string deletingKey: ""

  function openSettings() {
    root.composing = false
    root.showingSettings = true
    settingsView.focusFirst()
  }

  function closeSettings() {
    root.showingSettings = false
    Qt.callLater(function() { if (keyCatcher) keyCatcher.forceActiveFocus() })
  }
  readonly property var selectedTracks: hostWidget && hostWidget.tracksByDay ? (hostWidget.tracksByDay[selectedKey] || []) : []
  readonly property bool renamingTrack: root.renameTrackId !== ""

  function finishRenaming() {
    root.renameTrackId = ""
    Qt.callLater(function() { if (keyCatcher) keyCatcher.forceActiveFocus() })
  }

  onOpenedChanged: {
    if (root.opened) requestVisibleWeeks()
    else if (root.hostWidget) root.hostWidget.showWeeks([], root)
  }
  Component.onDestruction: if (root.hostWidget && root.opened) root.hostWidget.showWeeks([], root)
  onWeeksChanged: requestVisibleWeeks()
  onHostWidgetChanged: requestVisibleWeeks()

  // Every HEY week the grid touches: six rows, and a seventh when the rows
  // start on Sunday and straddle HEY's Monday weeks.
  function requestVisibleWeeks() {
    if (!root.opened || !root.hostWidget || !root.weeks || root.weeks.length === 0) return
    var first = root.weeks[0].days[0].key
    var last = root.weeks[root.weeks.length - 1].days[6].key
    root.hostWidget.showWeeks(Cal.weekKeysBetween(first, last), root)
  }

  function selectDay(key) {
    if (!Cal.isDayKey(key)) return
    if (root.composing && key !== root.selectedKey) root.composing = false
    root.selectedKey = key
  }

  // Steps the selection by days, and the month along with it once the
  // selection walks off the edge of the one on screen.
  function moveSelection(delta) {
    var next = Cal.addDays(root.selectedKey, delta)
    root.selectDay(next)
    var date = Cal.dateFromKey(next)
    if (date.getFullYear() !== root.viewYear || date.getMonth() !== root.viewMonth) {
      root.viewYear = date.getFullYear()
      root.viewMonth = date.getMonth()
    }
  }

  property bool keyboardHelpVisible: false

  function handleCalendarKey(event) {
    CalendarKeys.handle(root, event)
  }

  function newEvent() {
    if (!root.opened) root.open()
    root.composing = true
    Qt.callLater(function() { dayColumn.editor.reset() })
  }

  // Opens an event in the form, to change it here rather than in its
  // service. One its service will not let Calendar for Omarchy change (a feed, an
  // invitation) opens in the service instead.
  function editEvent(event) {
    if (!root.hostWidget || !event) return
    if (!root.canEdit(event)) {
      root.openEvent(event)
      return
    }
    var values = Cal.eventFormValues(event, dayColumn.editor.localZone)
    if (!values) {
      root.openEvent(event)
      return
    }
    if (!root.opened) root.open()
    root.showingSettings = false
    root.composing = true
    var oneDay = root.hostWidget.editsOneDay(event)
    Qt.callLater(function() { dayColumn.editor.load(event, values, oneDay) })
  }

  function canEdit(event) {
    var host = root.hostWidget
    if (!host || !event) return false
    return typeof host.canEdit === "function" ? host.canEdit(event) : host.capabilities.edit === true
  }

  function canDelete(event) {
    var host = root.hostWidget
    if (!host || !event) return false
    return typeof host.canDelete === "function" ? host.canDelete(event)
      : (!event.recurring && /^\d+$/.test(String(event.seriesId)))
  }

  function openEvent(event) {
    if (!root.hostWidget || !event) return
    root.hostWidget.openUrl(event.url !== "" ? event.url : root.hostWidget.dayUrl(root.selectedKey))
  }

  // The event the keyboard means on the selected day: the one on now, else
  // the next, else the first.
  function focusEvent() {
    var list = root.selectedEvents
    if (list.length === 0) return null
    var pick = Cal.currentOrNextEvent(list, root.nowMs)
    return pick || list[0]
  }

  function joinEvent(event) {
    var target = event || root.focusEvent()
    if (root.hostWidget && target && target.joinUrl !== "") root.hostWidget.openUrl(target.joinUrl)
  }

  function cancelComposing() {
    root.composing = false
    Qt.callLater(function() { if (keyCatcher) keyCatcher.forceActiveFocus() })
  }

  function submitEvent(form) {
    if (!root.hostWidget) return
    if (dayColumn.editor.editing) {
      if (root.hostWidget.editEvent(dayColumn.editor.editing, dayColumn.editor.opened, form, root)) root.selectDayKeepingForm(form.date)
      return
    }
    if (String(form.calendarKey || "") !== "") persistSettings({ lastCalendarId: String(form.calendarKey) })
    if (root.hostWidget.addEvent(form, root)) root.selectDayKeepingForm(form.date)
  }

  // The event may be going on a day other than the selected one ("fri"),
  // and the day view should be showing that day when it lands.
  function selectDayKeepingForm(key) {
    if (!Cal.isDayKey(key) || key === root.selectedKey) return
    root.selectedKey = key
    var date = Cal.dateFromKey(key)
    root.viewYear = date.getFullYear()
    root.viewMonth = date.getMonth()
  }

  function openSelectedDay() {
    if (root.hostWidget) root.hostWidget.openUrl(root.hostWidget.dayUrl(root.selectedKey))
  }

  function refreshCalendar() {
    if (root.hostWidget) root.hostWidget.refreshCalendar(true)
  }

  function activateEvent(event) {
    root.editEvent(event)
  }

  function deleteEvent(event) {
    if (!root.hostWidget || !event) return
    root.deletingKey = event.key
    if (!root.hostWidget.deleteEvent(event, root.selectedKey, root)) root.deletingKey = ""
  }

  // "MON 28": HEY's day heading, in English like the rest of the grid.
  function dayHeading(key) {
    var date = Cal.dateFromKey(key)
    return root.weekdayLabel(date.getDay()) + " " + date.toLocaleDateString(root.labelLocale, "d MMMM").toUpperCase()
  }

  function dayTooltip(dayEvents, key) {
    var lines = []
    for (var i = 0; i < dayEvents.length && i < 8; i++) {
      var event = dayEvents[i]
      var time = event.allDay ? Fr.t("text.toute_la_journee") : Cal.eventTimeOnDay(event, key, root.hour24)
      lines.push(time + " · " + event.title)
    }
    if (dayEvents.length > 8) lines.push(Fr.t("events.more", dayEvents.length - 8))
    return lines.join("\n")
  }

  Connections {
    target: root.hostWidget
    ignoreUnknownSignals: true
    function onTrackStopped(trackId, owner) { if (owner === root) root.renameTrackId = trackId }
    function onWriteFinished(ok, message, owner) {
      if (owner !== root) return
      root.deletingKey = ""
      if (ok && root.composing) root.cancelComposing()
    }
  }


  // Guarded so the widget renders before the bar is injected (the bar-widget
  // contract instantiates it bare).
  readonly property color contentForeground: bar ? bar.foreground : Commons.Color.foreground
  readonly property string contentFontFamily: bar ? bar.fontFamily : Style.font.family

  readonly property int cellWidth: Style.space(52)
  // Taller than stock by the chip row under each number.
  readonly property int cellHeight: Style.space(44)
  readonly property int cellSpacing: Style.space(2)
  readonly property int weekColumnWidth: Style.space(32)
  readonly property int gutterWidth: Style.space(14)

  function open() {
    refresh()
    root.controller.show()
    // Set after showing, not before: showing hands the popout coordinator
    // over, which closes whichever panel was open, and that close clears the
    // shared flag. Deferring means the panel taking over always wins, while
    // a handoff to a panel that does not manage the flag still leaves it
    // cleared rather than stuck on.
    Qt.callLater(function() {
      if (root.opened) setCenterHoverRevealSuppressed(true)
    })
  }

  function close() {
    setCenterHoverRevealSuppressed(false)
    root.composing = false
    root.showingSettings = false
    // Dismissing the panel mid-edit would otherwise leave the inputs up,
    // waiting behind a closed popup for the next time it opens.
    if (root.editingLife) root.cancelEditingLife()
    root.controller.hide()
  }

  function toggle() {
    if (root.opened) root.close()
    else root.open()
  }

  function switchPanel(direction) {
    if (root.bar && typeof root.bar.switchPanelFrom === "function")
      return root.bar.switchPanelFrom(root.barIdentity, direction)
    return false
  }

  // Summoning by hotkey moves no pointer, so a hover the bar was still
  // holding must not keep the center indicators revealed behind the panel.
  function setCenterHoverRevealSuppressed(value) {
    if (root.bar && typeof root.bar.setCenterHoverRevealSuppressed === "function")
      root.bar.setCenterHoverRevealSuppressed(value)
    else if (root.bar && "centerHoverRevealSuppressed" in root.bar)
      root.bar.centerHoverRevealSuppressed = value
  }

  function refresh(force) {
    root.today = new Date()
    root.goToToday()
    if (root.hostWidget) root.hostWidget.refreshCalendar(force === true)
  }

  function goToToday() {
    root.viewYear = today.getFullYear()
    root.viewMonth = today.getMonth()
    root.selectedKey = root.todayKey
  }

  function moveMonth(delta, followSelection) {
    var next = Model.stepMonth(viewYear, viewMonth, delta)
    if (followSelection) {
      var day = Cal.dateFromKey(root.selectedKey).getDate()
      var lastDay = new Date(next.year, next.month + 1, 0).getDate()
      root.selectDay(Cal.keyForDate(new Date(next.year, next.month, Math.min(day, lastDay))))
    }
    root.viewYear = next.year
    root.viewMonth = next.month
  }

  function moveYear(delta) {
    moveMonth(delta * 12)
  }

  // Applied locally first so the panel redraws on the click itself; the
  // shell.json write comes back through the bar as the same value. With no
  // writable entry (the widget is not in the layout) it stays a session-only
  // preference rather than doing nothing. The host widget builds its own
  // entry when the label format is cycled, so it has to be kept in step or
  // it would write this key straight back out from a stale copy.
  function persistSettings(values) {
    var entry = { id: root.moduleName }
    for (var existing in root.settings) if (existing !== "id") entry[existing] = root.settings[existing]
    for (var key in values) entry[key] = values[key]

    root.settings = entry
    if (root.barIdentity !== root) root.barIdentity.settings = entry
    if (root.bar && root.bar.shell && typeof root.bar.shell.updateEntryInline === "function")
      root.bar.shell.updateEntryInline(root.moduleName, entry)
  }

  function setWeekStart(day) {
    var next = Model.normalizedWeekStart(day, root.weekStart)
    if (next === root.weekStart) return
    persistSettings({ weekStartDay: Model.weekStartSettingName(next) })
  }

  function startEditingLife() {
    root.editingLife = true
    Qt.callLater(function() {
      bornField.text = root.birthYear > 0 ? String(root.birthYear) : ""
      expectancyField.text = String(root.lifeExpectancy)
      bornField.selectAll()
      bornField.forceActiveFocus()
    })
  }

  function cancelEditingLife() {
    root.editingLife = false
    Qt.callLater(function() { if (keyCatcher) keyCatcher.forceActiveFocus() })
  }

  // Shared by both fields: Tab hops to the other one, Enter commits the pair,
  // Escape drops the lot.
  function handleLifeKey(event, other) {
    if (event.key === Qt.Key_Escape) {
      root.cancelEditingLife()
      event.accepted = true
    } else if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
      root.commitLife()
      event.accepted = true
    } else if (event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
      other.selectAll()
      other.forceActiveFocus()
      event.accepted = true
    }
  }

  // Double-tapping the life bar puts it away again. The expectancy stays in
  // the config so setting a birth year again brings your own number back
  // rather than the default.
  function clearLife() {
    if (root.birthYear <= 0) return
    persistSettings({ birthYear: 0 })
  }

  function commitLife() {
    var born = Model.parseBirthYear(bornField.text, today.getFullYear())
    var span = Model.parseLifeExpectancy(expectancyField.text)
    if (born !== root.birthYear || span !== root.lifeExpectancy)
      persistSettings({ birthYear: born, lifeExpectancy: span })
    cancelEditingLife()
  }

  function toggleWeekStart() {
    setWeekStart(Model.toggledWeekStart(root.weekStart))
  }

  // English short day names, matching the rest of the interface.
  function weekdayLabel(weekday) {
    return String(labelLocale.dayName(weekday, Locale.ShortFormat)).toUpperCase()
  }

  SystemClock {
    id: clock
    precision: SystemClock.Minutes
    onDateChanged: {
      if (Model.keyForDate(clock.date) === String(root.todayKey)) return
      var followToday = root.viewingCurrentMonth
      var followSelection = root.selectedIsToday
      root.today = clock.date
      if (followToday) root.goToToday()
      else if (followSelection) root.selectedKey = root.todayKey
    }
  }

  KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: true
    focusTarget: keyCatcher
    contentWidth: panel.fittedContentWidth(monthView.gridWidth + panel.padding * 2
      + Border.left(panel.borderSpec) + Border.right(panel.borderSpec))
    contentHeight: panel.fittedContentHeight(calendarColumn.implicitHeight)

    Item {
      id: keyCatcher
      anchors.fill: parent
      focus: true
      Keys.priority: Keys.BeforeItem
      Keys.onPressed: function(event) { root.handleCalendarKey(event) }

      Flickable {
        id: calendarScroll
        anchors.fill: parent
        contentWidth: calendarColumn.width
        contentHeight: calendarColumn.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        interactive: contentHeight > height || contentWidth > width

        Column {
          id: calendarColumn
          objectName: "calendarColumn"
          topPadding: Style.space(6)
          bottomPadding: topPadding
          // Never narrower than the grid. The popup width is capped to what
          // the screen allows, and a fixed seven-column grid would otherwise
          // lose its last days off the edge instead of scrolling.
          width: Math.max(calendarScroll.width, monthView.gridWidth)
          spacing: Style.space(8)

          Text {
            visible: root.keyboardHelpVisible
            width: parent.width
            textFormat: Text.PlainText
            wrapMode: Text.WordWrap
            color: root.contentForeground
            font.family: root.contentFontFamily
            font.pixelSize: Style.font.body
            text: Fr.t("help.keyboard")
          }

          Row {
            visible: root.editingLife
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: Style.space(10)

            Text {
              anchors.verticalCenter: parent.verticalCenter
              text: Fr.t("text.naissance")
              color: Qt.darker(root.contentForeground, 1.5)
              font.family: root.contentFontFamily
              font.pixelSize: Style.font.bodySmall
              font.letterSpacing: 1
            }

            KeyField {
              id: bornField
              width: Style.space(70)
              anchors.verticalCenter: parent.verticalCenter
              placeholderText: Fr.t("text.annee")
              foreground: root.contentForeground
              font.family: root.contentFontFamily
              allowed: /[0-9]/
              maximumLength: 4

              keyHandler: function(event) { root.handleLifeKey(event, expectancyField) }
            }

            Text {
              anchors.verticalCenter: parent.verticalCenter
              anchors.verticalCenterOffset: 0
              leftPadding: Style.space(6)
              text: Fr.t("text.age_prevu")
              color: Qt.darker(root.contentForeground, 1.5)
              font.family: root.contentFontFamily
              font.pixelSize: Style.font.bodySmall
              font.letterSpacing: 1
            }

            KeyField {
              id: expectancyField
              width: Style.space(60)
              anchors.verticalCenter: parent.verticalCenter
              placeholderText: "90"
              foreground: root.contentForeground
              font.family: root.contentFontFamily
              allowed: /[0-9]/
              maximumLength: 4

              keyHandler: function(event) { root.handleLifeKey(event, bornField) }
            }
          }

          // ---- Optional lifetime progress.
          Item {
            visible: root.birthYear > 0
            width: parent.width
            height: visible ? lifeBlock.height : 0

            Item {
              id: lifeBlock
              anchors.horizontalCenter: parent.horizontalCenter
              width: monthView.gridWidth
              height: Math.max(lifeLabel.implicitHeight, Style.space(10))

              Text {
                id: lifeLabel
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                text: Fr.t("text.vie")
                color: Qt.darker(root.contentForeground, 1.5)
                font.family: root.contentFontFamily
                font.pixelSize: Style.font.bodySmall
                font.letterSpacing: 1
              }

              Text {
                id: lifePercent
                textFormat: Text.PlainText
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                text: root.lifeDonePercent + "%"
                color: root.contentForeground
                font.family: root.contentFontFamily
                font.pixelSize: Style.font.bodySmall
              }

              Rectangle {
                anchors.left: lifeLabel.right
                anchors.right: lifePercent.left
                anchors.leftMargin: Style.space(12)
                anchors.rightMargin: Style.space(12)
                anchors.verticalCenter: parent.verticalCenter
                height: Style.space(6)
                radius: Style.cornerRadius > 0 ? height / 2 : 0
                color: Qt.rgba(root.contentForeground.r, root.contentForeground.g, root.contentForeground.b, 0.12)

                Rectangle {
                  width: Math.round(parent.width * root.lifeDone)
                  height: parent.height
                  radius: parent.radius
                  color: Style.selectedStateColor(root.contentForeground, Commons.Color.accent)

                  Behavior on width { NumberAnimation { duration: 160; easing.type: Easing.OutCubic } }
                }
              }

              TapHandler {
                onDoubleTapped: root.clearLife()
              }

              MouseArea {
                id: lifeMouse
                anchors.fill: parent
                hoverEnabled: true
                acceptedButtons: Qt.NoButton

                PanelToolTip {
                  visible: lifeMouse.containsMouse
                  text: "Memento Mori"
                  fontFamily: root.contentFontFamily
                }
              }
            }
          }

          MonthView {
            id: monthView
            width: parent.width
            calendar: root
          }

          // ---- The selected day, as HEY draws one: its heading (today in
          //      HEY's orange), the all-day pills, then a block per event.
          //      The new-event form takes this place while it is open.
          Item {
            width: parent.width
            height: root.showingSettings
              ? settingsView.y + settingsView.implicitHeight
              : dayColumn.y + dayColumn.implicitHeight

            SettingsView {
              id: settingsView
              visible: root.showingSettings
              y: Style.space(12)
              anchors.horizontalCenter: parent.horizontalCenter
              width: monthView.gridWidth
              panel: root
              host: root.hostWidget
              foreground: root.contentForeground
              fontFamily: root.contentFontFamily
              onClosed: root.closeSettings()
            }

            DayView {
              id: dayColumn
              calendar: root
              visible: !root.showingSettings
              y: Style.space(4)
              anchors.horizontalCenter: parent.horizontalCenter
              width: monthView.gridWidth
            }
          }
        }
      }
    }
  }
}
