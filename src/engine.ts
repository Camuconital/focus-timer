/** Clock arithmetic has no dependency on a DOM, intervals, or the host OS.
 * Elapsed time is accumulated only at a transition. Ticks simply take a snapshot.
 */
export type ClockMode = 'countdown' | 'stopwatch'

export type Timer = {
  mode: ClockMode
  topic: string
  seconds: number
  elapsedMs: number
  since: number | null
  settled: number
}

export type Entry = {
  id: string
  topic: string
  seconds: number
  savedAt: number
  day: string
  manual?: boolean
}

export type Position = { x: number, y: number }
export type Preferences = {
  palette: number
  muted: boolean
  floating: boolean
  position: Position | null
}

export type Model = {
  version: 2
  clock: Timer
  otherClock: Timer | null
  beforeReset: Timer | null
  entries: Entry[]
  prefs: Preferences
}

export const MAX_SECONDS = 99 * 3600 + 3599
export const MAX_TOPIC = 32
export const pad = (n: number) => String(n).padStart(2, '0')
export const hms = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
export const digital = (s: number) => hms(s).map(pad).join(':')
export const localDay = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')

export function duration(s: number, detailed = false): string {
  const [h, m, sec] = hms(s)
  return [h ? h + ' 小时' : '', m ? m + ' 分' : '',
    (sec && detailed) || s < 60 ? sec + ' 秒' : ''].filter(Boolean).join(' ')
}

export function validDuration(seconds: number) {
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_SECONDS
}

// A stopwatch can run beyond the two-digit hours accepted by the countdown editor.
function validEntry(seconds: number) {
  return Number.isInteger(seconds) && seconds >= 1 && Number.isSafeInteger(seconds * 1000)
}

export function cleanTopic(input: string): string {
  return input.trim().replace(/\s+/g, ' ').slice(0, MAX_TOPIC)
}

export function createTimer(topic = '数学', seconds = 10800, since: number | null = null): Timer {
  if (!validDuration(seconds)) throw new Error('计时时长应在 1 秒到 99 小时 59 分 59 秒之间')
  return { mode: 'countdown', topic: cleanTopic(topic) || '专注', seconds, elapsedMs: 0, since, settled: 0 }
}

export function createStopwatch(topic = '数学', since: number | null = null): Timer {
  return { mode: 'stopwatch', topic: cleanTopic(topic) || '专注', seconds: 0, elapsedMs: 0, since, settled: 0 }
}

export function initialModel(): Model {
  return {
    version: 2, clock: createTimer(), otherClock: null, beforeReset: null, entries: [],
    prefs: { palette: 0, muted: true, floating: true, position: null },
  }
}

export function readTimer(t: Timer, now: number) {
  const watch = t.mode === 'stopwatch'
  const limit = watch ? Number.MAX_SAFE_INTEGER : t.seconds * 1000
  const used = Math.min(limit, t.elapsedMs + (t.since === null ? 0 : Math.max(0, now - t.since)))
  const elapsed = Math.floor(used / 1000)
  const remaining = watch ? null : t.seconds - elapsed
  const done = remaining === 0
  return {
    used, elapsed, remaining, display: remaining ?? elapsed,
    pending: Math.max(0, elapsed - t.settled),
    fraction: watch ? 0 : used / limit,
    active: !done && t.since !== null,
    ready: !used && t.since === null,
    done,
  }
}

export function pause(t: Timer, now: number): Timer {
  if (t.since === null) return t
  return { ...t, elapsedMs: readTimer(t, now).used, since: null }
}

export function resume(t: Timer, now: number): Timer {
  if (t.since !== null || readTimer(t, now).done) return t
  return { ...t, since: now }
}

/** Keep both sessions, but only the one on screen can run. */
export function switchMode(model: Model, mode: ClockMode, now: number): Model {
  if (model.clock.mode === mode) return model
  const otherClock = pause(model.clock, now)
  const clock = model.otherClock ?? (mode === 'stopwatch'
    ? createStopwatch(otherClock.topic) : createTimer(otherClock.topic))
  return { ...model, clock, otherClock }
}

