import QtQuick
import QtTest
import "../.." as Plugin
import "../../CalendarKeys.js" as Navigation
import "../../Calendar.js" as Calendar
import "../../Reminders.js" as Reminders

TestCase {
  id: test
  name: "CalendarSchedule"
  property var delivered: []
  Plugin.ReminderSchedule {
    id: schedule
    onDue: function(event, at, now) { test.delivered.push(event.key) }
  }

  function cleanup() {
    schedule.active = false
    schedule.events = []
    schedule.shown = ({})
    delivered = []
  }

  function test_timer() {
    var at = Date.now() + 150
    schedule.events = [{key: "meeting", reminders: [at, at]},
                       {key: "second", reminders: [at + 200]}]
    schedule.active = true
    schedule.update()
    compare(schedule.deadline, at)
    tryVerify(function() { return delivered.length === 2 }, 2000)
    schedule.update()
    compare(delivered.join(","), "meeting,second")
    verify(!schedule.running)
  }

  function test_resume() {
    var now = Date.now()
    var plan = Reminders.plan([{key: "work", reminders: [now - 601000, now - 30000, now + 5000]},
                               {key: "no", status: "declined", reminders: [now + 1]}], now, 0, {})
    compare(plan.due.length, 1)
    compare(plan.next, now + 5000)
    schedule.active = true
    schedule.events = [{key: "work", reminders: [now + 120000]}]
    schedule.update()
    schedule.events[0].reminders = [now - 1000]
    schedule.reconcile(now, 121000)
    compare(delivered.length, 1)
    verify(!schedule.running)
  }

  function test_reschedule() {
    var now = Date.now()
    schedule.active = true
    schedule.events = [{key: "later", reminders: [now + 300000]}]
    tryCompare(schedule, "deadline", now + 300000)
    schedule.events = [{key: "earlier", reminders: [now + 60000]}]
    tryCompare(schedule, "deadline", now + 60000)
    schedule.events = []
    tryCompare(schedule, "running", false)
    schedule.active = false
    schedule.events = [{key: "off", reminders: [now]}]
    schedule.update()
    compare(delivered.length, 0)
  }

  function test_navigation() {
    var day = 0, month = 0
    var panel = {
      moveSelection: function(delta) { day += delta },
      moveMonth: function(delta, follow) { if (follow) month += delta }
    }
    Navigation.handle(panel, {key: Qt.Key_J})
    compare(day, 7)
    Navigation.handle(panel, {key: Qt.Key_Left, modifiers: Qt.ControlModifier})
    compare(month, -1)
    panel.composing = true
    var event = {key: Qt.Key_Right, accepted: false}
    Navigation.handle(panel, event)
    verify(!event.accepted)
    compare(day, 7)
  }

  function test_modelImports() {
    compare(Calendar.parseDay("demain", "2028-02-28"), "2028-02-29")
    compare(Calendar.eventDayKeys({allDay: true, startsAt: "2026-12-14", endsAt: "2026-12-15"}).length, 2)
    verify(Calendar.validateEvent({}).error.length > 0)
  }
}
