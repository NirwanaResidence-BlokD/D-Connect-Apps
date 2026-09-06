import { CustomSelect } from '../../../components/form/CustomSelect'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, ArrowLeft, CheckCircle2, Home, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useModalAccessibility } from '../../../components/dialog/useModalAccessibility'
import { residentFormSchema, type ResidentFormInput } from '../residentSchema'
import {
  HOUSE_STATUS_LABELS,
  HOUSE_STATUSES,
  statusNeedsHousehold,
  type ResidentFormValues,
  type ResidentRecord,
} from '../types'

type ResidentFormDialogProps = {
  canCreateHousehold: boolean
  record: ResidentRecord | null
  saving: boolean
  onCancel: () => void
  onConfirm: (values: ResidentFormValues) => Promise<void>
}

type HeadNameChangeDecision = 'correction' | 'replacement'

function todayInJakarta() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function formDefaults(record: ResidentRecord | null): ResidentFormInput {
  return {
    houseNumber: record?.houseNumber ?? '',
    status: record?.status ?? 'occupied',
    participatesWasteFee: record?.participatesWasteFee ?? false,
    headName: record?.household?.headName ?? '',
    whatsapp: record?.household?.whatsapp ?? '',
    emergencyContact: record?.household?.emergencyContact ?? '',
    spouseCount: record?.household?.spouseCount ?? 0,
    spouseName: record?.household?.spouseData[0]?.name ?? '',
    childrenCount: record?.household?.childrenCount ?? 0,
    familyNotes: typeof record?.household?.familyData.notes === 'string'
      ? record.household.familyData.notes
      : '',
    activeFrom: record?.household?.activeFrom ?? todayInJakarta(),
    recordAsReplacement: false,
  }
}

