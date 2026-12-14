import QtQuick
import qs.Commons
import qs.Ui
import "i18n/Fr.js" as Fr
import "Calendar.js" as Cal

Column {
  id: fields
  required property var form
  property alias startInput: startField.text
  property alias endInput: endField.text
  property alias zoneInput: startZone.text
  property alias endZoneInput: endZone.text
  property alias startField: startField
  property alias endField: endField
  property alias startZone: startZone
  property alias endZone: endZone
  property alias allDayRow: allDayRow
  spacing: Style.space(10)

  function resetZones() {
    startZone.reset()
    endZone.reset()
    form.showZones = false
  }

  function toggleZones() {
    if (form.showZones) {
      var inZone = startZone.activeFocus || endZone.activeFocus
      resetZones()
      if (inZone) startField.forceActiveFocus()
    } else {
      form.showZones = true
      Qt.callLater(function() { startZone.forceActiveFocus() })
    }
  }

  function nudge(item, delta) {
    if (item === startField) {
      startInput = Cal.nudgeClock(startInput, delta, Cal.suggestedStart(form.resolvedDay, new Date()))
    } else {
      var from = Cal.shiftClock(startInput, 60)
      endInput = Cal.nudgeClock(endInput || from, delta, from)
    }
  }

  // All day, the two times, and HEY's globe. Each time's zone sits under
  // it, as in HEY, hidden until the globe is clicked (or Alt+Z).
  Row {
    id: timeRow
    width: parent.width
    spacing: Style.space(10)
    readonly property real lineHeight: startField.height

    Item {
      id: allDayRow
      y: (timeRow.lineHeight - height) / 2
      width: allDayButton.implicitWidth
      height: allDayButton.implicitHeight
      Keys.onPressed: function(event) { fields.form.handleKey(event, allDayRow) }

      Button {
        id: allDayButton
        anchors.fill: parent
        hasCursor: allDayRow.activeFocus
        text: Fr.t("text.toute_la_journee")
        iconText: fields.form.allDay ? "󰄵" : "󰄱"
        bordered: true
        selected: fields.form.allDay
        foreground: fields.form.foreground
        accent: fields.form.accent
        fontFamily: fields.form.fontFamily
        onClicked: fields.form.allDay = !fields.form.allDay
      }
    }

    Text {
      visible: !fields.form.allDay
      y: (timeRow.lineHeight - height) / 2
      leftPadding: Style.space(6)
      text: Fr.t("text.de")
      color: Qt.darker(fields.form.foreground, 1.5)
      font.family: fields.form.fontFamily
      font.pixelSize: Style.font.bodySmall
      font.letterSpacing: 1
    }

    Column {
      visible: !fields.form.allDay
      spacing: Style.space(6)

      KeyField {
        id: startField
        width: Style.space(96)
        placeholderText: "09:00"
        foreground: fields.form.foreground
        font.family: fields.form.fontFamily
        keyHandler: fields.form.handleKey
      }

      ZoneField {
        id: startZone
        visible: fields.form.showZones
        width: Style.space(96)
        zones: fields.form.zones
        fallback: fields.form.localZone
        foreground: fields.form.foreground
        font.family: fields.form.fontFamily
        keyHandler: fields.form.handleKey
      }
    }

    Text {
      visible: !fields.form.allDay
      y: (timeRow.lineHeight - height) / 2
      text: Fr.t("text.a")
      color: Qt.darker(fields.form.foreground, 1.5)
      font.family: fields.form.fontFamily
      font.pixelSize: Style.font.bodySmall
      font.letterSpacing: 1
    }

    Column {
      visible: !fields.form.allDay
      spacing: Style.space(6)

      KeyField {
        id: endField
        width: Style.space(96)
        placeholderText: Fr.t("text.1_h")
        foreground: fields.form.foreground
        font.family: fields.form.fontFamily
        keyHandler: fields.form.handleKey
      }

      // Follows the start's zone until it is given its own.
      ZoneField {
        id: endZone
        visible: fields.form.showZones
        width: Style.space(96)
        zones: fields.form.zones
        fallback: startZone.chosen
        foreground: fields.form.foreground
        font.family: fields.form.fontFamily
        keyHandler: fields.form.handleKey
      }
    }

    // HEY's globe: shows the zones, and hides them again, back on local time.
    Text {
      id: globe
      visible: !fields.form.allDay
      y: (timeRow.lineHeight - height) / 2
      text: "󰇧"
      color: fields.form.showZones || globeMouse.containsMouse ? fields.form.accent : Qt.darker(fields.form.foreground, 1.4)
      font.family: fields.form.fontFamily
      font.pixelSize: Style.font.body

      MouseArea {
        id: globeMouse
        anchors.fill: parent
        anchors.margins: -Style.space(6)
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: fields.toggleZones()
      }
    }
  }

  // The zones the typing in a zone field could mean, the highlighted one
  // chosen, with the region spelled out so two cities are never confused.
  Flow {
    readonly property var field: startZone.activeFocus ? startZone : (endZone.activeFocus ? endZone : null)
    id: zoneMatches
    visible: !fields.form.allDay && field !== null && field.matches.length > 0
    width: parent.width
    spacing: Style.space(6)

    Repeater {
      model: zoneMatches.field ? zoneMatches.field.matches : []

      Rectangle {
        required property var modelData
        required property int index
        readonly property bool picked: !!zoneMatches.field
          && index === Math.min(zoneMatches.field.cursor, zoneMatches.field.matches.length - 1)
        width: zoneName.implicitWidth + Style.space(16)
        height: zoneName.implicitHeight + Style.space(6)
        radius: height / 2
        color: picked ? Qt.rgba(fields.form.accent.r, fields.form.accent.g, fields.form.accent.b, 0.25) : "transparent"
        border.width: 1
        border.color: picked ? fields.form.accent : Qt.darker(fields.form.foreground, 2.2)

        Text {
          id: zoneName
          anchors.centerIn: parent
          textFormat: Text.PlainText
          text: Cal.zoneLabel(modelData)
          color: fields.form.foreground
          font.family: fields.form.fontFamily
          font.pixelSize: Style.font.bodySmall
        }

        MouseArea {
          anchors.fill: parent
          cursorShape: Qt.PointingHandCursor
          onClicked: if (zoneMatches.field) zoneMatches.field.cursor = index
        }
      }
    }
  }

}
