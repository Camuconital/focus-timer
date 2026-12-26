import { useState, type FormEvent } from 'react'
import { Check, Play } from 'lucide-react'
import { cleanTopic, duration, hms, MAX_TOPIC, nextTopics, pad, validDuration, type Model } from './engine.ts'

export type Draft = {
  kind: 'save'|'new', available: number, resume: boolean,
  newAfter: boolean, finished: boolean, proposed: number, id: string,
}

type Props = {
  draft: Draft, data: Model, onCancel: () => void, onDiscard: () => void,
  onSubmit: (name: string, amount: number) => void,
}
export const presets = [1500,2700,3600,7200,10800]

export function Presets({ seconds, change }: { seconds: number, change: (n: number)=>void }) {
  return <div className="chips presets" role="group" aria-label="快捷时长">
    {presets.map(s=><button type="button" key={s} aria-pressed={s===seconds} onClick={()=>change(s)}>
      {s<3600 ? s/60+' 分' : s/3600+' 小时'}
    </button>)}
  </div>
}

export function Editor({draft,data,onCancel,onDiscard,onSubmit}:Props) {
  const saving=draft.kind==='save'
  const [topic,setTopic]=useState(data.clock.topic)
  const [values,setValues]=useState(hms(draft.proposed).map(pad))
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)
  const units=['时','分','秒']
  const [h,m,s]=values.map(Number)
  const total=h*3600+m*60+s
  function submit(e:FormEvent) {
    e.preventDefault()
    if(!cleanTopic(topic)) return setError('请填写学习内容')
    if(values.some((v,i)=>!/^\d{1,2}$/.test(v)||Number(v)>(i===0?99:59)))return setError('小时可填 0–99，分钟和秒可填 0–59')
    if(!validDuration(total))return setError('请至少设置 1 秒')
    if(saving && total>draft.available)return setError('本段最多可记录 '+duration(draft.available,true))
    onSubmit(cleanTopic(topic),total)
  }
  return <form className="editor" onSubmit={submit} onInput={()=>{setError('');setConfirm(false)}}>
    {saving && <div className="save-message">
      {draft.newAfter?'开始新一轮前，先处理尚未记录的时间。':draft.finished?'时间到，确认这段学习记录。':'已暂停，确认后可以继续剩余计时。'}
      <span>可记录 {duration(draft.available,true)}</span>
    </div>}
    <label className="label" htmlFor="entry-topic">学习内容</label>
    <input id="entry-topic" type="text" maxLength={MAX_TOPIC} value={topic}
      autoComplete="off" placeholder="输入科目或任务" onFocus={e=>e.target.select()} onChange={e=>setTopic(e.target.value)}/>
    <div className="chips subjects">
      {nextTopics(data).map(text=><button type="button" key={text} aria-pressed={topic===text}
        onClick={()=>{setTopic(text);setError('');setConfirm(false)}}>{text}</button>)}
    </div>
    <div className="label" id="time-label">{saving?'实际学习时长':'倒计时时长'}</div>
    <div className="time-fields" role="group" aria-labelledby="time-label">
      {units.map((unit,i)=><label key={unit}>
        <input aria-label={['小时','分钟','秒'][i]} type="text" inputMode="numeric" maxLength={2}
          value={values[i]} autoComplete="off"
          onFocus={e=>e.target.select()} onBlur={()=>setValues(old=>old.map((v,j)=>i===j?pad(Number(v)||0):v))}
          onChange={e=>{
            const text=e.target.value.replace(/[^0-9]/g,'').slice(0,2)
            setValues(old=>old.map((v,j)=>i===j?text:v))
          }}/>
        {unit}
      </label>)}
    </div>
    {!saving&&<Presets seconds={total} change={n=>{setValues(hms(n).map(pad));setError('')}}/>}
    {error&&<div role="alert" className="error">{error}</div>}
    <div className="edit-actions">
      <button type="button" className="secondary" onClick={onCancel}>取消</button>
      <button type="submit" className="primary">{saving?<Check/>:<Play fill="currentColor"/>}
        {saving ? draft.newAfter?'保存并新建':'确认保存' : '开始计时'}
      </button>
    </div>
    {draft.newAfter&&<button type="button" className="skip" onClick={()=>confirm?onDiscard():setConfirm(true)}>
      {confirm?'确认放弃这段时间':'不记录本段，直接新建'}
    </button>}
  </form>
}
