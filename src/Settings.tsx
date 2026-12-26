import { useRef, useState } from 'react'
import { Check, Download, Upload, MonitorUp, Power, LocateFixed } from 'lucide-react'
import { backup, localDay, mergeBackup, type Model, type Preferences, type Entry } from './engine.ts'
import { bridge, download, palettes, post } from './platform.ts'

export function Switch({text,checked,toggle}:{text:string,checked:boolean,toggle:()=>void}) {
  return <label className="switch-label"><span>{text}</span>
    <input type="checkbox" role="switch" aria-label={text} checked={checked} onChange={toggle}/>
  </label>
}

type Props = {
  data: Model
  preferences: (p:Partial<Preferences>)=>void
  mute: ()=>void
  finish: ()=>void
  popOut?: ()=>void
  tell: (s:string)=>void
  restore: (rows:Entry[])=>void
}
export function Settings({data,preferences,mute,finish,popOut,tell,restore}:Props) {
  const {prefs,entries}=data
  const [importing, setImporting] = useState<Entry[]|null>(null)
  const file=useRef<HTMLInputElement>(null)
  async function choose(source: File) {
    if(source.size>8*1024*1024){tell('备份文件过大，请选择 8 MB 以内的记录');return}
    try {
      const rows=mergeBackup(entries,await source.text())
      if(rows.length===entries.length)tell('所有记录都已存在')
      else setImporting(rows)
    } catch {tell('无法读取，请使用 Focus Timer 导出的 JSON 记录备份')}
  }
  const exportData=()=>download('focus-timer-'+localDay(new Date())+'.json',backup(entries))
  return <section className="settings">
    <div className="setting-row"><b>胶囊颜色</b><span>{palettes[prefs.palette][0]}</span></div>
    <div className="swatches" role="group" aria-label="胶囊颜色">
      {palettes.map(([name,bg,fg],i)=><button key={name} aria-label={name} title={name}
        style={{backgroundColor:bg,color:fg}} aria-pressed={i===prefs.palette}
        onClick={()=>preferences({palette:i})}>{i===prefs.palette&&<Check/>}</button>)}
    </div>
    <div className="option">
      <Switch text="静音" checked={prefs.muted} toggle={mute}/>
      <small>{prefs.muted?'到点只显示确认窗口。':'到点响一声，并显示确认窗口。'}</small>
    </div>
    <div className="option">
      <div className="setting-row"><b>悬浮胶囊</b>
        <button className="small" onClick={()=>{preferences({floating:true,position:null});post('reset-position');tell('已恢复默认位置')}}>
          <LocateFixed/>恢复位置
        </button>
      </div>
      {bridge ? <small>关闭主窗口后在系统托盘继续计时。</small> :
        popOut ? <button className="link pip-setting" onClick={popOut}><MonitorUp/>开启跨应用置顶</button>
        : <small>当前浏览器可使用页面内胶囊，Windows 版支持跨应用置顶。</small>}
    </div>
    <div className="option backups">
      <div className="setting-row"><b>学习记录</b><span>共 {entries.length} 条</span></div>
      <small>仅保存在本机，网页与桌面版可以通过备份互相导入。</small>
      {importing ? <div className="confirm-import">
        <span>将合并 {importing.length-entries.length} 条新记录，已有记录保留。</span>
        <button className="small" onClick={()=>setImporting(null)}>取消</button>
        <button className="small" onClick={()=>{restore(importing);setImporting(null)}}>确认合并</button>
      </div> : <div className="backup-actions">
        <button className="small" onClick={exportData} disabled={!entries.length}><Download/>导出备份</button>
        <button className="small" onClick={()=>file.current?.click()}><Upload/>导入备份</button>
        <input ref={file} type="file" accept=".json,application/json" hidden
          onChange={e=>{const f=e.target.files?.[0];if(f)void choose(f);e.target.value=''}}/>
      </div>}
    </div>
    <button className="primary wide" onClick={finish}>完成</button>
    {bridge&&<button className="quit-link" onClick={()=>post('exit-request')}><Power/>退出 Focus Timer</button>}
  </section>
}
