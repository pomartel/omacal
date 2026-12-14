const assert = require('node:assert/strict')
const Cal = require('./load-calendar.cjs')
const Google = require('../backends/Google.js')
const context = { dir: '/tmp/a folder', account: 'calendar@example.test' }

const id = 'event'.repeat(80)
const raw = { id, occurrence_id: id, calendar_id: 'team@example.test',
  title: 'Meeting', starts_at: '2026-09-28T09:00:00-05:00', ends_at: '2026-09-28T10:00:00-05:00', writable: true }
const event = Cal.normalizeEvent(raw, 'google')
assert.equal(event.seriesId, id)
assert.equal(event.calendarId, raw.calendar_id)
assert.notEqual(event.key, Cal.normalizeEvent({...raw, calendar_id: 'other@example.test'}, 'google').key)
assert.equal(Cal.mergeWeeks({a: {events: [event]}, b: {events: [event]}}).length, 1)
const calendars = Cal.parseCalendars(JSON.stringify([
  {id: 'team@example.test', name: 'Team', owned: true},
  {id: 'holidays@example.test', name: 'Holidays', owned: false},
  {id: 'personal@example.test', name: 'Personal', owned: true}
]), 'google')
assert.deepEqual(Cal.writableCalendars(calendars).map(c => c.id), ['team@example.test', 'personal@example.test'])
const request = Cal.validateEvent({title: '"; touch /tmp/not-executed; #', date: '2026-09-28', allDay: true,
  calendarKey: 'google:team@example.test'}).request
assert.equal(request.calendarId, 'team@example.test')
const create = Google.writeCommand('create', request, context)
assert.deepEqual(create.command.slice(-4), ['/tmp/a folder/backends/google.py', 'write', '--account', context.account])
assert.ok(!create.command.join(' ').includes(request.title))
assert.deepEqual(JSON.parse(create.input), {kind: 'create', request})
assert.equal(Google.canDelete({...event, recurring: true}), false)
assert.equal(Google.canDelete({...event, editable: false}), false)
assert.equal(JSON.parse(Google.writeCommand('delete', {event}, context).input).request.event.seriesId, id)
assert.equal(Google.probe('{"ok":true}').mode, 'api')
assert.equal(Google.probe('{"ok":false,"error":"Wrong account"}').error, 'Wrong account')
assert.equal(Google.probe('garbage').mode, '')
assert.equal(Google.writeResult(1, '{"ok":true}').ok, false)
assert.equal(Google.writeResult(0, '{"ok":true}').ok, true)
assert.match(Google.dayUrl('2026-09-28'), /2026\/09\/28$/)
const allDay = Cal.normalizeEvent({...raw, all_day: true, starts_at: '2026-09-28', ends_at: '2026-09-29'}, 'google')
assert.deepEqual(Cal.eventDayKeys(allDay), ['2026-09-28', '2026-09-29'])
assert.equal(Cal.rangeOutputError('{"ok":false,"error":"Invalid week range."}'), 'Invalid week range.')
assert.equal(Cal.rangeOutputError('{"week":"2026-09-28","events":[]}'), '')
assert.equal(Cal.rangeOutputError('not JSON'), '')
const startMs = +new Date(2026, 8, 28, 23)
for (const ms of [0, 1, 30000]) {
  const endMs = +new Date(2026, 8, 29) + ms
  assert.equal(Cal.eventDayKeys({startMs, endMs}).length, ms ? 2 : 1)
}
console.log('Google model and command tests passed')
