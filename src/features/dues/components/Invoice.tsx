import { CheckCircle2, Download, X, MessageCircle } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import type { Receipt } from '../receipt'
import './invoice.css'

function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.download = file.name
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export function Invoice({item, onClose, demo=false}: {item:Receipt; onClose:()=>void; demo?:boolean}) {
  const dialog = useModalAccessibility<HTMLDivElement>({onClose})
  const [file,setFile] = useState<File>()
  const [notice,setNotice] = useState('')
  useEffect(()=>{
    let active = true
    async function prepare() {
      const {receiptPdf} = await import('../receiptPdf')
      const response = await fetch('/icons/pwa-192.png')
      if (!response.ok) throw new Error('Logo tidak tersedia')
      return receiptPdf(item, await response.arrayBuffer(), demo)
    }
    prepare().then(pdf=>{if(active) setFile(pdf)}).catch(()=>{
      if(active) setNotice('PDF gagal dibuat. Tutup invoice lalu coba lagi.')
    })
    return ()=>{active=false}
  },[item,demo])

  const supportsFiles = file && typeof navigator.share === 'function' && navigator.canShare?.({files:[file]})
  async function share() {
    if (!file || !item.to) return
    if (demo) {
      setNotice('Simulasi lokal. Tidak ada pesan yang dikirim.\n\n'+item.message)
      return
    }
    if (supportsFiles) {
      try {
        await navigator.share({files:[file]})
        return
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
      }
    }
    window.open('https://wa.me/'+item.to+'?text='+encodeURIComponent(item.message),'_blank','noopener,noreferrer')
    download(file)
    setNotice('Lampirkan '+file.name+' dari folder Unduhan ke chat WhatsApp sebelum mengirim.')
  }

  return createPortal(<div className="kas-overlay">
    <div className="kas-view" role="dialog" aria-modal="true" aria-label="Bukti pembayaran kas" ref={dialog}>
      <div className="kas-tools">
        <strong>{demo ? 'Pratinjau lokal' : 'Kirim invoice'}</strong>
        <button disabled={!file} onClick={()=>file && download(file)}><Download size={16}/>Unduh invoice</button>
        <button disabled={!file || !item.to} onClick={share}><MessageCircle size={16}/>Kirim pesan WA</button>
        <button aria-label="Tutup invoice" onClick={onClose}><X size={18}/></button>
      </div>
      <article className="kas-paper">
        <header>
          <div><img src="/brand/d-connect-icon.webp" alt="" width="52" height="52"/><div><strong>D-Connect</strong><small>Nirwana Residence · Blok D</small></div></div>
          <aside>INVOICE<small>{item.ref}</small></aside>
        </header>
        <div className="kas-hero"><span><CheckCircle2 size={16}/> Lunas</span>
          <h1>Bukti pembayaran kas</h1>
          <p>Terima kasih sudah membayar iuran kas warga Blok D.<br/>Pembayaran Anda telah diterima oleh pengurus Blok D.</p>
        </div>
        <dl>
          <div><dt>Rumah</dt><dd>{item.house}</dd></div>
          <div><dt>Tanggal pembayaran</dt><dd>{item.paid}</dd></div>
          <div><dt>Metode</dt><dd>{item.method}</dd></div>
        </dl>
        <table><thead><tr><th>Keterangan</th><th>Jumlah</th></tr></thead>
          <tbody><tr><td>Iuran Kas Warga<small>{item.period}</small></td><td>{item.amount}</td></tr></tbody>
          <tfoot><tr><td>Total dibayar</td><td>{item.amount}</td></tr></tfoot>
        </table>
        <footer><b>Pengurus Blok D</b><span>{demo ? 'Contoh lokal · Bukan bukti transaksi nyata' : 'Bukti elektronik · Simpan untuk arsip Anda'}</span></footer>
      </article>
      <div className="kas-wa" role="status">
        {notice || (!item.to ? 'Nomor WhatsApp belum tersedia atau tidak valid. Perbarui profil warga terlebih dahulu.'
          : !file ? 'Menyiapkan PDF…'
          : demo ? 'Mode lokal · WhatsApp disimulasikan untuk nomor profil berakhiran '+item.to.slice(-4)+'.'
          : supportsFiles ? 'Pilih WhatsApp lalu kontak +'+item.to+' di menu berbagi untuk mengirim PDF.'
          : 'Chat +'+item.to+' akan dibuka dan PDF diunduh. Lampirkan PDF secara manual sebelum mengirim.')}
      </div>
    </div>
  </div>, document.body)
}
