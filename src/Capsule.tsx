import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type CSSProperties } from 'react'
import { AppWindow, EyeOff, Pause, Play, Plus, PictureInPicture2 } from 'lucide-react'
import { digital, readTimer, type Model, type Position } from './engine.ts'
import { palettes } from './platform.ts'

type Props = {
  data: Model, now: number, editing: boolean, inPip?: boolean,
  pause: () => void, hide: () => void, open: () => void, save: () => void,
  reset: () => void, restoreReset: () => void,
  onMove: (pos: Position) => void, popOut?: () => void,
}
const clamp = (v: number) => Math.min(1, Math.max(0, v))

export function Capsule({ data, now, editing, inPip, pause, hide, open, save, reset, restoreReset, onMove, popOut }: Props) {
  const { clock, prefs } = data
  const watch = clock.mode === 'stopwatch'
  const t = readTimer(clock,now)
  const [expanded,setExpanded] = useState(false)
  const [pinned,setPinned] = useState(false)
  const box = useRef<HTMLElement>(null)
  const [bounds,resize] = useState({w:window.innerWidth,h:window.innerHeight,button:187,height:54})
  const [moving,setMoving] = useState<Position | null>(null)
  const start = useRef<{id:number,x:number,y:number,dx:number,dy:number} | null>(null)
  const dragged = useRef(false)
  const [name,bg,fg,accent] = palettes[prefs.palette]
  const colors = {'--pill':bg,'--on-pill':fg,'--ring':accent} as CSSProperties
  const status = t.done ? '已到点' : t.active ? '专注中' : t.ready ? '待开始' : '已暂停'
  const playLabel = editing ? '返回编辑' : t.done ? '新一轮' : t.active ? '暂停计时' : t.ready ? '开始计时' : '继续计时'
  const Symbol = editing ? AppWindow : t.done ? Plus : t.active ? Pause : Play
  const opened = expanded || pinned
  useEffect(() => {
    if (inPip || !box.current) return
    function measure() {
      const el=box.current
      if(el) resize({w:document.documentElement.clientWidth,h:window.innerHeight,button:el.offsetWidth,height:el.offsetHeight})
    }
    function dismiss(e: PointerEvent) {
      if (!box.current?.contains(e.target as Node)) { setPinned(false);setExpanded(false) }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    measure()
    window.addEventListener('resize',measure)
    document.addEventListener('pointerdown',dismiss)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize',measure)
      document.removeEventListener('pointerdown',dismiss)
    }
  },[inPip])
  const maxX=Math.max(1,bounds.w-bounds.button-24), maxY=Math.max(1,bounds.h-bounds.height-24)
  const pos=moving || prefs.position || (bounds.w<785 ? {x:.5,y:Math.min(1,12/maxY)} : {x:.92,y:.103})
  const x=12+pos.x*maxX, y=12+pos.y*maxY
  const popWidth=Math.min(253,bounds.w-20)
  const shift=Math.max(10-x, Math.min(bounds.w-x-popWidth-10, bounds.button-popWidth))
  const above=y>(bounds.h-bounds.height)/2
  const available=above?y:bounds.h-y-bounds.height
  function down(e: ReactPointerEvent<HTMLButtonElement>) {
    if(inPip||e.button!==0||!e.isPrimary)return
    start.current={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-x,dy:e.clientY-y}
    dragged.current=false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    const a=start.current
    if(!a||a.id!==e.pointerId)return
    if(!dragged.current&&Math.hypot(a.x-e.clientX,a.y-e.clientY)<5)return
    dragged.current=true
    setPinned(false);setExpanded(false)
    setMoving({x:clamp((e.clientX-a.dx-12)/maxX),y:clamp((e.clientY-a.dy-12)/maxY)})
  }
  function finish(e: ReactPointerEvent<HTMLButtonElement>) {
    if(start.current?.id!==e.pointerId)return
    if(dragged.current && moving) onMove(moving)
    start.current=null;setMoving(null)
  }
  const actions = <div className="caps-actions">
    <button onClick={()=>{setExpanded(false);setPinned(false);open()}}><AppWindow/>打开 App</button>
    <button onClick={hide}><EyeOff/>隐藏</button>
  </div>
  const record = <div className="caps-record">
    <button className="caps-log" disabled={!t.pending||editing}
      onClick={()=>{setExpanded(false);setPinned(false);save()}}>记入今天</button>
    {watch&&<button className="caps-log" disabled={editing||(t.ready&&!data.beforeReset)}
      onClick={data.beforeReset?restoreReset:reset}>{data.beforeReset?'撤销重置':'重置'}</button>}
  </div>
  return <aside ref={box} style={inPip?colors:{...colors,left:x,top:y}}
      aria-label={(watch?'悬浮秒表 · ':'悬浮计时器 · ')+name} className={inPip?'pip-view':'floating'}
      onMouseEnter={()=>!start.current&&setExpanded(true)}
      onMouseLeave={()=>setExpanded(false)}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)){setPinned(false);setExpanded(false)}}}
      onKeyDown={e=>{if(e.key==='Escape'){setPinned(false);setExpanded(false)}}}>
    <div className="capsule">
      <button className="drag-time" aria-label={inPip?'打开主窗口':'查看计时详情，按住可拖动'}
        aria-expanded={inPip?undefined:opened} onPointerDown={down} onPointerMove={move}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onKeyDown={e=>{
          if(inPip || !['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return
          e.preventDefault()
          const step=e.shiftKey ? 32 : 8
          onMove({x:clamp(pos.x+((e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)*step/maxX)),
            y:clamp(pos.y+((e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0)*step/maxY))})
        }}
        onClick={e=>{
          if(inPip){open();return}
          if(dragged.current&&e.detail){dragged.current=false;return}
          setExpanded(false);setPinned(!pinned)
        }}>
        <svg className="progress-ring" viewBox="0 0 30 30" aria-hidden="true">
          <circle cx="15" cy="15" r="11.6" opacity=".23"/>
          {watch&&<path d="M15 15V7" stroke="var(--ring)" transform={'rotate('+t.elapsed%60*6+' 15 15)'}/>}
          {t.fraction>0&&<circle cx="15" cy="15" r="11.6" pathLength="100" stroke="var(--ring)"
            strokeDasharray={t.fraction*100+' 100'} transform="rotate(-90 15 15)"/>}
          <circle cx="15" cy="15" r="2.1" stroke="none" fill="currentColor"/>
        </svg>
        <span>{t.done&&t.pending?'时间到':digital(t.display)}</span>
      </button>
      <button className="caps-run" aria-label={playLabel} onClick={pause}>
        <Symbol fill={editing||t.done?'none':'currentColor'}/>
      </button>
    </div>
    {inPip ? <><div className="pip-summary"><span>{clock.topic}</span> · {watch?'秒表 · ':''}{status}</div>{watch&&record}{actions}</> :
      opened && !moving && <div className={'caps-wrap '+(above?'up':'')} style={{left:shift,width:popWidth}}>
        <div className="caps-detail" style={{maxHeight:Math.max(65,available-19)}}>
          <div className="caps-topic"><b>{clock.topic}</b><span>{status}</span></div>
          <div className="caps-row"><span>{watch?'秒表已用':'本轮已用'}</span>{digital(t.elapsed)}</div>
          <div className="caps-row"><span>待记录</span>{digital(t.pending)}</div>
          {record}
          {actions}
          {popOut&&<button className="caps-pip" onClick={popOut}><PictureInPicture2/>跨应用置顶</button>}
        </div>
      </div>}
  </aside>
}
