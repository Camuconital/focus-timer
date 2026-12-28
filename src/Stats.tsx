import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, BookOpen, Undo2, Trash2 } from 'lucide-react'
import { duration, localDay, periodBounds, summary, type Entry, type Period } from './engine.ts'

const colors=['#4389ef','#2daf8f','#a48aea','#e2a052','#cf7893','#638197']
const periods: [Period,string][]=[['day','日'],['week','周'],['month','月']]
const names={ day:'今天',week:'本周',month:'本月' }

export function Stats({entries, now, remove}: {entries: Entry[], now:number, remove:(id:string)=>void}) {
  const [period,setPeriod]=useState<Period>('day'), [offset,setOffset]=useState(0)
  const [limit,setLimit]=useState(6)
  const [deleting,setDeleting]=useState<string|null>(null)
  const today=localDay(new Date(now))
  const {sum,groups,rows,label}=useMemo(()=>summary(entries,period,offset,now),[entries,period,offset,today])
  const first=entries.reduce((d,e)=>e.day<d?e.day:d,today)
  const earliest=first>=periodBounds(period,offset,now).a
  function change(p: Period, delta: number) {setOffset(delta); setPeriod(p);setDeleting(null);setLimit(6)}
  return <section className="stats">
    <div className="segments" role="group" aria-label="统计周期">
      {periods.map(([p,label])=><button key={p} aria-pressed={period===p} onClick={()=>change(p,0)}>{label}</button>)}
    </div>
    <div className="range">
      <button className="icon" aria-label="上一时段" disabled={earliest} onClick={()=>change(period,offset-1)}><ChevronLeft/></button>
      <button onClick={()=>change(period,0)} aria-label={'回到'+names[period]}>
        {offset===0 ? names[period]+' · '+label : <><Undo2/>{label}</>}
      </button>
      <button className="icon" aria-label="下一时段" disabled={!offset} onClick={()=>change(period,offset+1)}><ChevronRight/></button>
    </div>
    {sum===0 ? <div className="empty"><BookOpen/><b>这段时间还没有记录</b><span>确认保存后，学习时长会显示在这里。</span></div> : <>
      <div className="sum">{duration(sum,true)}</div>
      <div className="breakdown" aria-hidden="true">{groups.map(([name,s],i)=>
        <span key={name} style={{flex:s,backgroundColor:colors[i%colors.length]}}/>)}</div>
      <ul className="groups">{groups.map(([name,s],i)=>
        <li key={name}><i style={{backgroundColor:colors[i%colors.length]}}/><span>{name}</span><strong>{duration(s,true)}</strong></li>)}</ul>
      <details className="history"><summary>学习记录 · {rows.length} 条 <ChevronDown/></summary>
        {rows.slice(0,limit).map(row=><div className="history-row" key={row.id}>
          <div><b>{row.topic}</b>{row.manual&&<span className="manual-tag">补记</span>}
            <small>{row.day.slice(5).replace('-','/')} {new Date(row.savedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}</small></div>
          {deleting===row.id ? <><button className="small" onClick={()=>setDeleting(null)}>取消</button>
            <button className="small danger" onClick={()=>{remove(row.id);setDeleting(null)}}>确认删除</button></>
            : <><span>{duration(row.seconds,true)}</span>
              <button className="icon" aria-label={'删除'+row.topic+'记录'} onClick={()=>setDeleting(row.id)}><Trash2/></button></>}
        </div>)}
        {rows.length>limit&&<button className="link" onClick={()=>setLimit(limit+10)}>查看更多</button>}
      </details>
    </>}
  </section>
}