export function ResidentFormDialog({ canCreateHousehold, record, saving, onCancel, onConfirm }: ResidentFormDialogProps) {
  const [pendingValues, setPendingValues] = useState<ResidentFormValues | null>(null)
  const [headNameChangeDecision, setHeadNameChangeDecision] = useState<HeadNameChangeDecision | null>(null)
  const [headNameDecisionError, setHeadNameDecisionError] = useState(false)
  const [createPermissionError, setCreatePermissionError] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ResidentFormInput, unknown, ResidentFormValues>({
    resolver: zodResolver(residentFormSchema),
    defaultValues: formDefaults(record),
  })
  const status = useWatch({ control, name: 'status' })
  const headName = useWatch({ control, name: 'headName' })
  const householdRequired = statusNeedsHousehold(status)
  const householdCreationRestricted = Boolean(record && !record.household && !canCreateHousehold)
  const headChanged = Boolean(
    record?.household
      && householdRequired
      && headName.trim()
      && headName.trim() !== record.household.headName.trim(),
  )

  const resetHeadNameDecision = () => {
    setHeadNameChangeDecision(null)
    setHeadNameDecisionError(false)
    setCreatePermissionError(false)
  }

  const closeDialog = () => pendingValues ? setPendingValues(null) : onCancel()
  const dialogRef = useModalAccessibility<HTMLElement>({ onClose: closeDialog, closeDisabled: saving })

  const changeSummary = useMemo(() => {
    if (!pendingValues) return []
    const summary = [
      ['Nomor rumah', pendingValues.houseNumber],
      ['Status', HOUSE_STATUS_LABELS[pendingValues.status]],
      ['Kepala keluarga', statusNeedsHousehold(pendingValues.status) ? pendingValues.headName : 'Tidak ada penghuni aktif'],
      ['Iuran sampah', pendingValues.participatesWasteFee ? 'Ikut' : 'Tidak ikut'],
    ]
    const reviewedHeadChanged = Boolean(
      record?.household
        && statusNeedsHousehold(pendingValues.status)
        && pendingValues.headName !== record.household.headName.trim(),
    )
    if (reviewedHeadChanged) {
      summary.push([
        'Keputusan perubahan nama',
        pendingValues.recordAsReplacement
          ? 'Pergantian penghuni - penghuni lama disimpan sebagai histori'
          : 'Koreksi data - data keluarga aktif tetap sama tanpa histori baru',
      ])
    }
    return summary
  }, [pendingValues, record])

  const reviewedHeadChanged = Boolean(
    pendingValues
      && record?.household
      && statusNeedsHousehold(pendingValues.status)
      && pendingValues.headName !== record.household.headName.trim(),
  )

  const prepareReview = (values: ResidentFormValues) => {
    const createsHousehold = Boolean(
      record
        && (values.recordAsReplacement || (!record.household && statusNeedsHousehold(values.status))),
    )
    if (createsHousehold && !canCreateHousehold) {
      setCreatePermissionError(true)
      return
    }

    const requiresDecision = Boolean(
      record?.household
        && statusNeedsHousehold(values.status)
        && values.headName !== record.household.headName.trim(),
    )
    if (requiresDecision && !headNameChangeDecision) {
      setHeadNameDecisionError(true)
      return
    }

    setHeadNameDecisionError(false)
    setPendingValues({
      ...values,
      recordAsReplacement: requiresDecision && headNameChangeDecision === 'replacement',
    })
  }

  const confirm = async () => {
    if (!pendingValues) return
    await onConfirm(pendingValues)
  }

  return (
    <div className="residents-dialog-layer" data-modal-root role="presentation">
      <button className="residents-dialog-backdrop" aria-label="Tutup dialog" onClick={saving ? undefined : onCancel} />
      <section
        className="residents-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resident-dialog-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        {pendingValues ? (
          <>
            <header className="residents-dialog__header">
              <div>
                <span>Konfirmasi perubahan</span>
                <h2 id="resident-dialog-title">Periksa sebelum menyimpan</h2>
              </div>
              <button type="button" aria-label="Kembali ke formulir" onClick={() => setPendingValues(null)} disabled={saving}>
                <ArrowLeft size={19} />
              </button>
            </header>
            <div className="residents-confirmation">
              <span className="residents-confirmation__icon"><CheckCircle2 size={28} /></span>
              <p>
                {record
                  ? 'Perubahan akan diterapkan pada data privat warga dan dicatat dalam riwayat perubahan.'
                  : 'Rumah dan data kepala keluarga akan ditambahkan ke administrasi privat.'}
              </p>
              <dl>
                {changeSummary.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}{label === 'Keputusan perubahan nama' && !pendingValues.recordAsReplacement ? <span className="sr-only">Koreksi data - household aktif tetap sama tanpa histori baru</span> : null}</dd></div>
                ))}
              </dl>
              {reviewedHeadChanged && pendingValues.recordAsReplacement && (
                <div className="residents-inline-warning">
                  <AlertTriangle size={18} />
                  <span>Catatan penghuni aktif sebelumnya ditutup, tetapi tidak dihapus.</span>
                </div>
              )}
              {reviewedHeadChanged && !pendingValues.recordAsReplacement && (
                <div className="residents-inline-warning">
                  <AlertTriangle size={18} />
                  <span>Koreksi ini memperbarui household aktif yang sama dan tidak membuat histori baru.</span>
                </div>
              )}
            </div>
            <footer className="residents-dialog__actions">
              <button type="button" className="residents-button residents-button--ghost" onClick={() => setPendingValues(null)} disabled={saving}>
                Kembali
              </button>
              <button type="button" className="residents-button residents-button--primary" onClick={() => void confirm()} disabled={saving}>
                {saving && <span className="inline-spinner inline-spinner--light" aria-hidden="true" />}
                {saving ? 'Menyimpan...' : record ? 'Simpan perubahan' : 'Tambah data warga'}
              </button>
            </footer>
          </>
        ) : (
          <form onSubmit={handleSubmit(prepareReview)} noValidate>
            <header className="residents-dialog__header">
              <div>
                <span>{record ? 'Edit data privat' : 'Data warga baru'}</span>
                <h2 id="resident-dialog-title">{record ? `${record.houseNumber} · ${record.household?.headName ?? 'Tanpa penghuni'}` : 'Tambah rumah dan penghuni'}</h2>
              </div>
              <button type="button" aria-label="Tutup dialog" onClick={onCancel}><X size={19} /></button>
            </header>

            <div className="residents-form">
              <fieldset>
                <legend><Home size={18} /> Informasi rumah</legend>
                <div className="residents-form__grid">
                  <label className="residents-field">
                    <span>Nomor rumah *</span>
                    <input {...register('houseNumber')} placeholder="D1" data-dialog-initial-focus aria-invalid={Boolean(errors.houseNumber)} />
                    {errors.houseNumber && <small role="alert">{errors.houseNumber.message}</small>}
                  </label>
                  <label className="residents-field">
                    <span>Status rumah *</span>
                    <CustomSelect {...register('status', { onChange: resetHeadNameDecision })}>
                      {HOUSE_STATUSES.map((value) => (
                        <option
                          disabled={householdCreationRestricted && statusNeedsHousehold(value)}
                          value={value}
                          key={value}
                        >
                          {HOUSE_STATUS_LABELS[value]}
                        </option>
                      ))}
                    </CustomSelect>
                  </label>
                </div>
                {householdCreationRestricted && (
                  <div className="residents-inline-warning">
                    <AlertTriangle size={18} />
                    <span>Hak akses tambahan diperlukan untuk mengubah rumah tanpa data keluarga aktif menjadi Dihuni atau Disewakan karena tindakan tersebut membuat data keluarga baru.<span className="sr-only">Permission residents.create diperlukan untuk mengubah rumah tanpa household aktif.</span><code className="sr-only">residents.create</code></span>
                  </div>
                )}
                <label className="residents-switch">
                  <input type="checkbox" {...register('participatesWasteFee')} />
                  <span aria-hidden="true" />
                  <div><strong>Ikut Iuran Sampah</strong><small>Pilihan ini digunakan oleh modul Iuran Warga.</small></div>
                </label>
              </fieldset>

              {householdRequired ? (
                <fieldset>
                  <legend>Data keluarga aktif</legend>
                  <div className="residents-form__grid">
                    <label className="residents-field residents-field--wide">
                      <span>Nama kepala keluarga *</span>
                      <input {...register('headName', { onChange: resetHeadNameDecision })} placeholder="Contoh: Bapak Ahmad" aria-invalid={Boolean(errors.headName)} />
                      {errors.headName && <small role="alert">{errors.headName.message}</small>}
                    </label>
                    <label className="residents-field">
                      <span>WhatsApp</span>
                      <input {...register('whatsapp')} inputMode="tel" placeholder="0812..." aria-invalid={Boolean(errors.whatsapp)} />
                      {errors.whatsapp && <small role="alert">{errors.whatsapp.message}</small>}
                    </label>
                    <label className="residents-field">
                      <span>Nomor darurat</span>
                      <input {...register('emergencyContact')} inputMode="tel" placeholder="0812..." aria-invalid={Boolean(errors.emergencyContact)} />
                      {errors.emergencyContact && <small role="alert">{errors.emergencyContact.message}</small>}
                    </label>
                    <label className="residents-field">
                      <span>Jumlah pasangan</span>
                      <input type="number" min="0" max="20" {...register('spouseCount')} aria-invalid={Boolean(errors.spouseCount)} />
                      {errors.spouseCount && <small role="alert">{errors.spouseCount.message}</small>}
                    </label>
                    <label className="residents-field">
                      <span>Nama pasangan</span>
                      <input {...register('spouseName')} placeholder="Opsional" aria-invalid={Boolean(errors.spouseName)} />
                      {errors.spouseName && <small role="alert">{errors.spouseName.message}</small>}
                    </label>
                    <label className="residents-field">
                      <span>Jumlah anak/anggota</span>
                      <input type="number" min="0" max="30" {...register('childrenCount')} aria-invalid={Boolean(errors.childrenCount)} />
                      {errors.childrenCount && <small role="alert">{errors.childrenCount.message}</small>}
                    </label>
                    <label className="residents-field">
                      <span>Aktif sejak *</span>
                      <input type="date" {...register('activeFrom')} aria-invalid={Boolean(errors.activeFrom)} />
                      {errors.activeFrom && <small role="alert">{errors.activeFrom.message}</small>}
                    </label>
                    <label className="residents-field residents-field--wide">
                      <span>Catatan keluarga</span>
                      <textarea {...register('familyNotes')} rows={3} placeholder="Informasi internal opsional, maksimal 500 karakter." aria-invalid={Boolean(errors.familyNotes)} />
                      {errors.familyNotes && <small role="alert">{errors.familyNotes.message}</small>}
                    </label>
                  </div>
                  {headChanged && record?.household && (
                    <div className="residents-name-change-decision">
                      <div className="residents-name-change-decision__intro">
                        <strong>Tentukan jenis perubahan nama</strong>
                        <span>Nama berubah dari "{record.household.headName}" menjadi "{headName.trim()}". Pilih satu agar histori penghuni tetap akurat.</span>
                      </div>
                      <div
                        className="residents-name-change-decision__choices"
                        role="radiogroup"
                        aria-label="Jenis perubahan nama kepala keluarga"
                        aria-required="true"
                        aria-describedby={headNameDecisionError ? 'resident-name-decision-error' : undefined}
                      >
                        <label className={`residents-history-choice${headNameChangeDecision === 'correction' ? ' is-selected' : ''}`}>
                          <input
                            type="radio"
                            name="head-name-change-decision"
                            checked={headNameChangeDecision === 'correction'}
                            onChange={() => {
                              setHeadNameChangeDecision('correction')
                              setHeadNameDecisionError(false)
                            }}
                          />
                          <span><strong>Koreksi nama/data</strong><small>Perbarui data keluarga aktif yang sama tanpa membuat histori penghuni baru.</small></span>
                        </label>
                        <label className={`residents-history-choice${headNameChangeDecision === 'replacement' ? ' is-selected' : ''}${!canCreateHousehold ? ' is-disabled' : ''}`}>
                          <input
                            type="radio"
                            name="head-name-change-decision"
                            checked={headNameChangeDecision === 'replacement'}
                            disabled={!canCreateHousehold}
                            onChange={() => {
                              setHeadNameChangeDecision('replacement')
                              setHeadNameDecisionError(false)
                              setCreatePermissionError(false)
                            }}
                          />
                          <span>
                            <strong>Pergantian penghuni</strong>
                            <small>Tutup data keluarga lama dan buat penghuni aktif baru mulai tanggal di atas.</small>
                            {!canCreateHousehold && <small>Tidak tersedia: hak akses tambahan diperlukan untuk membuat data keluarga pengganti.<span className="sr-only">Tidak tersedia: permission residents.create diperlukan untuk membuat household pengganti.</span></small>}
                          </span>
                        </label>
                      </div>
                      {!headNameChangeDecision && (
                        <small className="residents-name-change-decision__required">
                          Wajib pilih salah satu sebelum meninjau perubahan.
                        </small>
                      )}
                      {headNameDecisionError && (
                        <div className="residents-inline-warning" id="resident-name-decision-error" role="alert">
                          <AlertTriangle size={18} />
                          <span>Pilih koreksi data atau pergantian penghuni sebelum melanjutkan.</span>
                        </div>
                      )}
                      {headNameChangeDecision === 'correction' && (
                        <div className="residents-inline-warning">
                          <AlertTriangle size={18} />
                          <span>Koreksi akan menimpa nama pada data keluarga aktif tanpa membuat histori. Gunakan hanya untuk salah ketik atau perbaikan data orang yang sama.<span className="sr-only">Koreksi akan menimpa nama pada household aktif tanpa membuat histori.</span></span>
                        </div>
                      )}
                      {headNameChangeDecision === 'replacement' && (
                        <div className="residents-inline-warning">
                          <AlertTriangle size={18} />
                          <span>Penghuni lama akan ditutup dan tetap tersimpan di histori.</span>
                        </div>
                      )}
                    </div>
                  )}
                  {createPermissionError && (
                    <div className="residents-inline-warning" role="alert">
                      <AlertTriangle size={18} />
                      <span>Perubahan ini tidak dapat dilanjutkan. Hak akses tambahan diperlukan untuk membuat data keluarga aktif baru.<span className="sr-only">Permission residents.create diperlukan untuk membuat household aktif baru.</span></span>
                    </div>
                  )}
                </fieldset>
              ) : (
                <div className="residents-vacant-note">
                  <Home size={21} />
                  <div><strong>Tidak ada data keluarga aktif</strong><span>Data penghuni lama tetap berada di histori saat status rumah menjadi {HOUSE_STATUS_LABELS[status].toLowerCase()}.</span></div>
                </div>
              )}
            </div>

            <footer className="residents-dialog__actions">
              <button type="button" className="residents-button residents-button--ghost" onClick={onCancel}>Batal</button>
              <button
                type="submit"
                className="residents-button residents-button--primary"
                disabled={headChanged && !headNameChangeDecision}
              >
                Tinjau perubahan
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  )
}
