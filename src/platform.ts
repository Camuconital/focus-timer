import { decodeModel, initialModel, type Model } from './engine.ts'

type Bridge = {
  postMessage: (message: string) => void
  addEventListener: (name: 'message', callback: (e: MessageEvent) => void) => void
  removeEventListener: (name: 'message', callback: (e: MessageEvent) => void) => void
}
declare global {
  interface Window {
    chrome?: { webview?: Bridge }
    documentPictureInPicture?: {
      requestWindow: (options: {width: number, height: number}) => Promise<Window>
    }
  }
}

export const bridge = location.origin === 'https://focus-timer.example' ? window.chrome?.webview : undefined
export function post(kind: string, values: Record<string, unknown> = {}) {
  bridge?.postMessage(JSON.stringify({ ...values, kind }))
}

const key = 'focus-timer/study-clock:v1'
let lastWritten: string | null = null
let blocked = false
export function loadLocal() {
  try {
    lastWritten = localStorage.getItem(key)
    return lastWritten === null ? initialModel() : decodeModel(lastWritten)
  } catch {
    blocked = true
    return initialModel()
  }
}
export const unavailable = () => blocked
export function persist(model: Model) {
  if (blocked) return false
  try {
    const latest = localStorage.getItem(key)
    if (latest !== lastWritten && latest !== null) {
      // A different tab committed before this event was delivered.
      const other = decodeModel(latest)
      lastWritten = latest
      return other
    }
    const text = JSON.stringify(model)
    localStorage.setItem(key,text)
    lastWritten = text
    return true
  } catch {
    blocked = true
    return false
  }
}

export function listenStorage(receive: (m: Model) => void, error: () => void) {
  function change(e: StorageEvent) {
    if (e.key !== key && e.key !== null) return
    try {
      const current = localStorage.getItem(key)
      if (current === lastWritten) return
      const next = current ? decodeModel(current) : initialModel()
      lastWritten = current
      receive(next)
    } catch {
      blocked = true
      error()
    }
  }
  window.addEventListener('storage',change)
  return () => window.removeEventListener('storage',change)
}

export const palettes = [
  ['午夜蓝','#18253c','#f6faff','#8fc9ff'],
  ['云朵白','#f7f9ff','#1d304a','#2566c9'],
  ['湖水蓝','#2867bd','#ffffff','#9be6ff'],
  ['薄荷绿','#b9e6d6','#17483c','#117857'],
  ['雾丁香','#dbd1f6','#443265','#7352c3'],
]

export function download(name: string, content: string) {
  if (bridge) {
    post('export',{ content })
    return
  }
  const url = URL.createObjectURL(new Blob([content], {type: 'application/json;charset=utf-8'}))
  const link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),30_000)
}

let context: AudioContext | undefined
export async function enableAudio() {
  if (bridge) return true
  try {
    context ??= new AudioContext()
    await context.resume()
    return context.state === 'running'
  } catch { return false }
}

/** A short non-musical alert, only after the user enables sound. */
export function alertSound() {
  if (bridge) { post('sound'); return }
  if (!context || context.state !== 'running') return
  const gain = context.createGain(), wave = context.createOscillator()
  const t = context.currentTime
  wave.frequency.value = 760
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(.085,t+.018)
  gain.gain.exponentialRampToValueAtTime(.0001,t+.72)
  wave.connect(gain).connect(context.destination)
  wave.start(t)
  wave.stop(t+.74)
}

export const repoURL = 'https://github.com/Camuconital/focus-timer'
export const windowsURL = repoURL + '/releases/latest/download/FocusTimer.exe'
export const homeURL = 'https://camuconital.github.io/focus-timer/'