export function toggleTimer(model: Model, now: number): Model {
  const { clock } = model
  if (clock.since !== null) return { ...model, clock: pause(clock, now) }
  return {
    ...model, clock: resume(clock, now),
    beforeReset: clock.mode === 'stopwatch' ? null : model.beforeReset,
  }
}

export function resetStopwatch(model: Model, now: number): Model {
  if (model.clock.mode !== 'stopwatch' || readTimer(model.clock, now).ready) return model
  const stopped = pause(model.clock, now)
  return { ...model, clock: createStopwatch(stopped.topic), beforeReset: stopped.elapsedMs ? stopped : null }
}

export function undoReset(model: Model): Model {
  if (model.clock.mode !== 'stopwatch' || !model.beforeReset) return model
  return { ...model, clock: model.beforeReset, beforeReset: null }
}

function appendEntry(model: Model, title: string, seconds: number, now: number, id: string, manual = false): Model {
  if (!title) throw new Error('请填写学习内容')
  if (!id || id.length > 100 || !isTime(now)) throw new Error('学习记录信息无效')
  if (model.entries.some(row => row.id === id)) throw new Error('该记录已经保存')
  const entry: Entry = { id, topic: title, seconds, savedAt: now, day: localDay(new Date(now)) }
  if (manual) entry.manual = true
  return { ...model, entries: [...model.entries, entry] }
}

/** A missed session is independent of both clocks, including their pending segments. */
export function addManualEntry(model: Model, topic: string, seconds: number, now: number, id: string): Model {
  if (!validDuration(seconds)) throw new Error('补记时长应在 1 秒到 99 小时 59 分 59 秒之间')
  return appendEntry(model, cleanTopic(topic), seconds, now, id, true)
}

export function settle(
  model: Model, topic: string, seconds: number, now: number, id: string,
): Model {
  const clock = pause(model.clock, now)
  const { pending, elapsed } = readTimer(clock, now)
  const title = cleanTopic(topic)
  if (!validEntry(seconds) || seconds > pending) {
    throw new Error(pending ? '本段最多可记录 ' + duration(pending, true) : '没有待记录的时间')
  }
  // Settle the full segment even if the user deducted a break. This also
  // leaves sub-second remainders for the following segment.
  const next = appendEntry(model, title, seconds, now, id)
  return { ...next, clock: { ...clock, topic: title, settled: elapsed } }
}

export type Period = 'day' | 'week' | 'month'

/** Calendar arithmetic uses local noon to avoid UTC date shifts and DST gaps. */
export function periodBounds(period: Period, offset: number, now: number) {
  const start = new Date(now)
  start.setHours(12, 0, 0, 0)
  if (period === 'month') {
    start.setDate(1)
    start.setMonth(start.getMonth() + offset)
  } else {
    const delta = period === 'week' ? offset * 7 - ((start.getDay() + 6) % 7) : offset
    start.setDate(start.getDate() + delta)
  }
  const end = new Date(start)
  if (period === 'month') end.setMonth(end.getMonth() + 1, 0)
  else if (period === 'week') end.setDate(end.getDate() + 6)
  const a = localDay(start), b = localDay(end)
  const label = period === 'month' ? start.getFullYear() + ' 年 ' + (start.getMonth() + 1) + ' 月'
    : period === 'week' ? a.replaceAll('-', '.') + ' – ' + (a.slice(0,4) === b.slice(0,4) ? b.slice(5) : b).replaceAll('-', '.')
    : a.replaceAll('-', '.')
  return { a, b, label }
}

export function summary(entries: Entry[], period: Period, offset: number, now: number) {
  const { a, b, label } = periodBounds(period, offset, now)
  const rows = entries.filter(row => row.day >= a && row.day <= b).sort((x, y) => y.savedAt - x.savedAt)
  const map = new Map<string, number>()
  let sum = 0
  for (const row of rows) {
    sum += row.seconds
    map.set(row.topic, (map.get(row.topic) ?? 0) + row.seconds)
  }
  return { label, rows, sum, groups: Array.from(map).sort((x, y) => y[1] - x[1]) }
}

