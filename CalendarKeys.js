.pragma library
// Leave keys to the focused editor, settings or lifetime form.
function handle(calendar, event) {
  if (calendar.editingLife || calendar.composing || calendar.showingSettings) return
  var key = event.key
  var text = event.text || ""
  var ctrl = (event.modifiers & Qt.ControlModifier) !== 0
  var dx = key === Qt.Key_Left || key === Qt.Key_H ? -1
    : key === Qt.Key_Right || key === Qt.Key_L ? 1 : 0
  var dy = key === Qt.Key_Up || key === Qt.Key_K ? -1
    : key === Qt.Key_Down || key === Qt.Key_J ? 1 : 0
  if (dx !== 0 || dy !== 0) {
    if (ctrl) calendar.moveMonth(dx || dy, true)
    else calendar.moveSelection(dx || dy * 7)
  } else if (key === Qt.Key_Home || key === Qt.Key_Return || key === Qt.Key_Enter || key === Qt.Key_Space || text.toLowerCase() === "t") calendar.goToToday()
  else if (key === Qt.Key_Escape) calendar.close()
  else if (key === Qt.Key_Tab || key === Qt.Key_Backtab)
    calendar.switchPanel((event.modifiers & Qt.ShiftModifier) || key === Qt.Key_Backtab ? -1 : 1)
  else if (text === "?") calendar.keyboardHelpVisible = !calendar.keyboardHelpVisible
  else if (text === "[") calendar.moveMonth(-1)
  else if (text === "]") calendar.moveMonth(1)
  else if (text === "{") calendar.moveYear(-1)
  else if (text === "}") calendar.moveYear(1)
  else if (text.toLowerCase() === "w") calendar.toggleWeekStart()
  else if (text.toLowerCase() === "e") calendar.editEvent(calendar.focusEvent())
  else if (/^[1-9]$/.test(text) && Number(text) <= calendar.selectedEvents.length) calendar.editEvent(calendar.selectedEvents[Number(text) - 1])
  else if (text.toLowerCase() === "n") calendar.newEvent()
  else if (text.toLowerCase() === "s") calendar.openSettings()
  else if (text.toLowerCase() === "r") calendar.refreshCalendar()
  else if (text.toLowerCase() === "o") calendar.openSelectedDay()
  else if (text === ",") calendar.moveSelection(-1)
  else if (text === ".") calendar.moveSelection(1)
  else if (text === "<") calendar.moveSelection(-7)
  else if (text === ">") calendar.moveSelection(7)
  else return
  event.accepted = true
}
