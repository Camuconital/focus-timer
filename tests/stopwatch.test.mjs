import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createTimer, createStopwatch, initialModel, decodeModel, readTimer, switchMode,
  toggleTimer, resetStopwatch, undoReset, settle, summary, digital, backup, mergeBackup,
} from '../src/engine.ts'

const start = new Date('2026-12-01T08:00:00').getTime()
const hour = 3_600_000
const restore = model => decodeModel(JSON.stringify(model))
const watch = () => switchMode(initialModel(), 'stopwatch', start)
const run = () => toggleTimer(watch(), start)

test('a stopwatch starts at zero, accumulates fractions across pauses and never rings', () => {
  const initial = readTimer(watch().clock, start)
  assert.equal(initial.ready, true)
  assert.equal(initial.display, 0)
  assert.equal(initial.remaining, null)
  assert.equal(initial.done, false)
  const paused = toggleTimer(run(), start + 875)
  assert.equal(readTimer(paused.clock, start + hour).used, 875)
  const resumed = toggleTimer(restore(paused), start + hour)
  const snapshot = readTimer(resumed.clock, start + hour + 125)
  assert.equal(snapshot.display, 1)
  assert.equal(snapshot.pending, 1)
  assert.equal(snapshot.active, true)
  assert.equal(snapshot.done, false)
  assert.equal(snapshot.fraction, 0)
})

test('one tap clears a live or paused stopwatch, undo restores paused progress until the next start', () => {
  for (const model of [run(), toggleTimer(run(), start + 2123)]) {
    const reset = resetStopwatch(model, start + 2123)
    assert.deepEqual(reset.clock, createStopwatch('数学'))
    assert.equal(readTimer(reset.clock, start + hour).ready, true)
    assert.equal(reset.entries.length, 0)
    assert.equal(resetStopwatch(reset, start + hour), reset)
    const undo = undoReset(restore(reset))
    assert.equal(undo.clock.elapsedMs, 2123)
    assert.equal(undo.clock.since, null)
    assert.equal(undo.beforeReset, null)
    const fresh = toggleTimer(reset, start + hour)
    assert.equal(undoReset(fresh), fresh)
    assert.equal(readTimer(fresh.clock, start + hour + 1000).elapsed, 1)
  }
})

test('reset and undo preserve saved subjects and never duplicate a settled segment', () => {
  const first = settle(run(), '科研', 1800, start + 1800000, 'research')
  const rest = toggleTimer(first, start + 1800000)
  const reset = resetStopwatch(rest, start + 2400500)
  assert.equal(reset.clock.topic, '科研')
  assert.equal(summary(reset.entries, 'day', 0, start).sum, 1800)
  const undo = undoReset(restore(reset))
  assert.equal(readTimer(undo.clock, start + hour).pending, 600)
  assert.throws(() => settle(undo, '数学', 601, start + hour, 'math'))
  const saved = settle(undo, '数学', 600, start + hour, 'math')
  assert.equal(readTimer(saved.clock, start + hour).pending, 0)
  assert.equal(readTimer(saved.clock, start + hour).display, 2400)
  const next = toggleTimer(resetStopwatch(saved, start + hour), start + hour)
  assert.equal(readTimer(next.clock, start + hour + 1234).pending, 1)
  assert.deepEqual(summary(next.entries, 'day', 0, start).groups, [['科研', 1800], ['数学', 600]])
})

test('switching modes parks the previous session without double counting or losing the undo', () => {
  const timer = toggleTimer(initialModel(), start)
  assert.equal(switchMode(timer, 'countdown', start + 42), timer)
  assert.equal(resetStopwatch(timer, start + hour), timer)
  const model = toggleTimer(switchMode(timer, 'stopwatch', start + hour), start + hour)
  assert.equal(model.otherClock.since, null)
  const back = restore(switchMode(model, 'countdown', start + 2 * hour))
  assert.equal(back.clock.since, null)
  assert.equal(readTimer(back.clock, start + 4 * hour).remaining, 7200)
  assert.equal(readTimer(back.clock, start + 4 * hour).pending, 3600)
  const again = switchMode(back, 'stopwatch', start + 4 * hour)
  assert.equal(again.clock.since, null)
  assert.equal(readTimer(again.clock, start + 5 * hour).display, 3600)
  const reset = resetStopwatch(again, start + 5 * hour)
  const countdown = restore(toggleTimer(switchMode(reset, 'countdown', start + 5 * hour), start + 5 * hour))
  assert.equal(undoReset(countdown), countdown)
  assert.equal(readTimer(countdown.clock, start + 7 * hour).done, true)
  assert.deepEqual(undoReset(switchMode(countdown, 'stopwatch', start + 7 * hour)).clock, again.clock)
})

test('a running version 1 timer retains history, partial settlement, preferences and time', () => {
  const original = settle(toggleTimer(initialModel(), start), '科研', 1800, start + hour, 'r')
  const {mode, ...legacyClock} = original.clock
  const legacy = {version: 1, clock: {...legacyClock, since: start + 2 * hour}, entries: original.entries,
    prefs: {...original.prefs, palette: 3, muted: false, floating: false, position: {x: .2, y: .8}}}
  const upgraded = restore(legacy)
  assert.equal(upgraded.clock.mode, 'countdown')
  assert.equal(upgraded.version, 2)
  assert.deepEqual(upgraded.prefs, legacy.prefs)
  assert.deepEqual(upgraded.entries, legacy.entries)
  assert.equal(readTimer(upgraded.clock, start + 3 * hour).remaining, 3600)
  assert.equal(readTimer(upgraded.clock, start + 3 * hour).pending, 3600)
  assert.deepEqual(restore(upgraded), upgraded)
})

test('three-digit stopwatch hours survive settlement, storage and backup', () => {
  const model = run()
  const now = start + 100 * hour + 61000
  const t = readTimer(model.clock, now)
  assert.equal(t.done, false)
  assert.equal(digital(t.display), '100:01:01')
  const saved = restore(settle(model, '实验', t.pending, now, 'long'))
  assert.deepEqual(mergeBackup([], backup(saved.entries)), saved.entries)
  assert.throws(() => createTimer('实验', t.pending))
})

test('corrupt modes, concurrent sessions and stale undo records are rejected', () => {
  const model = run()
  for (const invalid of [{mode: 'bogus'}, {seconds: 60}, {elapsedMs: -1}, {elapsedMs: 1.5}, {settled: 1}]) {
    assert.throws(() => restore({...model, clock: {...model.clock, ...invalid}}))
  }
  assert.throws(() => restore({...model, otherClock: createStopwatch()}))
  assert.throws(() => restore({...model, otherClock: createTimer('数学', 60, start)}))
  assert.throws(() => restore({...model, beforeReset: {...createStopwatch(), elapsedMs: 1000}}))
  assert.throws(() => restore({...watch(), beforeReset: createTimer()}))
})
