import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlarmClockCheck, ChartNoAxesColumn, ChevronLeft, ChevronRight, Clock3,
  Download, ExternalLink, Minus, NotebookPen, Pause, Pencil, PictureInPicture2,
  Hourglass, Play, Plus, RotateCcw, Settings2, Settings as Cog, Timer, Undo2, Volume2, VolumeX, X,
} from 'lucide-react'
import {
  addManualEntry, createTimer, digital, duration, localDay, pause, readTimer, resetStopwatch, resume,
  settle, summary, switchMode, toggleTimer, undoReset, type ClockMode, type Model, type Preferences,
} from './engine.ts'
import {
  alertSound, bridge, enableAudio, listenStorage, loadLocal, persist,
  post, repoURL, unavailable, windowsURL,
} from './platform.ts'
import { Capsule } from './Capsule.tsx'
import { Editor, Presets, type Draft } from './Editor.tsx'
import { Stats } from './Stats.tsx'
import { Settings, Switch } from './Settings.tsx'

type Screen = 'timer'|'settings'|'stats'
const newId=()=>crypto.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
const supportsPip=!bridge&&!!window.documentPictureInPicture && window.top===window
const Logo=()=> <span className="logo" aria-hidden="true"><Clock3/><i/></span>

export default function App() {
  const [data,setData]=useState<Model>(loadLocal)
  const current=useRef(data)
  const [now,setNow]=useState(Date.now)
  const [screen,setScreen]=useState<Screen>('timer')
  const [draft,setDraft]=useState<Draft|null>(null)
  const [mini,setMini]=useState(false)
  const [message,setMessage]=useState('')
  const [pip,setPip]=useState<Window|null>(null)
  const [storageWarning,warn]=useState(unavailable)
  const container=useRef<HTMLElement>(null)
  const noticeTimer=useRef<number>(0)
  const handlingEnd=useRef(false)
  const {clock,prefs,entries}=data
  const time=readTimer(clock,now)
  const watch=clock.mode==='stopwatch'
  const undo=watch ? data.beforeReset : null
  const display=digital(time.display)
  const day=localDay(new Date(now))
  const today=useMemo(()=>summary(entries,'day',0,now).sum,[entries,day])
  const manual=draft?.kind==='manual'
  const title=draft ? manual?'补记时长':draft.kind==='topic'?'学习内容':draft.kind==='new'?'新计时':draft.finished?'计时结束':'记入今天'
    : screen==='settings'?'设置':screen==='stats'?'学习统计':''
  const requestPip=supportsPip && !pip ? popOut : undefined

  const tell=useCallback((text:string)=>{
    setMessage(text)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current=window.setTimeout(()=>setMessage(''),2900)
  },[])
  const sync=useCallback((model: Model)=>{
    current.current=model
    setData(model)
    setNow(Date.now())
  },[])
  const replaceFromTab=useCallback((model:Model)=>{
    sync(model)
    setDraft(open=>open?.kind==='manual'?open:null)
    if(!model.prefs.floating)setPip(w=>{w?.close();return null})
  },[sync])
  const commit=useCallback((model:Model)=>{
    const result=persist(model)
    if(result===false)warn(true)
    if(typeof result==='object') {
      replaceFromTab(result)
      tell('另一窗口刚刚更新了计时，请核对后再操作')
      return false
    }
    sync(model)
    return true
  },[replaceFromTab,sync,tell])
  function changePrefs(changes:Partial<Preferences>){
    const source=current.current
    if(!commit({...source,prefs:{...source.prefs,...changes}}))return
    if(changes.floating===false&&pip){pip.close();setPip(null)}
  }
  function visibility(){
    const visible=!current.current.prefs.floating
    changePrefs({floating:visible})
    if(!visible)tell(readTimer(current.current.clock,Date.now()).active?'悬浮窗已隐藏，计时继续':'悬浮窗已隐藏')
  }
  async function mute(){
    const muted=!current.current.prefs.muted
    changePrefs({muted})
    if(!muted&&!(await enableAudio())) {tell('浏览器未允许声音，到点仍会显示确认窗口');return}
    tell(muted?'已静音，到点仍会提示':'已开启到点提示音')
  }
  function show(){
    setMini(false); setScreen('timer')
    if(bridge)post('restore')
    else if(pip){window.focus();pip.close();setPip(null)}
  }
  function minimize(){if(bridge)post('minimize');else setMini(true)}
  function openManual(){
    setDraft({kind:'manual',available:0,finished:false,resume:false,newAfter:false,proposed:1800,id:newId()})
  }
  function closeManual(){
    const t=readTimer(current.current.clock,Date.now())
    // If the countdown rang during editing, confirm it after the manual entry.
    if(draft?.finished&&t.done&&t.pending)edit('save',false)
    else setDraft(null)
  }
  function back(){
    if(manual){closeManual();return}
    if(draft?.resume){
      const model=current.current
      commit({...model,clock:resume(model.clock,Date.now())})
    }
    setDraft(null);setScreen('timer')
  }
  function edit(action:'new'|'save'|'discard'|'topic', resumePrevious?:boolean, alarm=false){
    const model=current.current, n=Date.now()
    const wasRunning=resumePrevious??readTimer(model.clock,n).active
    const stopped=pause(model.clock,n)
    const {pending,done,ready}=readTimer(stopped,n)
    const saving=action!=='discard' && pending>0
    if(action==='save'&&!saving){tell('尚无待记录的时间');return}
    if(stopped!==model.clock&&!commit({...model,clock:stopped}))return
    if (alarm && bridge) {
      setScreen('timer')
      post('attention')
    } else show()
    setDraft({kind:saving?'save':action==='topic'?'topic':'new',available:pending,finished:done,
      resume:wasRunning,newAfter:saving&&action==='new',
      proposed:saving?pending:ready?stopped.seconds:3600,id:newId()})
  }
  function submit(topic:string,seconds:number){
    if(!draft)return
    const model=current.current, n=Date.now()
    if(draft.kind==='topic'){
      if(commit({...model,clock:{...model.clock,topic}}))setDraft(null)
    }else if(draft.kind==='save'||draft.kind==='manual'){
      try {
        const next=manual?addManualEntry(model,topic,seconds,n,draft.id):settle(model,topic,seconds,n,draft.id)
        if(!commit(next))return
        if(manual)closeManual()
        else setDraft(null)
        tell(topic+' · '+duration(seconds,true)+' 已记入今天')
        if(draft.newAfter)edit('new',false)
      } catch(e){tell(e instanceof Error?e.message:'本段未保存，请重试')}
    }else{
      if(!model.prefs.muted)void enableAudio()
      if(commit({...model,clock:createTimer(topic,seconds,n)}))setDraft(null)
    }
  }
  function play(){
    if(draft){show();return}
    const model=current.current,n=Date.now(),t=readTimer(model.clock,n)
    if(t.done){edit('new',false);return}
    if(!t.active&&model.clock.mode==='countdown'&&!model.prefs.muted)void enableAudio()
    commit(toggleTimer(model,n))
  }
  function chooseMode(mode:ClockMode){
    const model=current.current,n=Date.now()
    if(draft||model.clock.mode===mode)return
    const previous=readTimer(model.clock,n)
    if(!commit(switchMode(model,mode,n)))return
    if(previous.active)tell((mode==='stopwatch'?'倒计时已暂停，剩余 ':'秒表已暂停，已用 ')+digital(previous.display))
  }
  function reset(){
    if(draft)return
    const model=current.current
    const next=resetStopwatch(model,Date.now())
    if(next!==model)commit(next)
  }
  function restoreReset(){
    if(draft)return
    const model=current.current
    const next=undoReset(model)
    if(next!==model)commit(next)
  }
  async function popOut(){
    if(!window.documentPictureInPicture||pip)return
    try{
      const popup=await window.documentPictureInPicture.requestWindow({width:280,height:158})
      for(const link of document.querySelectorAll('link[rel="stylesheet"], style')){
        const copy=link.cloneNode(true) as HTMLLinkElement|HTMLStyleElement
        if(copy instanceof HTMLLinkElement)copy.href=(link as HTMLLinkElement).href
        popup.document.head.appendChild(copy)
      }
      popup.document.documentElement.lang='zh-CN'
      popup.document.body.classList.add('pip-body')
      popup.document.title='Focus Timer'
      popup.addEventListener('pagehide',()=>setPip(w=>w===popup?null:w),{once:true})
      if(!current.current.prefs.floating)changePrefs({floating:true})
      setPip(popup)
    }catch{tell('未能打开置顶窗，可以继续使用页面内胶囊')}
  }
  const handleNative=useRef((_action:string)=>{})
  handleNative.current=(action:string)=>{
    switch(action) {
      case 'toggle': play();break
      case 'reset': reset();break
      case 'undo-reset': restoreReset();break
      case 'visibility': visibility();break
      case 'mute': void mute();break
      case 'show': show();break
      case 'save': if(draft)show();else edit('save');break
      case 'deadline': setNow(Date.now());break
      case 'quit': {
        const model=current.current
        if(model.clock.since!==null)commit({...model,clock:pause(model.clock,Date.now())})
        post('exit-ready')
        break
      }
      case 'tray': tell('已收起到系统托盘');break
      case 'exported': tell('记录已导出');break
      case 'export-error': tell('导出失败，请换个位置重试');break
    }
  }
  useEffect(()=>{
    const cleanup=listenStorage(replaceFromTab,()=>warn(true))
    const command=(e:MessageEvent)=>handleNative.current(String(e.data))
    bridge?.addEventListener('message',command)
    const refresh=()=>setNow(Date.now())
    const id=setInterval(refresh,clock.since===null?15000:250)
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{
      cleanup()
      bridge?.removeEventListener('message',command)
      clearInterval(id)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('focus',refresh)
    }
  },[clock.since,replaceFromTab])
  useEffect(()=>{
    if(!time.done||clock.since===null){handlingEnd.current=false;return}
    if(handlingEnd.current)return
    handlingEnd.current=true
    const model=current.current
    if(model.clock.since===null||!readTimer(model.clock,Date.now()).done)return
    const ended=pause(model.clock,Date.now())
    if(!commit({...model,clock:ended}))return
    if(!model.prefs.muted)alertSound()
    if(draft?.kind==='manual'){
      setDraft({...draft,finished:true})
      setMini(false)
      if(bridge)post('attention')
      return
    }
    edit('save',false,true)
  },[time.done,clock.since])
  useEffect(()=>{
    document.title=bridge?'Focus Timer':(watch?display+' · 秒表 · ':time.ready?'':time.done?'时间到 · ':display+' · ')+'Focus Timer'
  },[display,watch,time.ready,time.done])
  useEffect(()=>{
    if(!bridge)return
    post('sync',{...clock, ...prefs, editing:!!draft, canUndoReset:!!undo})
  },[clock,prefs,draft,undo])
  useEffect(()=>{
    if(!bridge||!container.current)return
    const el=container.current
    function measure(){post('size',{height:Math.ceil(el.scrollHeight)})}
    const watcher=new ResizeObserver(measure)
    watcher.observe(el);measure()
    return ()=>watcher.disconnect()
  },[])
  useEffect(()=>{
    const shortcuts=(e:KeyboardEvent)=>{
      if(e.isComposing)return
      if(e.key==='Escape'){
        if(mini)show()
        else if(title)back()
      } else if(e.code==='Space'&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey &&
        !title && !(e.target as Element)?.closest('input,button,a,textarea,summary')){e.preventDefault();play()}
    }
    window.addEventListener('keydown',shortcuts)
    return ()=>window.removeEventListener('keydown',shortcuts)
  })
  const capsuleProps={data,now,editing:!!draft,pause:play,open:show,hide:visibility,save:()=>edit('save'),reset,restoreReset,
    onMove:(p:{x:number,y:number})=>changePrefs({position:p})}
  return <div className={bridge?'stage native':'stage web'}>
    {!bridge&&<div className="landscape" aria-hidden="true"/>}
    <section ref={container} className="window" aria-label="Focus Timer 主窗口" hidden={mini}>
      <header className="bar" onMouseDown={e=>{
        if(bridge&&e.button===0&&!(e.target as Element).closest('button'))post('drag')
      }}>
        {title?<button className="return" aria-label={manual&&screen==='stats'?'返回学习统计':'返回计时器'} onClick={back}><ChevronLeft/>{title}</button>:
          <div className="brand"><Logo/>Focus Timer</div>}
        <div className="tools">
          <button className="icon" title={prefs.muted?'取消静音':'开启静音'} aria-label={prefs.muted?'取消静音':'开启静音'}
            onClick={()=>void mute()}>{prefs.muted?<VolumeX/>:<Volume2/>}</button>
          {!draft&&<button className="icon" aria-label="设置" title="设置" aria-pressed={screen==='settings'}
            onClick={()=>setScreen(screen==='settings'?'timer':'settings')}><Cog/></button>}
          {requestPip&&!draft&&<button className="icon header-pip" title="跨应用置顶" aria-label="跨应用置顶" onClick={requestPip}><PictureInPicture2/></button>}
          <button className="icon" aria-label="最小化主窗口" title="最小化" onClick={minimize}><Minus/></button>
          {bridge&&<button className="icon close" aria-label="收起到托盘" title="收起到托盘，继续计时" onClick={()=>post('tray')}><X/></button>}
        </div>
      </header>
      {storageWarning&&<div role="alert" className="warning">本地存储不可用，本次修改可能丢失。请先在设置中导出记录。</div>}
      <main className="pages" key={title}>
        {draft ? <Editor key={draft.id} data={data} draft={draft} today={today} onCancel={back}
          onDiscard={()=>edit('discard',draft.resume)} onSubmit={submit}/> :
        screen==='settings'?<Settings data={data} preferences={changePrefs} mute={()=>void mute()} finish={back}
          popOut={requestPip} tell={tell} restore={rows=>{if(commit({...current.current,entries:rows}))tell('已合并学习记录')}}/>:
        screen==='stats'?<Stats entries={entries} now={now} remove={id=>{
          const model=current.current
          if(commit({...model,entries:model.entries.filter(e=>e.id!==id)}))tell('已删除记录')
        }}/>:
        <section className={'timer-screen '+(time.ready||watch?'ready':'')}>
          <div className="segments modes" role="group" aria-label="计时模式">
            <button aria-pressed={!watch} onClick={()=>chooseMode('countdown')}><Hourglass/>倒计时</button>
            <button aria-pressed={watch} onClick={()=>chooseMode('stopwatch')}><Timer/>秒表</button>
          </div>
          <div className={'state '+(time.active?'active':time.ready?'waiting':'paused')}>
            <i/>
            {time.ready?<button aria-label="设置学习内容" className="subject-edit" onClick={()=>edit(watch?'topic':'new')}>{clock.topic}<Pencil/></button>:<b>{clock.topic}</b>}
            <span>·</span>
            <span>{time.done?'已到点':time.active?'专注中':time.ready?'准备开始':'已暂停'}</span>
          </div>
          <div className="digits" role="timer" aria-label={watch?'已用时间':'剩余时间'}
            style={display.length>8?{fontSize:Math.floor(172/(display.length-1))+'cqi'}:undefined}>{display}</div>
          {watch?<div className="watch-detail">
            {undo ? <>
              <span>重置前 <b>{digital(Math.floor(undo.elapsedMs/1000))}</b></span>
              <button className="link" onClick={restoreReset}><Undo2/>撤销重置</button>
            </> : <>
              <span>待记录 <b>{digital(time.pending)}</b></span>
              <button className="link" onClick={()=>edit('save')} disabled={!time.pending}><NotebookPen/>记入今天</button>
            </>}
          </div>:time.ready?<Presets seconds={clock.seconds} change={seconds=>{
            const model=current.current
            commit({...model,clock:createTimer(model.clock.topic,seconds)})
          }}/> :
          <div className="time-details">
            <div className="track"><div style={{width:time.fraction*100+'%'}}/></div>
            <div className="caption"><span>待记录 <b>{duration(time.pending,true)}</b></span>
              <span>计划 <b>{duration(clock.seconds,true)}</b></span></div>
          </div>}
          <div className="timer-actions">
            <button className="primary" onClick={play}>
              {time.done?<Plus/>:time.active?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}
              {time.done?'新一轮':time.ready?(watch?'开始':'开始专注'):time.active?'暂停':'继续'}
            </button>
            {watch ? <button className="secondary" onClick={reset} disabled={time.ready}><RotateCcw/>重置</button>:
              time.ready ? <button className="secondary" onClick={()=>edit('new')}><Settings2/>自定义</button>:
              <button className="secondary" onClick={()=>edit('save')} disabled={!time.pending}><NotebookPen/>记入今天</button>}
          </div>
          {!watch&&!time.ready&&!time.done&&<button className="link new-timer" onClick={()=>edit('new')}><Plus/>新计时</button>}
          {time.done&&<span className="finish-hint"><AlarmClockCheck/>{time.pending?'尚有未确认的时间':'本轮已经记录'}</span>}
        </section>}
      </main>
      <footer className="bottom-bar">
        {!draft?<><button className="today" onClick={()=>setScreen(screen==='stats'?'timer':'stats')} title="查看日、周、月统计">
          <ChartNoAxesColumn/><span>今日已记</span><b>{today?duration(today,true):'0 分钟'}</b>
          <strong>{digital(today)}</strong><ChevronRight/></button>
          {screen!=='settings'&&<button className="manual-add" aria-label="补记时长" title="补记今天的学习时长" onClick={openManual}>
            <Plus/><span>补记<span className="manual-suffix">时长</span></span>
          </button>}</>:
          manual?<span className="rest-hint">{time.active?(watch?'秒表运行中 · ':'倒计时继续 · ')+display:'计入今天的学习统计'}</span>:
          <span className="rest-hint">{watch?'秒表 '+display:draft.kind==='save'?'剩余 '+display:'自定义时长'}</span>}
        <Switch text="悬浮窗" checked={prefs.floating} toggle={visibility}/>
      </footer>
    </section>
    {mini&&<button className="dock" onClick={show}><Logo/>打开 Focus Timer</button>}
    {!bridge&&prefs.floating&&(pip?createPortal(<Capsule {...capsuleProps} inPip/>,pip.document.body):
      <Capsule {...capsuleProps} popOut={requestPip}/>)}
    {!bridge&&!mini&&<nav aria-label="项目链接" className="site-links">
      <a href={windowsURL} target="_blank" rel="noreferrer"><Download/>Windows 版</a>
      <a href={repoURL} target="_blank" rel="noreferrer">GitHub <ExternalLink/></a>
    </nav>}
    {message&&<div className="notice" key={message} role="status">{message}</div>}
  </div>
}
