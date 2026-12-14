import QtQuick
import "Reminders.js" as Reminders

// One wall-clock deadline, shared by every display. A change to the event
// list replaces the deadline, even when the new list has no reminders.
Timer {
  id: schedule

  property bool active: false
  property var events: []
  property var shown: ({})
  readonly property real since: Date.now() - 60000
  property real deadline: 0
  signal due(var event, real at, real now)

  onEventsChanged: Qt.callLater(schedule.update)
  onActiveChanged: {
    if (active) Qt.callLater(schedule.update)
    else {
      stop()
      deadline = 0
    }
  }
  onTriggered: update()

  function update() {
    stop()
    deadline = 0
    if (!active) return
    var now = Date.now()
    var plan = Reminders.plan(events, now, since, shown)
    for (var key in shown)
      if (now - shown[key] > 2 * 86400000) delete shown[key]
    for (var item of plan.due) {
      if (shown[item.key]) continue
      shown[item.key] = now
      due(item.event, item.remindMs, now)
    }
    deadline = plan.next
    if (deadline) {
      interval = Math.min(2147483647, Math.max(1, deadline - Date.now()))
      start()
    }
  }

  // The service compares wall time with monotonic elapsed time on its
  // existing minute tick, including the first tick after suspend.
  function reconcile(now, drift) {
    if (active && (Math.abs(drift) > 1000 || (deadline && now >= deadline))) update()
  }
}
