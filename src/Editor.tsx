import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, Play } from 'lucide-react'
import { cleanTopic, duration, hms, MAX_TOPIC, nextTopics, pad, type Model } from './engine.ts'

export type Draft = {
  kind: 'save'|'new'|'topic'|'manual', available: number, resume: boolean,
  newAfter: boolean, finished: boolean, proposed: number, id: string,
}

type Props = {
  draft: Draft, data: Model, today: number, onCancel: () => void, onDiscard: () => void,
  onSubmit: (name: string, amount: number) => void,
}
export const presets = [1500,2700,3600,7200,10800]
const manualPresets = [900,1800,2700,3600,5400]

export function Presets({ seconds, change, manual }: { seconds: number, change: (n: number)=>void, manual?: boolean }) {
  return <div className={'chips presets'+(manual?' manual-presets':'')} role="group" aria-label="快捷时长">
    {(manual?manualPresets:presets).map(s=><button type="button" key={s} aria-pressed={s===seconds} onClick={()=>change(s)}>
      {s%3600 ? s/60+' 分' : s/3600+' 小时'}
    </button>)}
  </div>
}

export function Editor({draft,data,today,onCancel,onDiscard,onSubmit}:Props) {
  const saving=draft.kind==='save'
  const manual=draft.kind==='manual'
  const topicOnly=draft.kind==='topic'
  const [topic,setTopic]=useState(data.clock.topic)
  const [values,setValues]=useState(hms(draft.proposed).map(pad))
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)
  const units=['时','分','秒']
  const [h,m,s]=values.map(Number)
  const total=h*3600+m*60+s
  const hourDigits=Math.max(2,String(Math.floor(draft.available/3600)).length)
  const validFields=values.every((v,i)=>/^\d+$/.test(v)&&v.length<=(i===0?hourDigits:2))&&m<=59&&s<=59
  function submit(e:FormEvent) {
    e.preventDefault()
    if(!cleanTopic(topic)) return setError('请填写学习内容')
    if(topicOnly)return onSubmit(cleanTopic(topic),0)
    if(!validFields)return setError('请填写有效时长，分钟和秒可填 0–59')
    if(total<1)return setError('请至少设置 1 秒')
    if(saving && total>draft.available)return setError('本段最多可记录 '+duration(draft.available,true))
    onSubmit(cleanTopic(topic),total)
  }
  return <form className="editor" onSubmit={submit} onInput={()=>{setError('');setConfirm(false)}}>
    {manual&&draft.finished&&<div className="save-message" role="status">倒计时已结束，完成补记或取消后可确认本轮计时。</div>}
    {saving && <div className="save-message">
      {data.clock.mode==='stopwatch'?'秒表已暂停，保存后可以继续或重置。':
        draft.newAfter?'开始新一轮前，先处理尚未记录的时间。':draft.finished?'时间到，确认这段学习记录。':'已暂停，确认后可以继续剩余计时。'}
      <span>可记录 {duration(draft.available,true)}</span>
    </div>}
    <label className="label" htmlFor="entry-topic">学习内容</label>
    <input id="entry-topic" type="text" maxLength={MAX_TOPIC} value={topic}
      autoComplete="off" placeholder="输入科目或任务" onFocus={e=>e.target.select()} onChange={e=>setTopic(e.target.value)}/>
    <div className="chips subjects">
      {nextTopics(data).map(text=><button type="button" key={text} aria-pressed={topic===text}
        onClick={()=>{setTopic(text);setError('');setConfirm(false)}}>{text}</button>)}
    </div>
    {!topicOnly&&<>
    <div className="label" id="time-label">{manual?'补记时长':saving?'实际学习时长':'倒计时时长'}</div>
    <div className="time-fields" role="group" aria-labelledby="time-label">
      {units.map((unit,i)=><label key={unit}>
        <input aria-label={['小时','分钟','秒'][i]} type="text" inputMode="numeric" maxLength={i===0?hourDigits:2}
          value={values[i]} autoComplete="off"
          onFocus={e=>e.target.select()} onBlur={()=>setValues(old=>old.map((v,j)=>i===j?pad(Number(v)||0):v))}
          onChange={e=>{
            const text=e.target.value.replace(/[^0-9]/g,'').slice(0,e.target.maxLength)
            setValues(old=>old.map((v,j)=>i===j?text:v))
          }}/>
        {unit}
      </label>)}
    </div>
    {!saving&&<Presets manual={manual} seconds={total} change={n=>{setValues(hms(n).map(pad));setError('')}}/>}
    {manual&&<div className="manual-total" aria-live="polite">
      <span>今日已记 <b>{today?duration(today,true):'0 分钟'}</b></span>
      <ArrowRight aria-hidden="true"/>
      <span>补记后 <b>{validFields&&total?duration(today+total,true):'—'}</b></span>
    </div>}
    </>}
    {error&&<div role="alert" className="error">{error}</div>}
    <div className="edit-actions">
      <button type="button" className="secondary" onClick={onCancel}>取消</button>
      <button type="submit" className="primary">{draft.kind==='new'?<Play fill="currentColor"/>:<Check/>}
        {manual?'记入今天':topicOnly?'确定':saving ? draft.newAfter?'保存并新建':'确认保存' : '开始计时'}
      </button>
    </div>
    {draft.newAfter&&<button type="button" className="skip" onClick={()=>confirm?onDiscard():setConfirm(true)}>
      {confirm?'确认放弃这段时间':'不记录本段，直接新建'}
    </button>}
  </form>
}
