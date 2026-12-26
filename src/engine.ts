/** Clock arithmetic has no dependency on a DOM, intervals, or the host OS.
 * Elapsed time is accumulated only at a transition. Ticks simply take a snapshot.
 */
export type Timer = {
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
}

export type Position = { x: number, y: number }
export type Preferences = {
  palette: number
  muted: boolean
  floating: boolean
  position: Position | null
}

export type Model = {
  version: 1
  clock: Timer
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

export function cleanTopic(input: string): string {
  return input.trim().replace(/\s+/g, ' ').slice(0, MAX_TOPIC)
}

export function createTimer(topic = '数学', seconds = 10800, since: number | null = null): Timer {
  if (!validDuration(seconds)) throw new Error('计时时长应在 1 秒到 99 小时 59 分 59 秒之间')
  return { topic: cleanTopic(topic) || '专注', seconds, elapsedMs: 0, since, settled: 0 }
}

export function initialModel(): Model {
  return {
    version: 1, clock: createTimer(), entries: [],
    prefs: { palette: 0, muted: true, floating: true, position: null },
  }
}

export function readTimer(t: Timer, now: number) {
  const used = Math.min(t.seconds * 1000, t.elapsedMs + (t.since === null ? 0 : Math.max(0, now - t.since)))
  const elapsed = Math.floor(used / 1000)
  const remaining = t.seconds - elapsed
  const done = remaining === 0
  return {
    used, elapsed, remaining,
    pending: Math.max(0, elapsed - t.settled),
    fraction: used / (t.seconds * 1000),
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
  if (t.since !== null || t.elapsedMs >= t.seconds * 1000) return t
  return { ...t, since: now }
}

export function settle(
  model: Model, topic: string, seconds: number, now: number, id: string,
): Model {
  const clock = pause(model.clock, now)
  const { pending, elapsed } = readTimer(clock, now)
  const title = cleanTopic(topic)
  if (!title) throw new Error('请填写学习内容')
  if (!validDuration(seconds) || seconds > pending) {
    throw new Error(pending ? '本段最多可记录 ' + duration(pending, true) : '没有待记录的时间')
  }
  if (model.entries.some(row => row.id === id)) throw new Error('该记录已经保存')
  // Settle the full segment even if the user deducted a break. This also
  // leaves sub-second remainders for the following segment.
  return {
    ...model,
    clock: { ...clock, topic: title, settled: elapsed },
    entries: [...model.entries, { id, topic: title, seconds, savedAt: now, day: localDay(new Date(now)) }],
  }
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
    const { id, topic, seconds, savedAt, day } = entry
    if (typeof id !== 'string' || !id || id.length > 100 || seen.has(id) ||
        typeof topic !== 'string' || !topic.trim() || topic.length > MAX_TOPIC ||
        !validDuration(seconds) || !isTime(savedAt) || typeof day !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(day) || localDay(new Date(day + 'T12:00:00')) !== day) {
      throw new Error('有记录不完整、重复或日期无效')
    }
    seen.add(id)
    return { id, topic, seconds, savedAt, day }
  })
}

export function decodeModel(source: string): Model {
  const parsed = JSON.parse(source)
  if (parsed?.version !== 1 || !parsed.clock || !parsed.prefs) throw new Error('无法识别此版本的数据')
  const { topic, seconds, elapsedMs, since, settled } = parsed.clock
  const { muted, floating, palette, position } = parsed.prefs
  if (typeof topic !== 'string' || !topic.trim() || topic.length > MAX_TOPIC ||
      !validDuration(seconds) || !Number.isInteger(elapsedMs) || elapsedMs < 0 || elapsedMs > seconds * 1000 ||
      (since !== null && !isTime(since)) || !Number.isInteger(settled) || settled < 0 || settled > Math.floor(elapsedMs / 1000) ||
      typeof muted !== 'boolean' || typeof floating !== 'boolean' || !Number.isInteger(palette) || palette < 0 || palette > 4 ||
      (position !== null && (!position || ![position.x,position.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)))) {
    throw new Error('计时器数据不完整')
  }
  return {
    version: 1, clock: { topic, seconds, elapsedMs, since, settled },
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
