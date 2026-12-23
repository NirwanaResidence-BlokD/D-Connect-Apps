import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Wallet, Trash2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { formatPeriod, currentPeriod } from '../duesDomain'
import type { DuesCategory } from '../types'
import './filters.css'

function Picker({ label, caption, icon, children }: { label: string; caption: string; icon: ReactNode; children: (close: () => void) => ReactNode }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const triggerId = useId()
  function close() {
    setOpen(false)
    document.getElementById(triggerId)?.focus()
  }
  return <div className="kas-picker" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onKeyDown={e => {
      if (e.key === 'Escape') close()
      if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key)) return
      e.preventDefault()
      const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-pick]'))
      if (!open) return setOpen(true)
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const step = buttons.length === 12 && ['ArrowDown','ArrowUp'].includes(e.key) ? 3 : 1
      buttons[index < 0 ? 0 : (index + (['ArrowUp','ArrowLeft'].includes(e.key) ? -step : step) + buttons.length) % buttons.length]?.focus()
    }}>
    <span>{label}</span>
    <button id={triggerId} type="button" aria-label={label} aria-haspopup="dialog" aria-controls={open ? id : undefined} aria-expanded={open} onClick={() => setOpen(!open)}>{icon}{caption}<ChevronDown size={16}/></button>
    {open && <div id={id} role="dialog" aria-label={label} onMouseDown={e => e.preventDefault()}>{children(close)}</div>}
  </div>
}

export function DuesFilters({period, category, categories, change}: {
  period: string; category: DuesCategory; categories: DuesCategory[]; change: (period: string, id: string) => void
}) {
  return <>
    <Picker label="Periode iuran" caption={formatPeriod(period)} icon={<CalendarDays size={17}/>}>
      {close => <Months period={period} select={date => { change(date, category.id); close() }}/>}
    </Picker>
    <Picker label="Jenis iuran" caption={category.name} icon={<Wallet size={17}/>}>
      {close => categories.map(item => <button type="button" key={item.id} data-pick="" aria-pressed={category.id === item.id}
        onClick={() => {change(period, item.id); close()}}>
        {item.type === 'monthly_cash' ? <Wallet size={17}/> : <Trash2 size={17}/>}{item.name}{category.id === item.id && <Check size={17}/>}
      </button>)}
    </Picker>
  </>
}

function Months({period, select}: {period:string; select:(value:string)=>void}) {
  const [year,setYear] = useState(Number(period.slice(0,4)))
  return <>
    <div className="kas-year">
      <button type="button" aria-label="Tahun sebelumnya" disabled={year<=1000} onClick={()=>setYear(year-1)}><ChevronLeft size={18}/></button>
      {year}
      <button type="button" aria-label="Tahun berikutnya" disabled={year>=9999} onClick={()=>setYear(year+1)}><ChevronRight size={18}/></button>
    </div>
    <div className="kas-months">{Array.from({length:12},(_,i)=>{
      const value = year+'-'+String(i+1).padStart(2,'0')+'-01'
      return <button type="button" data-pick="" key={value} aria-label={formatPeriod(value)} aria-pressed={value===period} onClick={()=>select(value)}>{formatPeriod(value).slice(0,3)}</button>
    })}</div>
    <button type="button" onClick={()=>select(currentPeriod())}>Bulan ini</button>
  </>
}
