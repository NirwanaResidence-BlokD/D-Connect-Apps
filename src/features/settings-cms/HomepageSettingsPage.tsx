import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  GripVertical,
  LayoutDashboard,
  ListPlus,
  MonitorUp,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { formatWibDateTime } from '../../lib/utils'
import { SettingsConfirmDialog } from './components/SettingsConfirmDialog'
import { homepageSettingsDemoService } from './settingsDemoService'
import {
  homepageSectionLabels,
  moveHomepageSection,
  moveHomepageSectionByOffset,
  validateHomepageEditor,
} from './settingsDomain'
import { homepageSettingsService } from './settingsService'
import type {
  HomepageEditorValue,
  HomepageSectionKey,
  HomepageSettingsDataService,
} from './types'
import { useHomepageSettings } from './useSettingsCms'
import './settings-cms.css'

type Confirmation = 'save-draft' | 'publish' | 'discard' | null

function cloneEditor(value: HomepageEditorValue): HomepageEditorValue {
  return structuredClone(value)
}

function formatDateTime(value: string) {
  return formatWibDateTime(value)
}

export function HomepageSettingsPage({ service }: { service?: HomepageSettingsDataService }) {
  const { can, isDemo } = useAuth()
  const activeService = service ?? (isDemo ? homepageSettingsDemoService : homepageSettingsService)
  const {
    snapshot,
    loading,
    saving,
    error,
    notice,
    reload,
    clearNotice,
    saveDraft,
    publishDraft,
    discardDraft,
  } = useHomepageSettings(activeService)
  const [editor, setEditor] = useState<HomepageEditorValue | null>(null)
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [draggedSection, setDraggedSection] = useState<HomepageSectionKey | null>(null)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [confirmation, setConfirmation] = useState<Confirmation>(null)
  const canManage = can('homepage.manage')

  useEffect(() => {
    if (!snapshot) return
    const timer = window.setTimeout(() => setEditor(cloneEditor(snapshot.draft ?? snapshot.published)), 0)
    return () => window.clearTimeout(timer)
  }, [snapshot])

  const comparisonValue = snapshot?.draft ?? snapshot?.published
  const dirty = useMemo(
    () => Boolean(editor && comparisonValue && JSON.stringify(editor) !== JSON.stringify(comparisonValue)),
    [comparisonValue, editor],
  )

  const updateHero = (field: keyof HomepageEditorValue['hero'], value: string) => {
    setEditor((current) => current ? { ...current, hero: { ...current.hero, [field]: value } } : current)
  }

  const updateMission = (index: number, value: string) => {
    setEditor((current) => {
      if (!current) return current
      const missions = [...current.missions]
      missions[index] = value
      return { ...current, missions }
    })
  }

  const requestPreview = () => {
    if (!editor) return
    const errors = validateHomepageEditor(editor)
    setValidationErrors(errors)
    if (!errors.length) setConfirmation('save-draft')
  }

  const confirmAction = async () => {
    if (!editor || !confirmation) return
    if (confirmation === 'save-draft') {
      const success = await saveDraft(editor)
      if (success) {
        setConfirmation(null)
        setMode('preview')
      }
      return
    }
    if (confirmation === 'publish') {
      const success = await publishDraft()
      if (success) {
        setConfirmation(null)
        setMode('edit')
      }
      return
    }
    const success = await discardDraft()
    if (success) {
      setConfirmation(null)
      setMode('edit')
    }
  }

  if (loading) {
    return <section aria-label="Memuat pengaturan beranda" className="settings-page settings-page--loading"><div /><div /><div /></section>
  }

  if (!snapshot || !editor) {
    return <section className="settings-page"><div className="settings-empty settings-empty--error"><AlertCircle size={34} /><h2>Pengaturan beranda belum dapat dimuat<span className="sr-only"> Homepage Settings belum dapat dimuat</span></h2><p>{error ?? 'Konfigurasi beranda belum tersedia.'}</p><button className="settings-button settings-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></div></section>
  }

  return (
    <section className="settings-page">
      <header className="settings-page__heading">
        <div><span>Kontrol publikasi</span><h1>Pengaturan Beranda</h1><p>Edit konten, susun sembilan bagian, tinjau rancangan, lalu terapkan ke website publik.</p></div>
        <div className="settings-heading-status"><span className={snapshot.draft ? 'is-draft' : 'is-live'}>{snapshot.draft ? 'Draf tersimpan' : 'Versi aktif sinkron'}</span><small>Terbit {formatDateTime(snapshot.publishedAt)}</small></div>
      </header>

      <div className="settings-flow" aria-label="Alur publikasi homepage">
        <span className={mode === 'edit' ? 'is-active' : 'is-done'}><b>1</b> Edit</span>
        <i />
        <span className={mode === 'preview' ? 'is-active' : ''}><b>2</b> Pratinjau</span>
        <i />
        <span><b>3</b> Simpan & Terapkan</span>
      </div>

      {notice ? <div className="settings-alert settings-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="settings-alert settings-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang pengaturan beranda" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}
      {validationErrors.length ? <div className="settings-validation" role="alert"><strong>Periksa kembali perubahan:</strong><ul>{validationErrors.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}

      {mode === 'edit' ? (
        <div className="settings-editor-grid">
          <div className="settings-editor-main">
            <article className="settings-card">
              <header><span className="settings-card__icon"><Sparkles size={20} /></span><div><h2>Konten Hero</h2><p>Layout, animasi, visual, dan tema tetap dikunci di code.</p></div></header>
              <div className="settings-form-grid settings-form-grid--two">
                <label><span>Heading *</span><input maxLength={120} onChange={(event) => updateHero('heading', event.target.value)} value={editor.hero.heading} /></label>
                <label><span>Tagline *</span><input maxLength={180} onChange={(event) => updateHero('tagline', event.target.value)} value={editor.hero.tagline} /></label>
                <label className="settings-field--wide"><span>Deskripsi *</span><textarea maxLength={700} onChange={(event) => updateHero('description', event.target.value)} rows={4} value={editor.hero.description} /></label>
                <label className="settings-field--wide"><span>Deskripsi platform *</span><textarea maxLength={1200} onChange={(event) => updateHero('platformDescription', event.target.value)} rows={4} value={editor.hero.platformDescription} /></label>
                <label><span>Teks tombol *</span><input maxLength={80} onChange={(event) => updateHero('ctaText', event.target.value)} value={editor.hero.ctaText} /></label>
                <label><span>Link tombol *</span><input maxLength={500} onChange={(event) => updateHero('ctaLink', event.target.value)} placeholder="/aspirasi atau https://..." value={editor.hero.ctaLink} /></label>
              </div>
            </article>

            <article className="settings-card">
              <header><span className="settings-card__icon"><LayoutDashboard size={20} /></span><div><h2>Urutan & Visibility</h2><p>Seret section atau gunakan tombol naik/turun. Hero dan Footer tetap terkunci.</p></div></header>
              <div className="settings-fixed-row"><span>01</span><strong>Hero</strong><small>Tetap tampil</small></div>
              <div className="settings-section-list">
                {editor.sectionOrder.map((section, index) => (
                  <div
                    className={draggedSection === section ? 'settings-section-row is-dragging' : 'settings-section-row'}
                    draggable={canManage}
                    key={section}
                    onDragEnd={() => setDraggedSection(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDragStart={() => setDraggedSection(section)}
                    onDrop={() => {
                      if (!draggedSection) return
                      setEditor((current) => current ? { ...current, sectionOrder: moveHomepageSection(current.sectionOrder, draggedSection, section) } : current)
                      setDraggedSection(null)
                    }}
                  >
                    <span className="settings-drag" aria-hidden="true"><GripVertical size={18} /></span>
                    <b>{String(index + 2).padStart(2, '0')}</b>
                    <strong>{homepageSectionLabels[section]}</strong>
                    <label className="settings-switch"><input aria-label={`Tampilkan ${homepageSectionLabels[section]}`} checked={editor.sectionVisibility[section]} disabled={!canManage} onChange={(event) => setEditor((current) => current ? { ...current, sectionVisibility: { ...current.sectionVisibility, [section]: event.target.checked } } : current)} type="checkbox" /><span />{editor.sectionVisibility[section] ? <Eye size={15} /> : <EyeOff size={15} />}<em>{editor.sectionVisibility[section] ? 'Tampil' : 'Disembunyikan'}</em></label>
                    <div className="settings-move-actions">
                      <button aria-label={`Naikkan ${homepageSectionLabels[section]}`} disabled={!canManage || index === 0} onClick={() => setEditor((current) => current ? { ...current, sectionOrder: moveHomepageSectionByOffset(current.sectionOrder, section, -1) } : current)} type="button"><ArrowUp size={16} /></button>
                      <button aria-label={`Turunkan ${homepageSectionLabels[section]}`} disabled={!canManage || index === editor.sectionOrder.length - 1} onClick={() => setEditor((current) => current ? { ...current, sectionOrder: moveHomepageSectionByOffset(current.sectionOrder, section, 1) } : current)} type="button"><ArrowDown size={16} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="settings-fixed-row"><span>12</span><strong>Footer</strong><small>Tetap tampil</small></div>
            </article>

            <article className="settings-card">
              <header><span className="settings-card__icon"><ListPlus size={20} /></span><div><h2>Visi & Misi</h2><p>Konten ini mengikuti draft dan baru berubah publik setelah diterapkan.</p></div></header>
              <div className="settings-form-grid">
                <label><span>Visi *</span><textarea maxLength={1200} onChange={(event) => setEditor({ ...editor, vision: event.target.value })} rows={5} value={editor.vision} /></label>
                <div className="settings-missions"><span>Daftar misi *</span>{editor.missions.map((mission, index) => <div key={`${index}-${editor.missions.length}`}><input aria-label={`Misi ${index + 1}`} maxLength={300} onChange={(event) => updateMission(index, event.target.value)} value={mission} /><button aria-label={`Hapus misi ${index + 1}`} disabled={!canManage || editor.missions.length === 1} onClick={() => setEditor({ ...editor, missions: editor.missions.filter((_, missionIndex) => missionIndex !== index) })} type="button"><Trash2 size={16} /></button></div>)}<button className="settings-button settings-button--soft" disabled={!canManage || editor.missions.length >= 12} onClick={() => setEditor({ ...editor, missions: [...editor.missions, ''] })} type="button"><Plus size={16} /> Tambah misi</button></div>
              </div>
            </article>
          </div>

          <aside className="settings-editor-aside">
            <div className="settings-publish-panel">
              <MonitorUp size={26} />
              <h2>Siap ditinjau?</h2>
              <p>Pratinjau menampilkan struktur ringkas tanpa mengambil seluruh data aktif.</p>
              <button aria-label="Simpan draft & preview" className="settings-button settings-button--primary settings-button--wide" disabled={!canManage || saving} onClick={requestPreview} type="button"><Eye size={17} /> Simpan draf & pratinjau</button>
              {snapshot.draft ? <button className="settings-button settings-button--danger-ghost settings-button--wide" disabled={!canManage || saving} onClick={() => setConfirmation('discard')} type="button"><RotateCcw size={16} /> Buang draf</button> : null}
              <small>{dirty ? 'Ada perubahan lokal yang belum disimpan.' : snapshot.draft ? 'Formulir sama dengan draf tersimpan.' : 'Formulir sama dengan versi aktif.'}</small>
            </div>
          </aside>
        </div>
      ) : (
        <div className="settings-preview-layout">
          <header className="settings-preview-heading"><button className="settings-button settings-button--ghost" onClick={() => setMode('edit')} type="button"><ArrowLeft size={17} /> Kembali edit</button><div><span>Pratinjau</span><h2 aria-label="Homepage sebelum diterapkan">Beranda sebelum diterapkan</h2></div><button className="settings-button settings-button--primary" disabled={!canManage || saving || !snapshot.draft} onClick={() => setConfirmation('publish')} type="button"><Send size={17} /> Simpan & Terapkan</button></header>
          <section className="settings-hero-preview"><span>{editor.hero.tagline}</span><h2>{editor.hero.heading}</h2><p>{editor.hero.description}</p><button type="button">{editor.hero.ctaText}</button><small>{editor.hero.ctaLink}</small></section>
          <div className="settings-stack-preview"><article className="is-fixed"><span>Tetap</span><strong>Hero</strong></article>{editor.sectionOrder.map((section, index) => <article className={editor.sectionVisibility[section] ? '' : 'is-hidden'} key={section}><span>{String(index + 1).padStart(2, '0')}</span><strong>{homepageSectionLabels[section]}</strong><small>{editor.sectionVisibility[section] ? 'Tampil' : 'Disembunyikan'}</small></article>)}<article className="is-fixed"><span>Tetap</span><strong>Footer</strong></article></div>
          <section className="settings-vision-preview"><span>Visi & Misi</span><blockquote>{editor.vision}</blockquote><ol>{editor.missions.map((mission, index) => <li key={`${mission}-${index}`}>{mission}</li>)}</ol></section>
        </div>
      )}

      {!canManage ? <div className="settings-readonly"><AlertCircle size={17} /> Mode hanya lihat. Perubahan memerlukan hak akses pengelolaan beranda.<span className="sr-only"> permission homepage.manage</span><code className="sr-only">homepage.manage</code></div> : null}

      {confirmation === 'save-draft' ? <SettingsConfirmDialog accessibleConfirmLabel="Simpan draft & preview" accessibleTitle="Simpan perubahan sebagai draft?" confirmLabel="Simpan draf & pratinjau" description="Draf disimpan privat dan belum mengubah website publik. Anda akan diarahkan ke halaman pratinjau." onCancel={() => setConfirmation(null)} onConfirm={confirmAction} saving={saving} title="Simpan perubahan sebagai draf?" /> : null}
      {confirmation === 'publish' ? <SettingsConfirmDialog accessibleConfirmLabel="Ya, terapkan homepage" accessibleTitle="Terapkan draft ke website publik?" confirmLabel="Ya, terapkan ke beranda" description="Bagian utama, urutan, visibilitas, serta Visi-Misi pada draf akan langsung menggantikan versi publik." onCancel={() => setConfirmation(null)} onConfirm={confirmAction} saving={saving} title="Terapkan draf ke website publik?" /> : null}
      {confirmation === 'discard' ? <SettingsConfirmDialog confirmLabel="Buang draf" description="Seluruh draf Pengaturan Beranda dan Visi-Misi akan dikembalikan ke versi aktif terakhir." onCancel={() => setConfirmation(null)} onConfirm={confirmAction} saving={saving} title="Buang draf tersimpan?" tone="danger" /> : null}
    </section>
  )
}
