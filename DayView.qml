import QtQuick
import qs.Commons as Commons
import qs.Commons
import qs.Ui
import "i18n/Fr.js" as Fr
import "i18n/Backend.js" as Backend
import "Calendar.js" as Cal

Column {
  id: details
  objectName: "dayDetails"
  required property var calendar
  property alias editor: eventForm
  spacing: Style.space(8)

  Rectangle {
    width: parent.width
    height: Style.spacing.hairline
    color: details.calendar.contentForeground
    opacity: 0.1
  }

  Item {
    width: parent.width
    height: Math.max(dayPill.height, dayActions.height)

    Rectangle {
      id: dayPill
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      width: dayPillText.implicitWidth + Style.space(18)
      height: dayPillText.implicitHeight + Style.space(6)
      radius: height / 2
      color: details.calendar.selectedIsToday ? Cal.todayColor : "transparent"

      Text {
        id: dayPillText
        anchors.centerIn: parent
        textFormat: Text.PlainText
        text: details.calendar.dayHeading(details.calendar.selectedKey)
        color: details.calendar.selectedIsToday ? Cal.calendarInk : details.calendar.contentForeground
        font.family: details.calendar.contentFontFamily
        font.pixelSize: Style.font.subtitle
        font.bold: true
        font.letterSpacing: 0.5
      }
    }

    Text {
      anchors.left: dayPill.right
      anchors.leftMargin: Style.space(8)
      anchors.right: dayActions.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: Cal.relativeDayLabel(details.calendar.selectedKey, details.calendar.todayKey)
      elide: Text.ElideRight
      color: Qt.darker(details.calendar.contentForeground, 1.5)
      font.family: details.calendar.contentFontFamily
      font.pixelSize: Style.font.bodySmall
    }

    Row {
      id: dayActions
      anchors.right: parent.right
      anchors.rightMargin: -Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(4)

      // Back to today, once you have wandered off it.
      Button {
        anchors.verticalCenter: parent.verticalCenter
        visible: !details.calendar.selectedIsToday || !details.calendar.viewingCurrentMonth
        text: Fr.t("action.today_short")
        tooltipText: Fr.t("text.revenir_a_aujourdhui_t")
        bordered: true
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        fontSize: Style.font.bodySmall
        verticalPadding: Style.space(3)
        onClicked: details.calendar.goToToday()
      }

      PanelActionButton {
        iconText: "󰐕"
        tooltipText: Fr.t("text.nouvel_evenement_n")
        enabled: !!details.calendar.hostWidget && details.calendar.hostWidget.writableCalendars.length > 0
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        onClicked: details.calendar.newEvent()
      }

      PanelActionButton {
        iconText: "󰏌"
        visible: !!details.calendar.hostWidget && details.calendar.hostWidget.capabilities.dayLink
        tooltipText: Fr.t("text.ouvrir_cette_journee_dans") + (details.calendar.hostWidget ? (details.calendar.hostWidget.dayLinkName || details.calendar.hostWidget.backendName) : "") + " (O)"
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        onClicked: details.calendar.openSelectedDay()
      }

      PanelActionButton {
        iconText: "󰒓"
        tooltipText: Fr.t("text.parametres_s")
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        onClicked: details.calendar.openSettings()
      }

      PanelActionButton {
        iconText: "󰑐"
        tooltipText: details.calendar.hostWidget && details.calendar.hostWidget.loading ? Fr.t("source.loading", details.calendar.hostWidget.backendName) : Fr.t("text.actualiser_r")
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        opacity: details.calendar.hostWidget && details.calendar.hostWidget.loading ? 0.45 : 1
        onClicked: details.calendar.refreshCalendar()
      }
    }
  }

  EventForm {
    id: eventForm
    visible: details.calendar.composing
    width: parent.width
    dayKey: details.calendar.selectedKey
    todayKey: details.calendar.todayKey
    calendars: !details.calendar.hostWidget ? []
      : (typeof details.calendar.hostWidget.calendarsFor === "function" ? details.calendar.hostWidget.calendarsFor(eventForm.editing) : details.calendar.hostWidget.writableCalendars)
    defaultCalendarKey: Cal.normalizedCalendarKey(details.calendar.setting("lastCalendarId", ""))
    busy: !!details.calendar.hostWidget && details.calendar.hostWidget.writing
    error: details.calendar.hostWidget ? details.calendar.localError : ""
    foreground: details.calendar.contentForeground
    fontFamily: details.calendar.contentFontFamily
    serviceName: !details.calendar.hostWidget ? "HEY"
      : (eventForm.editing && typeof details.calendar.hostWidget.serviceName === "function" ? details.calendar.hostWidget.serviceName(eventForm.editing) : details.calendar.hostWidget.backendName)
    placeSuggestions: Cal.settingOn(details.calendar.setting("placeSuggestions"), false)
    onSubmitted: function(form) { details.calendar.submitEvent(form) }
    onCanceled: details.calendar.cancelComposing()
    onOpenRequested: function(url) { if (details.calendar.hostWidget) details.calendar.hostWidget.openUrl(url) }
  }

  Column {
    visible: !details.calendar.composing
    width: parent.width
    spacing: Style.space(4)

    Repeater {
      model: details.calendar.selectedEvents

      EventCard {
        required property var modelData
        width: parent.width
        event: modelData
        dayKey: details.calendar.selectedKey
        hour24: details.calendar.hour24
        nowMs: details.calendar.nowMs
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        busy: details.calendar.deletingKey === modelData.key
        deletable: details.calendar.canDelete(modelData)
        onActivated: details.calendar.activateEvent(modelData)
        onJoinRequested: details.calendar.joinEvent(modelData)
        onDeleteRequested: details.calendar.deleteEvent(modelData)
      }
    }

    // What an empty day means depends on whether the services
    // answered.
    Text {
      visible: details.calendar.selectedEvents.length === 0 || (details.calendar.hostWidget && details.calendar.hostWidget.lastError !== "")
      width: parent.width
      topPadding: Style.space(4)
      bottomPadding: Style.space(4)
      textFormat: Text.PlainText
      wrapMode: Text.Wrap
      text: {
        var host = details.calendar.hostWidget
        if (!host) return ""
        if (host.lastError !== "") return host.lastError
        if (!host.loaded) return Fr.t("source.loading", host.backendName)
        if (host.anySourceReady === false) return Fr.t("calendar.none")
        return details.calendar.selectedIsToday ? Fr.t("text.aucun_evenement_aujourdhui") : Fr.t("text.aucun_evenement_ce_jour_la")
      }
      color: details.calendar.hostWidget && details.calendar.hostWidget.lastError !== ""
        ? Commons.Color.urgent
        : Qt.darker(details.calendar.contentForeground, 1.6)
      font.family: details.calendar.contentFontFamily
      font.pixelSize: Style.font.bodySmall
    }

    Button {
      visible: !!details.calendar.hostWidget && details.calendar.hostWidget.googleNeedsSignIn === true
      text: Fr.t("action.sign_in_google")
      bordered: true
      enabled: !details.calendar.hostWidget || !details.calendar.hostWidget.signingIn
      foreground: details.calendar.contentForeground
      fontFamily: details.calendar.contentFontFamily
      fontSize: Style.font.bodySmall
      verticalPadding: Style.space(3)
      onClicked: details.calendar.hostWidget.signInToGoogle()
    }

    Text {
      visible: details.calendar.hostWidget && details.calendar.localError !== "" && !details.calendar.composing
      width: parent.width
      textFormat: Text.PlainText
      wrapMode: Text.Wrap
      text: details.calendar.hostWidget ? Backend.message(details.calendar.localError) : ""
      color: Commons.Color.urgent
      font.family: details.calendar.contentFontFamily
      font.pixelSize: Style.font.bodySmall
    }
  }

  // ---- Time tracked on the day. A track just stopped comes up
  //      with its name field open.
  Column {
    visible: !details.calendar.composing && details.calendar.selectedTracks.length > 0
    width: parent.width
    spacing: Style.space(4)

    Text {
      textFormat: Text.PlainText
      topPadding: Style.space(4)
      text: Fr.t("tracking.total", Cal.durationLabel(Cal.trackedOnDay(details.calendar.selectedTracks, details.calendar.selectedKey)))
      color: Qt.darker(details.calendar.contentForeground, 1.5)
      font.family: details.calendar.contentFontFamily
      font.pixelSize: Style.font.caption
      font.letterSpacing: 1
    }

    Repeater {
      model: details.calendar.selectedTracks

      TimeTrackRow {
        required property var modelData
        width: parent.width
        track: modelData
        dayKey: details.calendar.selectedKey
        hour24: details.calendar.hour24
        renaming: !!details.calendar.hostWidget && details.calendar.renameTrackId === modelData.id
        busy: !!details.calendar.hostWidget && details.calendar.hostWidget.writing
        foreground: details.calendar.contentForeground
        fontFamily: details.calendar.contentFontFamily
        onRenameStarted: if (details.calendar.hostWidget) details.calendar.renameTrackId = modelData.id
        onRenameCanceled: details.calendar.finishRenaming()
        onRenameRequested: function(name) {
          details.calendar.renameTrackId = ""
          if (details.calendar.hostWidget) details.calendar.hostWidget.renameTimeTrack(modelData.id, name, details.calendar)
          details.calendar.finishRenaming()
        }
        onDeleteRequested: if (details.calendar.hostWidget) details.calendar.hostWidget.deleteTimeTrack(modelData.id, details.calendar)
      }
    }
  }

  // ---- HEY's time tracking, on today: one tap to start, one to
  //      stop, and how long it has been running.
  Item {
    visible: details.calendar.selectedIsToday && !details.calendar.composing && !!details.calendar.hostWidget && details.calendar.hostWidget.capabilities.timeTracking
    width: parent.width
    height: visible ? trackButton.implicitHeight : 0

    readonly property var track: details.calendar.hostWidget ? details.calendar.hostWidget.timeTrack : null

    Text {
      id: trackIcon
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      text: "󱎫"
      color: parent.track ? Commons.Color.urgent : Qt.darker(details.calendar.contentForeground, 1.6)
      font.family: details.calendar.contentFontFamily
      font.pixelSize: Style.font.icon
    }

    Text {
      anchors.left: trackIcon.right
      anchors.leftMargin: Style.space(8)
      anchors.right: trackButton.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      elide: Text.ElideRight
      text: {
        var track = parent.track
        if (!track) return Fr.t("text.aucun_suivi_en_cours")
        var since = Cal.formatTime(new Date(track.startMs), details.calendar.hour24)
        return Fr.t("text.suivi_en_cours") + Cal.durationLabel(details.calendar.nowMs - track.startMs)
          + Fr.t("text.depuis") + since + (track.title !== "" ? " · " + track.title : "")
      }
      color: parent.track ? details.calendar.contentForeground : Qt.darker(details.calendar.contentForeground, 1.6)
      font.family: details.calendar.contentFontFamily
      font.pixelSize: Style.font.bodySmall
    }

    Button {
      id: trackButton
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      text: parent.track ? Fr.t("text.arreter") : Fr.t("text.demarrer")
      iconText: parent.track ? "󰓛" : "󰐊"
      bordered: true
      enabled: !!details.calendar.hostWidget && !details.calendar.hostWidget.writing
      foreground: details.calendar.contentForeground
      fontFamily: details.calendar.contentFontFamily
      fontSize: Style.font.bodySmall
      onClicked: {
        if (parent.track) details.calendar.hostWidget.stopTimeTrack(details.calendar)
        else details.calendar.hostWidget.startTimeTrack(details.calendar)
      }
    }
  }
}
