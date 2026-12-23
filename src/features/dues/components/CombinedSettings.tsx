import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { combinedFrom, formatCurrency, formatPeriod } from '../duesDomain'
import { duesService } from '../duesService'
import type { DuesSnapshot } from '../types'

export function CombinedSettings({demo}: {demo:boolean}) {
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
      setData(snapshot)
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

  return <article className="settings-card settings-dues-card">
    <header><span className="settings-card__icon"><CalendarDays size={20}/></span><div>
      <h2>Kas gabungan 2027</h2>
      <p>Mulai Januari 2027, kas dan sampah menjadi satu iuran. Tunggakan 2026 tetap di arsip.</p>
    </div></header>
    {!data ? <button type="button" className="settings-button settings-button--secondary" disabled={busy || demo} onClick={load}>Buka pengaturan iuran 2027</button> :
    <>
      <p>{active ? 'Aktif sejak periode Januari 2027' : 'Menunggu keputusan rapat 9 Januari 2027. Aktivasi terpisah dari tombol Simpan pengaturan.'}</p>
      <label><span>Tarif gabungan per bulan</span><input type="number" min="1" disabled={active || review} value={amount} onChange={e=>setAmount(e.target.value)}/><small>{valid ? formatCurrency(Number(amount)) : 'Belum ditentukan'}</small></label>
      <strong>Rumah bebas iuran ({ids.length})</strong>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(56px,1fr))',gap:5}}>
        {houses.filter(h=>!active && !review || ids.includes(h.id)).map(h=><button key={h.id} type="button" aria-pressed={ids.includes(h.id)} disabled={active || review}
          className={'settings-button settings-button--'+(ids.includes(h.id)?'primary':'secondary')}
          onClick={()=>setIds(ids.includes(h.id)?ids.filter(id=>id!==h.id):[...ids,h.id])}>{h.houseNumber}</button>)}
      </div>
      {!active && <>
        <details><summary>Pembayaran di muka ({advances.length}) · {formatCurrency(advances.reduce((total,p)=>total+p.amount,0))}</summary>
          {advances.map(p=><p key={p.id}>{houses.find(h=>h.id===p.houseId)?.houseNumber} · {formatPeriod(p.period)} · {data.categories.find(c=>c.id===p.categoryId)?.name} · {formatCurrency(p.amount)}</p>)}
        </details>
        <p>Jika ada selisih yang perlu ditagih atau dikembalikan, tunda aktivasi hingga penyesuaian selesai.</p>
        {review ? <>
          <label style={{display:'flex',alignItems:'start',gap:8}}><input style={{width:20,minHeight:20}} type="checkbox" checked={accepted} disabled={busy || beforeMeeting} onChange={e=>setAccepted(e.target.checked)}/>
            Rapat menyetujui tarif, daftar pembebasan, dan seluruh pembayaran di muka dianggap lunas sesuai nominal lama. Aktivasi ini hanya sekali.</label>
          <button type="button" disabled={busy || beforeMeeting || !accepted} className="settings-button settings-button--primary" onClick={confirm}>Aktifkan iuran gabungan</button>
          <button type="button" disabled={busy} onClick={()=>{setReview(false);setAccepted(false)}}>Kembali</button>
        </> : <button type="button" disabled={!valid} className="settings-button settings-button--secondary" onClick={()=>setReview(true)}>Tinjau keputusan rapat</button>}
        <small>Isian sementara hilang jika halaman ditutup sebelum aktivasi.</small>
      </>}
    </>}
    {error && <p role="alert">{error}</p>}
  </article>
}
