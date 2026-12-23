import { CombinedSettings } from '../dues/components/CombinedSettings'
import { CustomSelect } from '../../components/form/CustomSelect'
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Image,
  Landmark,
  MapPinned,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Share2,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatRupiah } from '../../lib/utils'
import { useAuth } from '../auth/AuthProvider'
import { mediaService } from '../media/mediaService'
import { SettingsConfirmDialog } from './components/SettingsConfirmDialog'
import { systemSettingsDemoService } from './settingsDemoService'
import { validateSystemSettings } from './settingsDomain'
import { systemSettingsService } from './settingsService'
import type { MediaChoice, OfficialContact, SystemSettingsDataService, SystemSettingsValue } from './types'
import { useSystemSettings } from './useSettingsCms'
import './settings-cms.css'

function cloneSettings(value: SystemSettingsValue) {
  return structuredClone(value)
}

function nullableNumber(value: string) {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function SystemSettingsPage({ service }: { service?: SystemSettingsDataService }) {
  const { can, isDemo, isSuperadmin } = useAuth()
  const activeService = service ?? (isDemo ? systemSettingsDemoService : systemSettingsService)
  const { snapshot, loading, saving, error, notice, reload, save, clearNotice } = useSystemSettings(activeService)
  const [editor, setEditor] = useState<SystemSettingsValue | null>(null)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [contacts, setContacts] = useState<OfficialContact[]>([])
  const [contactError, setContactError] = useState<string | null>(null)
  const [qrisUploading, setQrisUploading] = useState(false)
  const [extraMediaChoices, setExtraMediaChoices] = useState<MediaChoice[]>([])
  const canManage = can('settings.manage')
  const canManagePayment = isDemo || isSuperadmin
  const canManageDues = canManagePayment && can('dues.manage')
  const canManageMaintenance = isDemo || isSuperadmin
  const systemMediaChoices = [
    ...(snapshot?.mediaChoices.filter((media) => media.storageBucket === 'dconnect-system') ?? []),
    ...extraMediaChoices,
  ].filter((media, index, all) => all.findIndex((candidate) => candidate.id === media.id) === index)

  useEffect(() => {
    if (!snapshot) return
    const timer = window.setTimeout(() => setEditor(cloneSettings(snapshot.settings)), 0)
    return () => window.clearTimeout(timer)
  }, [snapshot])

  useEffect(() => {
    let active = true
    if (!isSuperadmin || !activeService.listOfficialContacts) {
      const timer = window.setTimeout(() => setContacts(snapshot?.settings.officialContacts ?? []), 0)
      return () => { active = false; window.clearTimeout(timer) }
    }
    void activeService.listOfficialContacts()
      .then((value) => { if (active) setContacts(value) })
      .catch((loadError: unknown) => { if (active) setContactError(loadError instanceof Error ? loadError.message : 'Nomor pengurus gagal dimuat.') })
    return () => { active = false }
  }, [activeService, isSuperadmin, snapshot])

  const requestSave = () => {
    if (!editor) return
    const errors = validateSystemSettings(editor)
    if (isSuperadmin && activeService.saveOfficialContacts) {
      contacts.forEach((contact, index) => {
        if (!/^[a-z][a-z0-9_]*$/.test(contact.roleKey.trim())) errors.push(`Peran kontak nomor ${index + 1} harus berupa huruf kecil tanpa spasi.`)
        if (contact.label.trim().length < 2) errors.push(`Nama tampilan kontak nomor ${index + 1} wajib diisi.`)
        if (!/^\+?[0-9]{8,15}$/.test(contact.phone.replace(/[^0-9+]/g, ''))) errors.push(`Nomor WhatsApp kontak nomor ${index + 1} harus berisi 8 sampai 15 angka.`)
      })
    }
    setValidationErrors(errors)
    if (!errors.length) setConfirming(true)
  }

  const confirmSave = async () => {
    if (!editor) return
    if (!await save(editor)) return
    if (isSuperadmin && activeService.saveOfficialContacts) {
      try {
        await activeService.saveOfficialContacts(contacts)
        setContactError(null)
      } catch (saveError: unknown) {
        setContactError(saveError instanceof Error ? saveError.message : 'Nomor pengurus gagal disimpan.')
        return
      }
    }
    setConfirming(false)
  }

  const uploadQris = async (file: File) => {
    if (!isSuperadmin || qrisUploading) return
    setQrisUploading(true)
    setContactError(null)
    try {
      const [asset] = await mediaService.uploadFiles([file], {
        bucket: 'dconnect-system',
        sourceModule: 'settings',
        caption: 'QRIS pembayaran D-Connect',
        altText: 'QRIS pembayaran D-Connect',
        isPublic: true,
      })
      if (!asset) throw new Error('Upload QRIS tidak menghasilkan aset.')
      setExtraMediaChoices((current) => [...current, {
        id: asset.id,
        storageBucket: asset.storageBucket,
        storagePath: asset.storagePath,
        caption: asset.caption ?? asset.originalFilename ?? 'QRIS pembayaran D-Connect',
        altText: asset.altText ?? 'QRIS pembayaran D-Connect',
        mimeType: asset.mimeType,
      }])
      setEditor((current) => current ? { ...current, defaultQrisMediaId: asset.id } : current)
    } catch (uploadError: unknown) {
      setContactError(uploadError instanceof Error ? uploadError.message : 'Gambar QRIS gagal diunggah.')
    } finally {
      setQrisUploading(false)
    }
  }

  if (loading) return <section aria-label="Memuat Pengaturan Sistem" className="settings-page settings-page--loading"><div /><div /><div /></section>
  if (!snapshot || !editor) return <section className="settings-page"><div className="settings-empty settings-empty--error"><AlertCircle size={34} /><h2>Pengaturan sistem belum dapat dimuat</h2><p>{error ?? 'Konfigurasi sistem belum tersedia.'}</p><button className="settings-button settings-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></div></section>

  return (
    <section className="settings-page">
      <header className="settings-page__heading">
        <div><span>Konfigurasi global</span><h1>Pengaturan Sistem</h1><p>Kelola identitas, lokasi, pembayaran, iuran, footer, dan status website publik.</p></div>
        <button className="settings-button settings-button--primary" disabled={!canManage || saving} onClick={requestSave} type="button"><Save size={17} /> Simpan pengaturan</button>
      </header>

      {notice ? <div className="settings-alert settings-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="settings-alert settings-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang pengaturan sistem" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}
      {contactError ? <div className="settings-alert settings-alert--error" role="alert"><AlertCircle size={18} /><span>{contactError}</span><button aria-label="Tutup pesan kesalahan" onClick={() => setContactError(null)} type="button"><X size={16} /></button></div> : null}
      {validationErrors.length ? <div className="settings-validation" role="alert"><strong>Periksa kembali pengaturan:</strong><ul>{validationErrors.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}

      <div className="settings-system-grid">
        <div className="settings-system-main">
          <article className="settings-card">
            <header><span className="settings-card__icon"><Building2 size={20} /></span><div><h2>Identitas Sistem</h2><p>Nama dan identitas resmi yang digunakan di area publik.</p></div></header>
            <div className="settings-form-grid settings-form-grid--two">
              <label><span>Nama sistem *</span><input maxLength={100} onChange={(event) => setEditor({ ...editor, systemName: event.target.value })} value={editor.systemName} /></label>
              <label><span>Tagline *</span><input maxLength={180} onChange={(event) => setEditor({ ...editor, tagline: event.target.value })} value={editor.tagline} /></label>
              <label className="settings-field--wide"><span>Logo dari Galeri Media</span><CustomSelect disabled={!canManage} onChange={(event) => setEditor({ ...editor, logoMediaId: event.target.value || null })} value={editor.logoMediaId ?? ''}><option value="">Gunakan logo bawaan aplikasi</option>{systemMediaChoices.map((media) => <option key={media.id} value={media.id}>{media.caption}</option>)}</CustomSelect><small>Hanya gambar publik aktif dari aset sistem yang tersedia.</small></label>
            </div>
          </article>

          <article className="settings-card">
            <header><span className="settings-card__icon"><MapPinned size={20} /></span><div><h2>Alamat & Peta</h2><p>Peta baru dimuat saat pengunjung mendekati bagian lokasi agar halaman tetap ringan.</p></div></header>
            <div className="settings-form-grid settings-form-grid--two">
              <label className="settings-field--wide"><span>Alamat *</span><textarea maxLength={500} onChange={(event) => setEditor({ ...editor, address: event.target.value })} rows={3} value={editor.address} /></label>
              <label><span>Label lokasi</span><input onChange={(event) => setEditor({ ...editor, map: { ...editor.map, label: event.target.value } })} value={editor.map.label} /></label>
              <label><span>Link Google Maps</span><input onChange={(event) => setEditor({ ...editor, map: { ...editor.map, externalUrl: event.target.value } })} placeholder="https://maps.google.com/..." value={editor.map.externalUrl} /></label>
              <label className="settings-field--wide"><span>Link tampilan peta</span><input onChange={(event) => setEditor({ ...editor, map: { ...editor.map, embedUrl: event.target.value } })} placeholder="https://www.google.com/maps/embed?..." value={editor.map.embedUrl} /></label>
              <label><span>Koordinat lintang</span><input inputMode="decimal" onChange={(event) => setEditor({ ...editor, map: { ...editor.map, latitude: nullableNumber(event.target.value) } })} value={editor.map.latitude ?? ''} /></label>
              <label><span>Koordinat bujur</span><input inputMode="decimal" onChange={(event) => setEditor({ ...editor, map: { ...editor.map, longitude: nullableNumber(event.target.value) } })} value={editor.map.longitude ?? ''} /></label>
            </div>
          </article>

          <article className="settings-card">
            <header><span className="settings-card__icon"><CreditCard size={20} /></span><div><h2>Metode Pembayaran Bawaan</h2><p>Dipakai Dana Kegiatan saat tidak memiliki pengaturan khusus.</p></div></header>
            <div className="settings-payment-groups">
              <section><h3><Image size={18} /> QRIS</h3><label><span>Gambar QRIS publik</span><CustomSelect disabled={!canManagePayment} onChange={(event) => setEditor({ ...editor, defaultQrisMediaId: event.target.value || null })} value={editor.defaultQrisMediaId ?? ''}><option value="">Belum dikonfigurasi</option>{systemMediaChoices.map((media) => <option key={media.id} value={media.id}>{media.caption}</option>)}</CustomSelect><div className="settings-upload-row"><input accept="image/*" disabled={!canManagePayment || qrisUploading} hidden id="qris-image-upload" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadQris(file); event.currentTarget.value = '' }} type="file" /><label className="settings-button settings-button--soft" htmlFor="qris-image-upload" aria-disabled={!canManagePayment || qrisUploading}><Image size={16} /> {qrisUploading ? 'Mengunggah...' : 'Upload gambar QRIS'}</label></div><small>Upload sebagai "Aset sistem (logo / QRIS)" melalui Galeri Media, atau gunakan tombol upload di atas. Setelah itu pilih dan simpan pengaturan.</small></label></section>
              <section><h3><Banknote size={18} /> DANA</h3><div className="settings-form-grid settings-form-grid--two"><label><span>Nomor DANA</span><input disabled={!canManagePayment} inputMode="numeric" onChange={(event) => setEditor({ ...editor, defaultDana: { ...editor.defaultDana, number: event.target.value } })} value={editor.defaultDana.number} /></label><label><span>Nama pemilik</span><input disabled={!canManagePayment} onChange={(event) => setEditor({ ...editor, defaultDana: { ...editor.defaultDana, accountName: event.target.value } })} value={editor.defaultDana.accountName} /></label><label className="settings-field--wide"><span>Label publik</span><input disabled={!canManagePayment} onChange={(event) => setEditor({ ...editor, defaultDana: { ...editor.defaultDana, label: event.target.value } })} placeholder="DANA Warga Blok D" value={editor.defaultDana.label} /></label></div></section>
              <section><h3><Landmark size={18} /> Bank / Virtual Account</h3><div className="settings-form-grid settings-form-grid--two"><label><span>Nama bank</span><input disabled={!canManagePayment} onChange={(event) => setEditor({ ...editor, defaultBank: { ...editor.defaultBank, bankName: event.target.value } })} value={editor.defaultBank.bankName} /></label><label><span>Nama pemilik</span><input disabled={!canManagePayment} onChange={(event) => setEditor({ ...editor, defaultBank: { ...editor.defaultBank, accountName: event.target.value } })} value={editor.defaultBank.accountName} /></label><label><span>Nomor rekening</span><input disabled={!canManagePayment} inputMode="numeric" onChange={(event) => setEditor({ ...editor, defaultBank: { ...editor.defaultBank, accountNumber: event.target.value } })} value={editor.defaultBank.accountNumber} /></label><label><span>Virtual Account</span><input disabled={!canManagePayment} inputMode="numeric" onChange={(event) => setEditor({ ...editor, defaultBank: { ...editor.defaultBank, virtualAccount: event.target.value } })} value={editor.defaultBank.virtualAccount} /></label><label className="settings-field--wide"><span>Label publik</span><input disabled={!canManagePayment} onChange={(event) => setEditor({ ...editor, defaultBank: { ...editor.defaultBank, label: event.target.value } })} value={editor.defaultBank.label} /></label></div></section>
            </div>
          </article>

          <article className="settings-card">
            <header><span className="settings-card__icon"><ShieldCheck size={20} /></span><div><h2>Nomor Pengurus</h2><p>Nomor ini dipakai untuk tombol WhatsApp konfirmasi pembayaran.</p></div></header>
            {isSuperadmin ? <div className="settings-contacts-list">{contacts.map((contact, index) => <div className="settings-contact-row" key={`contact-${index}`}><label><span>Peran</span><input value={contact.roleKey} onChange={(event) => setContacts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, roleKey: event.target.value } : item))} placeholder="bendahara" /></label><label><span>Nama tampilan</span><input value={contact.label} onChange={(event) => setContacts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item))} placeholder="Bendahara" /></label><label><span>Nomor WhatsApp</span><input inputMode="tel" value={contact.phone} onChange={(event) => setContacts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, phone: event.target.value } : item))} placeholder="628..." /></label><label className="settings-contact-active"><span>Aktif</span><input checked={contact.isActive} onChange={(event) => setContacts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, isActive: event.target.checked } : item))} type="checkbox" /></label><button aria-label={`Hapus nomor ${contact.label || index + 1}`} className="settings-icon-button" onClick={() => setContacts((current) => current.filter((_, itemIndex) => itemIndex !== index))} type="button"><Trash2 size={16} /></button></div>)}<button className="settings-button settings-button--soft" disabled={contacts.length >= 20} onClick={() => setContacts((current) => [...current, { roleKey: '', label: '', phone: '', isActive: true, sortOrder: current.length }])} type="button"><Plus size={16} /> Tambah nomor pengurus</button></div> : <p className="settings-readonly"><ShieldCheck size={16} /> Hanya Superadmin yang dapat mengatur nomor pengurus.</p>}
          </article>

          <article className="settings-card">
            <header><span className="settings-card__icon"><Share2 size={20} /></span><div><h2>Bagian Bawah & Tautan Sosial</h2><p>Teks bagian bawah situs dan maksimal delapan tautan media sosial opsional.</p></div></header>
            <div className="settings-form-grid"><label><span>Teks bagian bawah</span><textarea maxLength={500} onChange={(event) => setEditor({ ...editor, footerText: event.target.value })} rows={3} value={editor.footerText} /></label><div className="settings-social-list"><span>Tautan media sosial</span>{editor.socialLinks.map((link, index) => <div key={`${index}-${editor.socialLinks.length}`}><input aria-label={`Label social ${index + 1}`} onChange={(event) => { const links = [...editor.socialLinks]; links[index] = { ...links[index], label: event.target.value }; setEditor({ ...editor, socialLinks: links }) }} placeholder="Instagram" value={link.label} /><input aria-label={`URL social ${index + 1}`} onChange={(event) => { const links = [...editor.socialLinks]; links[index] = { ...links[index], url: event.target.value }; setEditor({ ...editor, socialLinks: links }) }} placeholder="https://instagram.com/..." value={link.url} /><button aria-label={`Hapus social link ${index + 1}`} onClick={() => setEditor({ ...editor, socialLinks: editor.socialLinks.filter((_, linkIndex) => linkIndex !== index) })} type="button"><Trash2 size={16} /></button></div>)}<button aria-label="Tambah social link" className="settings-button settings-button--soft" disabled={editor.socialLinks.length >= 8} onClick={() => setEditor({ ...editor, socialLinks: [...editor.socialLinks, { label: '', url: '' }] })} type="button"><Plus size={16} /> Tambah tautan sosial</button></div></div>
          </article>
        </div>

        <aside className="settings-system-aside">
          {canManageDues && can('dues.view') && <CombinedSettings demo={isDemo} />}
          <article className="settings-card settings-dues-card"><header><span className="settings-card__icon"><Settings2 size={20} /></span><div><h2>Nominal Iuran Bawaan</h2><p>Tarif lama sebelum Januari 2027.</p></div></header><label><span>Kas Bulanan</span><input disabled={!canManageDues} min="0" onChange={(event) => setEditor({ ...editor, defaultMonthlyCash: Number(event.target.value) })} type="number" value={editor.defaultMonthlyCash} /><small>{formatRupiah(editor.defaultMonthlyCash)}</small></label><label><span>Iuran Sampah</span><input disabled={!canManageDues} min="0" onChange={(event) => setEditor({ ...editor, defaultWasteFee: Number(event.target.value) })} type="number" value={editor.defaultWasteFee} /><small>{formatRupiah(editor.defaultWasteFee)}</small></label>{!canManageDues ? <p className="settings-inline-warning"><ShieldCheck size={15} /> Anda tidak memiliki hak untuk mengubah nominal iuran.</p> : null}</article>

          <article className={editor.maintenanceMode ? 'settings-card settings-maintenance-card is-active' : 'settings-card settings-maintenance-card'}><header><span className="settings-card__icon"><Wrench size={20} /></span><div><h2>Mode Pemeliharaan</h2><p>Hanya area publik yang ditutup. Login dan dashboard tetap dapat diakses.</p></div></header><label className="settings-maintenance-toggle"><input checked={editor.maintenanceMode} disabled={!canManageMaintenance} onChange={(event) => setEditor({ ...editor, maintenanceMode: event.target.checked })} type="checkbox" /><span><b>{editor.maintenanceMode ? 'Pemeliharaan aktif' : 'Website publik aktif'}</b><small>{editor.maintenanceMode ? 'Warga akan melihat halaman pemeliharaan.' : 'Website publik dapat diakses normal.'}</small></span></label>{editor.maintenanceMode ? <div className="settings-maintenance-warning"><AlertTriangle size={17} /> Pastikan pekerjaan selesai sebelum menonaktifkannya.</div> : null}{!canManageMaintenance ? <p className="settings-inline-warning"><ShieldCheck size={15} /> Hanya Superadmin yang dapat mengubah pilihan ini.</p> : null}</article>

          <button className="settings-button settings-button--primary settings-button--wide" disabled={!canManage || saving} onClick={requestSave} type="button"><Save size={17} /> Simpan semua pengaturan</button>
        </aside>
      </div>

      {!canManage ? <div className="settings-readonly"><AlertCircle size={17} /> Mode hanya lihat. Perubahan memerlukan izin pengelolaan pengaturan.</div> : null}
      {confirming ? <SettingsConfirmDialog confirmLabel="Simpan pengaturan" description={editor.maintenanceMode ? 'Semua konfigurasi akan disimpan dan website publik akan diaktifkan dalam mode pemeliharaan. Login serta dashboard tetap dapat digunakan.' : 'Konfigurasi global akan langsung digunakan oleh halaman publik dan transaksi terkait.'} onCancel={() => setConfirming(false)} onConfirm={confirmSave} saving={saving} title="Simpan pengaturan sistem?" /> : null}
    </section>
  )
}
