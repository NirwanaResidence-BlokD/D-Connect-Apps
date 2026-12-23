import { useState } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronUp, Clock3 } from 'lucide-react'
import { combinedFrom, formatCurrency, formatPeriod } from '../duesDomain'
import { duesService } from '../duesService'
import type { DuesSnapshot } from '../types'

export function CombinedSettings({demo}: {demo:boolean}) {
  const [open,setOpen] = useState(false)
  const [data,setData] = useState<DuesSnapshot>()
  const [amount,setAmount] = useState('')
  const [ids,setIds] = useState<string[]>([])
  const [busy,setBusy] = useState(false)
  const [accepted,setAccepted] = useState(false)
  const [error,setError] = useState('')
  const [review,setReview] = useState(false)
  const active = !!data?.combinedExemptIds
  const houses = data?.houses.filter(h=>h.status!=='inactive') ?? []
  const advances = data?.payments.filter(p=>p.period>=combinedFrom) ?? []
  const beforeMeeting = new Date() < new Date('2027-01-09T00:00:00+07:00')
  const valid = Number.isSafeInteger(Number(amount)) && Number(amount)>0 && Number(amount)<=999999999999

  async function load() {
    setBusy(true)
    setError('')
    try {
      const snapshot = await duesService.loadSnapshot()
      setIds(snapshot.combinedExemptIds ?? [])
      const cash = snapshot.categories.find(c=>c.type==='monthly_cash')
      const rate = snapshot.rates.find(r=>r.categoryId===cash?.id && r.period===combinedFrom)
      setAmount(rate ? String(rate.amount) : '')
      setData(snapshot); setOpen(true)
    } catch { setError('Data iuran gagal dimuat.') }
    finally { setBusy(false) }
  }

  async function confirm() {
    if (!review || demo || beforeMeeting || !accepted || !valid || !data || active || busy) return
    setBusy(true)
    try {
      await duesService.startCombined!(Number(amount),ids)
      setData({...data,combinedExemptIds:ids})
      setReview(false)
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Aktivasi gagal.') }
    finally { setBusy(false) }
  }

  const selected = houses.filter(h=>ids.includes(h.id))
  const total = advances.reduce((sum,p)=>sum+p.amount,0)
  return <article className="settings-card combined-settings">
    <header>
      <span className="settings-card__icon"><CalendarDays size={20}/></span>
      <div>
        <h2>Kas gabungan 2027</h2>
        <p>Mulai Januari 2027, kas dan sampah menjadi satu iuran. Tunggakan 2026 tetap di arsip.</p>
      </div>
      <button type="button" className="settings-button settings-button--soft" disabled={busy || demo}
        aria-expanded={open} onClick={()=>data ? setOpen(!open) : void load()}>
        {busy && !data ? 'Memuat…' : open ? 'Tutup pengaturan' : 'Pengaturan iuran'}
        {open ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
      </button>
    </header>
    {open && data && <>
      <div className="combined-body">
        <section>
          <div className="combined-status" data-active={active}>
            {active ? <Check size={16}/> : <Clock3 size={16}/>}
            {active ? 'Aktif sejak Januari 2027' : 'Menunggu rapat · 9 Jan 2027'}
          </div>
          <label className="combined-amount">Tarif gabungan per bulan
            <span>Rp<input type="number" min="1" placeholder="Belum ditentukan" disabled={active || review}
              value={amount} onChange={e=>setAmount(e.target.value)}/></span>
          </label>
          {valid && <small>{formatCurrency(Number(amount))} per rumah</small>}
          {!active && <details>
            <summary>{advances.length} pembayaran di muka <b>{formatCurrency(total)}</b></summary>
            {advances.map(p=><div className="combined-advance" key={p.id}>
              <span>{houses.find(h=>h.id===p.houseId)?.houseNumber} · {formatPeriod(p.period)}
                <small>{data.categories.find(c=>c.id===p.categoryId)?.name}</small></span>
              <b>{formatCurrency(p.amount)}</b>
            </div>)}
            <p>Jika ada selisih yang perlu ditagih atau dikembalikan, selesaikan sebelum aktivasi.</p>
          </details>}
        </section>
        <section aria-label="Rumah bebas iuran">
          <div className="combined-title"><h3>Rumah bebas iuran</h3><span>{ids.length} dipilih</span></div>
          {!active && !review && <p>Pilih nomor rumah yang dibebaskan. Klik lagi untuk membatalkan.</p>}
          <div className="combined-houses">
            {(active || review ? selected : houses).map(h=><button key={h.id} type="button" aria-pressed={ids.includes(h.id)} disabled={active || review}
              onClick={()=>setIds(ids.includes(h.id)?ids.filter(id=>id!==h.id):[...ids,h.id])}>
              {ids.includes(h.id) && <Check size={13} strokeWidth={3}/>}{h.houseNumber}
            </button>)}
          </div>
          {(active || review) && !ids.length && <p>Tidak ada rumah yang dibebaskan.</p>}
        </section>
      </div>
      {!active && <footer>
        {review ? <>
          <label className="combined-confirm"><input type="checkbox" checked={accepted} disabled={busy || beforeMeeting} onChange={e=>setAccepted(e.target.checked)}/>
            Rapat menyetujui tarif, daftar pembebasan, dan pembayaran di muka dianggap lunas sesuai nominal lama. Aktivasi hanya sekali.</label>
          <button type="button" className="settings-button settings-button--ghost" disabled={busy} onClick={()=>{setReview(false);setAccepted(false)}}>Kembali</button>
          <button type="button" disabled={busy || beforeMeeting || !accepted} className="settings-button settings-button--primary" onClick={confirm}>Aktifkan iuran gabungan</button>
        </> : <>
          <p>Isian ini terpisah dari pengaturan lain. Perubahan belum tersimpan sampai diaktifkan.</p>
          <button type="button" disabled={!valid} className="settings-button settings-button--primary" onClick={()=>setReview(true)}>Tinjau keputusan rapat</button>
        </>}
      </footer>}
    </>}
    {error && <p role="alert">{error}</p>}
  </article>
}