export function nextTopics(data: Model) {
  return Array.from(new Set([
    ...data.entries.slice(-10).reverse().map(item => item.topic),
    '数学', '科研', '英语',
  ])).slice(0, 5)
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 8640000000000000
}

export function parseEntries(input: unknown): Entry[] {
  if (!Array.isArray(input)) throw new Error('记录格式错误')
  const seen = new Set<string>()
  return input.map(entry => {
    if (!entry || typeof entry !== 'object') throw new Error('缺少记录')
    const { id, topic, seconds, savedAt, day, manual } = entry
    if (typeof id !== 'string' || !id || id.length > 100 || seen.has(id) ||
        (manual !== undefined && typeof manual !== 'boolean') ||
        typeof topic !== 'string' || !topic.trim() || topic.length > MAX_TOPIC ||
        !validEntry(seconds) || !isTime(savedAt) || typeof day !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(day) || localDay(new Date(day + 'T12:00:00')) !== day) {
      throw new Error('有记录不完整、重复或日期无效')
    }
    seen.add(id)
    return { id, topic, seconds, savedAt, day, ...(manual ? { manual: true } : {}) }
  })
}

function decodeTimer(input: Timer): Timer {
  if (!input) throw new Error('缺少计时器数据')
  const { mode, topic, seconds, elapsedMs, since, settled } = input
  if ((mode !== 'countdown' && mode !== 'stopwatch') ||
      typeof topic !== 'string' || !topic.trim() || topic.length > MAX_TOPIC ||
      !Number.isSafeInteger(elapsedMs) || elapsedMs < 0 ||
      (mode === 'stopwatch' ? seconds !== 0 : !validDuration(seconds) || elapsedMs > seconds * 1000) ||
      (since !== null && !isTime(since)) || !Number.isInteger(settled) || settled < 0 || settled > Math.floor(elapsedMs / 1000)) {
    throw new Error('计时器数据不完整')
  }
  return { mode, topic, seconds, elapsedMs, since, settled }
}

export function decodeModel(source: string): Model {
  const parsed = JSON.parse(source)
  const legacy = parsed?.version === 1
  if ((!legacy && parsed?.version !== 2) || !parsed.clock || !parsed.prefs) throw new Error('无法识别此版本的数据')
  const clock = decodeTimer(legacy ? { ...parsed.clock, mode: 'countdown' } : parsed.clock)
  const otherClock = legacy || parsed.otherClock === null ? null : decodeTimer(parsed.otherClock)
  const beforeReset = legacy || parsed.beforeReset === null ? null : decodeTimer(parsed.beforeReset)
  const watch = clock.mode === 'stopwatch' ? clock : otherClock
  if (otherClock && (otherClock.since !== null || otherClock.mode === clock.mode)) throw new Error('计时模式冲突')
  if (beforeReset && (beforeReset.mode !== 'stopwatch' || beforeReset.since !== null ||
      !beforeReset.elapsedMs || !watch || watch.elapsedMs || watch.since !== null)) throw new Error('重置记录无效')
  const { muted, floating, palette, position } = parsed.prefs
  if (typeof muted !== 'boolean' || typeof floating !== 'boolean' || !Number.isInteger(palette) || palette < 0 || palette > 4 ||
      (position !== null && (!position || ![position.x,position.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)))) {
    throw new Error('计时器数据不完整')
  }
  return {
    version: 2, clock, otherClock, beforeReset,
    entries: parseEntries(parsed.entries),
    prefs: { muted, floating, palette, position: position && { x: position.x, y: position.y } },
  }
}

export function backup(entries: Entry[]) {
  return JSON.stringify({ format: 'focus-timer/entries/v1', entries }, null, 2)
}

export function mergeBackup(existing: Entry[], text: string): Entry[] {
  const parsed = JSON.parse(text)
  if (parsed?.format !== 'focus-timer/entries/v1') throw new Error('请选择 Focus Timer 导出的记录备份')
  const ids = new Set(existing.map(e => e.id))
  return [...existing, ...parseEntries(parsed.entries).filter(e => !ids.has(e.id))]
    .sort((a,b) => a.savedAt - b.savedAt)
}
