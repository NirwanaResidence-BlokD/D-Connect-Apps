import { AlertCircle, CheckCircle2, Info, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { formatWibDate } from '../../lib/utils'
import { SettingsConfirmDialog } from './components/SettingsConfirmDialog'
import { systemInformationDemoService } from './settingsDemoService'
import { systemInformationService } from './settingsService'
import type { SystemInformation, SystemInformationDataService } from './types'
import { useSystemInformation } from './useSettingsCms'
import './settings-cms.css'

function blankInformation(): SystemInformation {
  return { systemName: 'D-Connect', version: 'v1.0.0', lastUpdate: new Date().toISOString().slice(0, 10), note: '', updatedAt: '' }
}

export function SystemInformationAdminPage({ service }: { service?: SystemInformationDataService }) {
  const { can, isDemo } = useAuth()
  const activeService = service ?? (isDemo ? systemInformationDemoService : systemInformationService)
  const { information, loading, saving, error, notice, reload, save, remove, clearNotice } = useSystemInformation(activeService)
  const [editor, setEditor] = useState<SystemInformation>(blankInformation)
  const [confirmation, setConfirmation] = useState<'save' | 'delete' | null>(null)
  const [validation, setValidation] = useState<string | null>(null)
  const canManage = can('system_info.manage')

  useEffect(() => {
    const timer = window.setTimeout(() => setEditor(information ? structuredClone(information) : blankInformation()), 0)
    return () => window.clearTimeout(timer)
  }, [information])

  const requestSave = () => {
    if (!editor.systemName.trim()) return setValidation('Nama sistem wajib diisi.')
    if (!/^v\d+\.\d+\.\d+$/.test(editor.version.trim())) return setValidation('Versi harus menggunakan format v1.0.0.')
    if (!editor.lastUpdate) return setValidation('Tanggal pembaruan wajib diisi.')
    setValidation(null)
    setConfirmation('save')
  }

  const confirmAction = async () => {
    const success = confirmation === 'delete' ? await remove() : await save(editor)
    if (success) setConfirmation(null)
  }

  if (loading) return <section aria-label="Memuat informasi sistem" className="settings-page settings-page--loading"><div /><div /><div /></section>

  return (
    <section className="settings-page settings-information-page">
      <header className="settings-page__heading"><div><span>Informasi publik</span><h1>Informasi Sistem</h1><p>Kelola nama aplikasi, versi, tanggal pembaruan, dan catatan yang tampil untuk warga.</p></div>{information && canManage ? <button className="settings-button settings-button--danger-ghost" onClick={() => setConfirmation('delete')} type="button"><Trash2 size={17} /> Hapus informasi</button> : null}</header>

      {notice ? <div className="settings-alert settings-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="settings-alert settings-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang informasi sistem" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}
      {validation ? <div className="settings-validation" role="alert">{validation}</div> : null}

      {!information ? <div className="settings-information-empty"><Info size={34} /><h2>Informasi sistem belum tersedia<span className="sr-only">System Information belum tersedia</span></h2><p>Isi form untuk membuat informasi publik pertama.</p><span><Plus size={15} /> Mode pembuatan aktif</span></div> : null}

      <div className="settings-information-grid">
        <article className="settings-card">
          <header><span className="settings-card__icon"><Info size={20} /></span><div><h2>{information ? 'Edit informasi' : 'Buat informasi'}</h2><p>Versi menggunakan format angka dengan awalan v, misalnya v1.0.0.</p></div></header>
          <div className="settings-form-grid settings-form-grid--two"><label><span>Nama sistem *</span><input maxLength={100} onChange={(event) => setEditor({ ...editor, systemName: event.target.value })} value={editor.systemName} /></label><label><span>Versi *</span><input aria-label="Version *" onChange={(event) => setEditor({ ...editor, version: event.target.value })} placeholder="v1.0.0" value={editor.version} /></label><label><span>Tanggal pembaruan *</span><input aria-label="Last update *" max={new Date().toISOString().slice(0, 10)} onChange={(event) => setEditor({ ...editor, lastUpdate: event.target.value })} type="date" value={editor.lastUpdate} /></label><label className="settings-field--wide"><span>Catatan tambahan</span><textarea maxLength={5000} onChange={(event) => setEditor({ ...editor, note: event.target.value })} placeholder="Dibuat dengan penuh kepedulian" rows={8} value={editor.note} /></label></div>
          <div className="settings-card__footer"><button className="settings-button settings-button--primary" disabled={!canManage || saving} onClick={requestSave} type="button"><Save size={17} /> {information ? 'Simpan perubahan' : 'Buat informasi'}</button></div>
        </article>

        <aside className="settings-info-preview"><span>Pratinjau publik</span><div><img alt="Icon D-Connect" src="/brand/d-connect-icon.webp" width="96" height="96" /><small>{editor.version || 'v0.0.0'}</small><h2>{editor.systemName || 'Nama sistem'}</h2><time>{editor.lastUpdate ? formatWibDate(`${editor.lastUpdate}T00:00:00`) : 'Tanggal belum diisi'}</time><p>{editor.note || 'Belum ada catatan tambahan.'}</p></div></aside>
      </div>

      {!canManage ? <div className="settings-readonly"><AlertCircle size={17} /> Mode hanya lihat. Perubahan memerlukan hak akses pengelolaan informasi sistem.</div> : null}
      {confirmation === 'save' ? <SettingsConfirmDialog accessibleTitle={information ? 'Perbarui System Information?' : 'Buat System Information?'} confirmLabel={information ? 'Simpan perubahan' : 'Buat informasi'} description="Informasi ini akan langsung tampil di halaman informasi sistem publik." onCancel={() => setConfirmation(null)} onConfirm={confirmAction} saving={saving} title={information ? 'Perbarui informasi sistem?' : 'Buat informasi sistem?'} /> : null}
      {confirmation === 'delete' ? <SettingsConfirmDialog accessibleTitle="Hapus System Information?" confirmLabel="Hapus informasi" description="Halaman publik tidak akan menampilkan detail versi sampai informasi sistem dibuat kembali." onCancel={() => setConfirmation(null)} onConfirm={confirmAction} saving={saving} title="Hapus informasi sistem?" tone="danger" /> : null}
    </section>
  )
}
