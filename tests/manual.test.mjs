import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addManualEntry, backup, decodeModel, initialModel, MAX_SECONDS, mergeBackup,
  nextTopics, readTimer, resetStopwatch, settle, summary, switchMode, toggleTimer, undoReset,
} from '../src/engine.ts'

const now = new Date(2026, 2, 4, 10, 0).getTime()
const minutes = n => n * 60_000

test('add a missed half-hour class to today without starting a timer', () => {
  const original = initialModel()
  const added = addManualEntry(original, '  数学  课程  ', 1800, now, 'course')
  assert.equal(original.entries.length, 0)
  assert.deepEqual(added.entries[0], {
    topic: '数学 课程', seconds: 1800, day: '2026-03-04', savedAt: now, id: 'course', manual: true,
  })
  assert.equal(nextTopics(added)[0], '数学 课程')
  assert.equal(added.clock, original.clock)
  assert.equal(readTimer(added.clock, now).ready, true)
  for (const period of ['day', 'week', 'month']) {
    assert.deepEqual(summary(added.entries, period, 0, now).groups, [['数学 课程', 1800]])
  }
})

test('manual entries leave active, paused and partially settled clocks untouched in either mode', () => {
  for (const mode of ['countdown', 'stopwatch']) {
    const active = toggleTimer(switchMode(initialModel(), mode, now), now)
    const first = settle(active, '数学', 600, now + minutes(10), 'first')
    const resumed = toggleTimer(first, now + minutes(12))
    const added = addManualEntry(resumed, '科研', 1800, now + minutes(15), 'later')
    assert.equal(added.clock, resumed.clock)
    assert.equal(added.otherClock, resumed.otherClock)
    assert.equal(added.clock.topic, '数学')
    assert.equal(readTimer(added.clock, now + minutes(16)).pending, 240)
    const paused = toggleTimer(added, now + minutes(17))
    const extra = addManualEntry(paused, '科研', 900, now + minutes(20), 'extra')
    assert.equal(extra.clock, paused.clock)
    assert.equal(readTimer(extra.clock, now + minutes(40)).pending, 300)
    const done = settle(extra, '数学', 300, now + minutes(40), 'last')
    const stats = summary(done.entries, 'day', 0, now)
    assert.equal(stats.sum, 3600)
    assert.deepEqual(stats.groups, [['科研', 2700], ['数学', 900]])
    assert.equal(readTimer(done.clock, now + minutes(40)).pending, 0)
  }
})

test('manual entries survive restart and backup without consuming stopwatch undo or duplicating records', () => {
  const running = toggleTimer(switchMode(initialModel(), 'stopwatch', now), now)
  const reset = resetStopwatch(running, now + 9200)
  const added = addManualEntry(reset, '英语', 2700, now + 10000, 'manual')
  const restored = decodeModel(JSON.stringify(added))
  assert.deepEqual(restored, added)
  assert.equal(undoReset(restored).clock.elapsedMs, 9200)
  const file = backup(restored.entries)
  assert.deepEqual(mergeBackup(mergeBackup([], file), file), added.entries)
  assert.throws(() => mergeBackup([], backup([{...added.entries[0], manual: 'true'}])))
})

test('a manual entry is assigned to the local day of confirmation, even across midnight', () => {
  const midnight = new Date(2027, 0, 1, 0, 0, 0).getTime()
  const previous = addManualEntry(initialModel(), '数学', 300, midnight - 1, 'last')
  const current = addManualEntry(previous, '英语', 1800, midnight, 'today')
  assert.equal(summary(current.entries, 'day', 0, midnight).sum, 1800)
  assert.equal(summary(current.entries, 'day', -1, midnight).sum, 300)
  assert.equal(summary(current.entries, 'month', 0, midnight).sum, 1800)
})

test('reject blank subjects, bad durations and duplicate submissions without modifying records', () => {
  const original = addManualEntry(initialModel(), '科研', 1800, now, 'unique')
  assert.throws(() => addManualEntry(original, ' ', 120, now, 'other'))
  assert.throws(() => addManualEntry(original, '科研', 1800, now, 'unique'))
  for (const seconds of [0, -1, 1.2, NaN, Infinity, MAX_SECONDS + 1]) {
    assert.throws(() => addManualEntry(original, '科研', seconds, now, 'another'))
  }
  assert.equal(original.entries.length, 1)
})
