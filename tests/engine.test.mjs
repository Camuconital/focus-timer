import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createTimer, initialModel, readTimer, pause, resume, settle,
  periodBounds, summary, localDay, digital, duration, mergeBackup, backup, decodeModel, MAX_SECONDS,
} from '../src/engine.ts'

const at = (time) => new Date(time).getTime()
const HOUR = 3_600_000
const now = at('2026-03-03T09:00:00')
const begin = () => ({ ...initialModel(), clock: createTimer('数学',10800,now) })
const row = (x,day,topic='数学',seconds=3600) => ({
  id:String(x), topic, seconds, day, savedAt:at(day+'T12:00:00'),
})

test('fresh installs have no demo history and no running timer', () => {
  const data = initialModel()
  assert.equal(data.entries.length,0)
  assert.equal(readTimer(data.clock,now).ready,true)
  assert.equal(readTimer(data.clock,now).remaining,10800)
  assert.deepEqual(decodeModel(JSON.stringify(data)),data)
})
test('3 h plan, pause after 90 min, save mathematics once, resume with a new topic', () => {
  let data = begin()
  const stop = now + 1.5*HOUR
  data.clock = pause(data.clock,stop)
  assert.equal(readTimer(data.clock,stop+HOUR).remaining,5400)
  data = settle(data,'数学',5400,stop+HOUR,'math')
  assert.equal(readTimer(data.clock,stop+HOUR).pending,0)
  assert.throws(()=>settle(data,'数学',5400,stop+HOUR,'again'))
  data.clock = resume(data.clock,stop+HOUR)
  data = settle(data,'科研',900,stop+1.25*HOUR,'research')
  assert.equal(readTimer(data.clock,stop+2*HOUR).remaining,4500)
  assert.equal(summary(data.entries,'day',0,now).sum,6300)
  assert.deepEqual(summary(data.entries,'day',0,now).groups,[['数学',5400],['科研',900]])
})
test('save 1 h research, then start fresh 1 h plan without losing prior record', () => {
  const d = settle(begin(),'科研',3600,now+HOUR,'r')
  const next = {...d,clock:createTimer('数学',3600,now+HOUR)}
  assert.equal(readTimer(next.clock,now+HOUR).remaining,3600)
  assert.equal(readTimer(next.clock,now+HOUR).pending,0)
  assert.equal(next.entries[0].seconds,3600)
  assert.equal(next.entries[0].topic,'科研')
})
test('hiding and recoloring never change elapsed time, even when restored', () => {
  const data=begin()
  data.prefs.floating=false
  data.prefs.palette=3
  data.prefs.position={x:0.9,y:0.75}
  const restored=decodeModel(JSON.stringify(data))
  assert.equal(readTimer(restored.clock,now+HOUR).remaining,7200)
  assert.deepEqual(restored.prefs,data.prefs)
  const paused = pause(restored.clock,now+HOUR)
  assert.equal(readTimer(paused,now+9*HOUR).remaining,7200)
})
test('time can be deducted only once, including fractions of a second', () => {
  let data=settle(begin(),'数学',60,now+90050,'first')
  assert.equal(data.clock.settled,90)
  assert.equal(data.entries[0].seconds,60)
  data.clock=resume(data.clock,now+100000)
  assert.equal(readTimer(data.clock,now+100949).pending,0)
  assert.equal(readTimer(data.clock,now+100950).pending,1)
  assert.throws(()=>settle(data,'数学',2,now+100950,'second'))
  assert.throws(()=>settle(data,'数学',1,now+100950,'first'))
})
test('expiry stays at zero with no automatic entry, even after a long sleep', () => {
  const d=begin()
  const after=readTimer(d.clock,now+20*HOUR)
  assert.equal(after.remaining,0)
  assert.equal(after.pending,10800)
  assert.equal(after.done,true)
  assert.equal(d.entries.length,0)
  const stopped=pause(d.clock,now+20*HOUR)
  assert.equal(resume(stopped,now+21*HOUR).since,null)
  assert.equal(readTimer(d.clock,now-60_000).elapsed,0)
})
test('a hidden or muted timer preserves its unfinished segment until explicit confirmation', () => {
  const data = settle(begin(),'科研',3600,now+HOUR,'first-hour')
  data.prefs.floating = false
  data.prefs.muted = true
  data.clock = resume(data.clock,now+2*HOUR)
  const deadline = now+4*HOUR
  assert.equal(readTimer(data.clock,deadline-1).remaining,1)
  const ended = pause(data.clock,deadline)
  const reopened = decodeModel(JSON.stringify({...data,clock:ended}))
  assert.equal(summary(reopened.entries,'day',0,deadline).sum,3600)
  assert.equal(readTimer(reopened.clock,deadline+HOUR).pending,7200)
  const saved = settle(reopened,'数学',7200,deadline+HOUR,'rest')
  assert.equal(summary(saved.entries,'day',0,deadline).sum,10800)
  assert.equal(readTimer(saved.clock,deadline+HOUR).pending,0)
})
test('reject zero, overlong, fractional and non-finite values', () => {
  for (const n of [0,-1,0.2,NaN,Number.POSITIVE_INFINITY,MAX_SECONDS+1]) {
    assert.throws(()=>createTimer('研究',n))
  }
  assert.equal(digital(MAX_SECONDS),'99:59:59')
  assert.equal(duration(5401,true),'1 小时 30 分 1 秒')
  assert.equal(duration(0),'0 秒')
})
test('Monday week across New Year, local day and leap month boundaries', () => {
  const jan = at('2027-01-01T00:03:00')
  assert.equal(periodBounds('week',0,jan).a,'2026-12-28')
  assert.equal(periodBounds('week',0,jan).b,'2027-01-03')
  assert.equal(periodBounds('month',-1,at('2024-03-31T23:59:59')).b,'2024-02-29')
  assert.equal(periodBounds('day',-1,jan).a,'2026-12-31')
  const data=[row(1,'2026-12-27'),row(2,'2026-12-28'),row(3,'2027-01-01','科研'),row(4,'2027-01-03','英语'),row(5,'2027-01-04')]
  assert.equal(summary(data,'day',0,jan).sum,3600)
  assert.equal(summary(data,'week',0,jan).sum,10800)
  assert.equal(summary(data,'month',-1,jan).sum,7200)
  assert.equal(localDay(new Date(jan)),'2027-01-01')
})
test('import is idempotent, rejects malformed records without mutating existing ones', () => {
  const a=row(1,'2026-01-02'), b=row(2,'2026-02-20')
  const saved=[a,b], source=backup(saved)
  assert.deepEqual(mergeBackup([a],source),saved)
  assert.deepEqual(mergeBackup(saved,source),saved)
  assert.throws(()=>mergeBackup(saved,backup([b,b])))
  assert.throws(()=>mergeBackup(saved,backup([{...a,day:'2026-02-30'}])))
  assert.throws(()=>mergeBackup(saved,backup([{...a,seconds:0}])))
  assert.throws(()=>decodeModel('{"version":1}'))
  assert.throws(()=>decodeModel(JSON.stringify({...initialModel(),clock:{...createTimer(),settled:1}})))
  assert.equal(saved.length,2)
})
