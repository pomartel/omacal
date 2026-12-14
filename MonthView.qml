import QtQuick
import qs.Commons as Commons
import qs.Commons
import qs.Ui
import "i18n/Fr.js" as Fr
import "Calendar.js" as Cal

Column {
  id: view
  required property var calendar
  readonly property real gridWidth: gridColumn.width
  spacing: Style.space(8)

  // ---- Month grid: week numbers down a gutter on the left, then
  //      the seven day columns. Always six rows, so the popup is
  //      exactly as tall in February as it is in August.
  Item {
    width: parent.width
    height: gridColumn.height

    WheelHandler {
      onWheel: function(event) {
        // Horizontal wheels and touchpad side-scrolls report y === 0;
        // without this they would every one read as "next month".
        if (event.angleDelta.y === 0) return
        view.calendar.moveMonth(event.angleDelta.y > 0 ? -1 : 1)
      }
    }

    Column {
      id: gridColumn
      objectName: "monthGrid"
      anchors.horizontalCenter: parent.horizontalCenter
      spacing: Style.space(3)

      Row {
        id: headerRow
        spacing: view.calendar.cellSpacing

        // The week-number heading doubles as the week-start toggle.
        // It is the one control in the panel whose meaning is not
        // self-evident, so it carries a tooltip naming the day the
        // click will switch to.
        Rectangle {
          width: view.calendar.weekColumnWidth
          height: Style.space(16)
          radius: Style.cornerRadius
          color: weekStartMouse.containsMouse
            ? Style.hoverFillFor(view.calendar.contentForeground, Commons.Color.accent)
            : "transparent"

          Text {
            anchors.centerIn: parent
            text: Fr.t("text.s")
            color: weekStartMouse.containsMouse
              ? Style.hoverStateColor(view.calendar.contentForeground, Commons.Color.accent)
              : Qt.darker(view.calendar.contentForeground, 1.9)
            font.family: view.calendar.contentFontFamily
            font.pixelSize: Style.font.caption
            font.letterSpacing: 1
            font.bold: true
          }

          MouseArea {
            id: weekStartMouse
            anchors.fill: parent
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            onClicked: view.calendar.toggleWeekStart()
          }

          PanelToolTip {
            visible: weekStartMouse.containsMouse
            text: Fr.t("calendar.week_start", view.calendar.nextWeekStartLabel)
            fontFamily: view.calendar.contentFontFamily
          }
        }

        Item {
          width: view.calendar.gutterWidth
          height: Style.space(16)
        }

        Repeater {
          model: view.calendar.weekdays

          Text {
            textFormat: Text.PlainText
            required property var modelData
            width: view.calendar.cellWidth
            height: Style.space(16)
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            text: view.calendar.weekdayLabel(modelData)
            color: Qt.darker(view.calendar.contentForeground, 1.5)
            font.family: view.calendar.contentFontFamily
            font.pixelSize: Style.font.caption
            font.letterSpacing: 1
            font.bold: true
          }
        }
      }

      Repeater {
        model: view.calendar.weeks

        Row {
          required property var modelData
          spacing: view.calendar.cellSpacing

          Text {
            textFormat: Text.PlainText
            width: view.calendar.weekColumnWidth
            height: view.calendar.cellHeight
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            text: modelData.week
            color: Qt.darker(view.calendar.contentForeground, 1.9)
            font.family: view.calendar.contentFontFamily
            font.pixelSize: Style.font.caption
          }

          Item {
            width: view.calendar.gutterWidth
            height: view.calendar.cellHeight
          }

          Repeater {
            model: modelData.days

            Rectangle {
              id: dayCell
              required property var modelData
              readonly property var dayEvents: view.calendar.byDay[modelData.key] || []
              readonly property var chips: Cal.dayChips(dayEvents, 3)
              readonly property bool selected: modelData.key === view.calendar.selectedKey

              width: view.calendar.cellWidth
              height: view.calendar.cellHeight
              radius: Style.cornerRadius
              // The selected day takes a soft fill. Today is marked on
              // its number instead (below), so the two never compete.
              color: selected
                ? Style.selectionFillFor(view.calendar.contentForeground, Commons.Color.accent)
                : (cellMouse.containsMouse ? Style.hoverFillFor(view.calendar.contentForeground, Commons.Color.accent) : "transparent")

              // Today, the way HEY marks it: the number on HEY's warm
              // orange, the same as the day view's heading.
              Rectangle {
                visible: modelData.today
                anchors.centerIn: dayNumber
                width: Math.max(height, dayNumber.implicitWidth + Style.space(12))
                height: dayNumber.implicitHeight + Style.space(2)
                radius: height / 2
                color: Cal.todayColor
              }

              Text {
                id: dayNumber
                textFormat: Text.PlainText
                anchors.horizontalCenter: parent.horizontalCenter
                // The number sits where it always does, chips or
                // not, so a row reads as one line of dates.
                y: Style.space(5)
                text: modelData.day
                color: modelData.today
                  ? Cal.calendarInk
                  : (modelData.inMonth
                    ? (modelData.weekend ? Qt.darker(view.calendar.contentForeground, 1.45) : view.calendar.contentForeground)
                    : Qt.darker(view.calendar.contentForeground, 2.2))
                font.family: view.calendar.contentFontFamily
                font.pixelSize: Style.font.body
                font.bold: modelData.today
              }

              // One chip per calendar color, with the count of that
              // day's events in it. Dimmed outside the month, the
              // same way the numbers are.
              Row {
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.bottom: parent.bottom
                anchors.bottomMargin: Style.space(6)
                spacing: Style.space(2)
                opacity: modelData.inMonth ? 1 : 0.4

                Repeater {
                  model: dayCell.chips

                  Rectangle {
                    required property var modelData
                    // Kept small on purpose: the date is what the grid
                    // is for, and the chips only answer "how busy?".
                    height: Style.space(10)
                    width: Math.max(height + Style.space(2), chipText.implicitWidth + Style.space(5))
                    radius: Math.max(3, Math.round(height / 3.5))
                    color: modelData.overflow
                      ? Qt.rgba(view.calendar.contentForeground.r, view.calendar.contentForeground.g, view.calendar.contentForeground.b, 0.28)
                      : Cal.calendarColor(modelData.color, Commons.Color.accent)

                    Text {
                      id: chipText
                      anchors.centerIn: parent
                      textFormat: Text.PlainText
                      text: modelData.overflow ? "+" + modelData.count : modelData.count
                      color: modelData.overflow ? view.calendar.contentForeground : Cal.calendarInk
                      font.family: view.calendar.contentFontFamily
                      font.pixelSize: Math.max(7, Style.font.caption - 3)
                      font.bold: true
                    }
                  }
                }
              }

              MouseArea {
                id: cellMouse
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: view.calendar.selectDay(modelData.key)
                onDoubleClicked: {
                  view.calendar.selectDay(modelData.key)
                  view.calendar.newEvent()
                }
              }

              PanelToolTip {
                visible: cellMouse.containsMouse && dayCell.dayEvents.length > 0
                text: view.calendar.dayTooltip(dayCell.dayEvents, modelData.key)
                fontFamily: view.calendar.contentFontFamily
              }
            }
          }
        }
      }
    }

    // Hairline down the week-number gutter, drawn only beside the
    // day rows so it does not cut through the header band.
    Rectangle {
      x: gridColumn.x + view.calendar.weekColumnWidth + view.calendar.cellSpacing + Math.round((view.calendar.gutterWidth - width) / 2)
      y: gridColumn.y + headerRow.height + gridColumn.spacing
      width: Style.spacing.hairline
      height: gridColumn.height - headerRow.height - gridColumn.spacing
      color: view.calendar.contentForeground
      opacity: 0.1
    }
  }

  // ---- Month navigation.
  Item {
    width: parent.width
    height: monthNav.height

    Item {
      id: monthNav
      anchors.horizontalCenter: parent.horizontalCenter
      width: gridColumn.width
      height: monthLabel.implicitHeight + Style.space(10)

      Text {
        id: monthLabel
        textFormat: Text.PlainText
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.verticalCenter: parent.verticalCenter
        // Fixed width so the chevrons hold still between a
        // "MAY 2026" and a "SEPTEMBER 2026".
        width: Style.space(130)
        horizontalAlignment: Text.AlignHCenter
        text: view.calendar.viewDate.toLocaleDateString(view.calendar.labelLocale, "MMMM yyyy").toUpperCase()
        color: Qt.darker(view.calendar.contentForeground, 1.4)
        font.family: view.calendar.contentFontFamily
        font.pixelSize: Style.font.body
        font.letterSpacing: 1

        TapHandler {
          onDoubleTapped: view.calendar.startEditingLife()
        }
      }

      PanelActionButton {
        // Pulled out by the button's own padding so the glyph, not
        // its hit box, lines up with the grid edge.
        anchors.left: parent.left
        anchors.leftMargin: -Style.space(8)
        anchors.verticalCenter: parent.verticalCenter
        iconText: "󰅁"
        tooltipText: Fr.t("text.mois_precedent")
        foreground: view.calendar.contentForeground
        fontFamily: view.calendar.contentFontFamily
        onClicked: view.calendar.moveMonth(-1)
      }

      PanelActionButton {
        anchors.right: parent.right
        anchors.rightMargin: -Style.space(8)
        anchors.verticalCenter: parent.verticalCenter
        iconText: "󰅂"
        tooltipText: Fr.t("text.mois_suivant")
        foreground: view.calendar.contentForeground
        fontFamily: view.calendar.contentFontFamily
        onClicked: view.calendar.moveMonth(1)
      }
    }
  }

}
