const assert = require('node:assert/strict')
const Cal = require('./load-calendar.cjs')

const at = Date.now() / 1000
const week = '2026-09-28'
const saved = {
  [week]: { at, events: [{ id: 'cached-event', title: 'Cached event',
    all_day: true, starts_at: '2026-09-29', ends_at: '2026-09-30' }] },
  invalid: { at, events: [] },
  '2026-10-05': { at, events: null }
}
const cache = Cal.restoreWeeks({}, saved, 'google')
assert.deepEqual(Object.keys(cache), [week])
assert.equal(cache[week].events[0].source, 'google')
assert.equal(cache[week].at, at * 1000)
assert.equal(cache[week].cached, true)

// A late snapshot must never overwrite a live response, even an empty one.
const fresh = { events: [], at: Date.now() }
assert.equal(Cal.restoreWeeks({[week]: fresh}, saved, 'google')[week], fresh)
console.log('Cache startup tests passed')
