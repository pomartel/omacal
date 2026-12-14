import QtQuick
import qs.Commons
import qs.Ui
import "i18n/Fr.js" as Fr

Column {
  id: choices
  required property var form
  property alias remindRow: remindRow
  property alias scopeRow: scopeRow
  spacing: Style.space(10)

  Row {
    id: remindRow
    spacing: Style.space(10)
    Keys.onPressed: function(event) { choices.form.handleKey(event, remindRow) }

    Text {
      anchors.verticalCenter: parent.verticalCenter
      text: Fr.t("text.rappel")
      color: Qt.darker(choices.form.foreground, 1.5)
      font.family: choices.form.fontFamily
      font.pixelSize: Style.font.bodySmall
      font.letterSpacing: 1
    }

    ButtonGroup {
      // Transparent at rest, not the theme background: the hover fill is a
      // translucent tint, and fading to it from an opaque color flashes bright
      // halfway through before settling.
      background: "transparent"
      anchors.verticalCenter: parent.verticalCenter
      focusable: false
      options: (choices.form.keepsReminders ? [{ value: "keep", label: Fr.t("text.sans_changement") }] : []).concat([
        { value: "", label: Fr.t("text.aucun") },
        { value: "10m", label: Fr.t("text.10_min") },
        { value: "30m", label: Fr.t("text.30_min") },
        { value: "1h", label: Fr.t("text.1_h_f4926b") },
        { value: "1d", label: Fr.t("text.1_j") }
      ])
      value: choices.form.remind
      // Lights the chosen reminder while the row has the keyboard.
      cursorIndex: remindRow.activeFocus ? choices.form.reminderValues.indexOf(choices.form.remind) : -1
      foreground: choices.form.foreground
      accent: choices.form.accent
      fontFamily: choices.form.fontFamily
      fontSize: Style.font.bodySmall
      onChanged: function(value) { choices.form.remind = value }
    }
  }

  // A repeating event: is the change for this day, or the whole series?
  Row {
    id: scopeRow
    visible: choices.form.repeating
    spacing: Style.space(10)
    Keys.onPressed: function(event) { choices.form.handleKey(event, scopeRow) }

    Text {
      anchors.verticalCenter: parent.verticalCenter
      text: Fr.t("text.modifier")
      color: Qt.darker(choices.form.foreground, 1.5)
      font.family: choices.form.fontFamily
      font.pixelSize: Style.font.bodySmall
      font.letterSpacing: 1
    }

    ButtonGroup {
      background: "transparent"
      anchors.verticalCenter: parent.verticalCenter
      focusable: false
      options: choices.form.oneDayEditable
        ? [{ value: "one", label: Fr.t("repeat.one") }, { value: "all", label: Fr.t("repeat.all") }]
        : [{ value: "all", label: Fr.t("repeat.all") }]
      value: choices.form.scope
      cursorIndex: scopeRow.activeFocus ? choices.form.scopeValues.indexOf(choices.form.scope) : -1
      foreground: choices.form.foreground
      accent: choices.form.accent
      fontFamily: choices.form.fontFamily
      fontSize: Style.font.bodySmall
      onChanged: function(value) { choices.form.scope = value }
    }
  }

}
