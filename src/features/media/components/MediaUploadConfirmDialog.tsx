import { MediaConfirmDialog, type MediaConfirmDetail } from '../MediaConfirmDialog'

export type MediaUploadConfirmDialogProps = {
  files: readonly File[]
  destination: string
  access: string
  busy?: boolean
  description?: string
  extraDetails?: MediaConfirmDetail[]
  onCancel: () => void
  onConfirm: () => void
}

function selectedFileNames(files: readonly File[]) {
  const visibleNames = files.slice(0, 3).map((file) => file.name).join(', ')
  const remaining = files.length - 3
  return remaining > 0 ? `${visibleNames} +${remaining} file lainnya` : visibleNames
}

/** Shared upload review used by the media gallery and module-specific editors. */
export function MediaUploadConfirmDialog({
  files,
  destination,
  access,
  busy = false,
  description = 'File akan dioptimalkan, dibuat menjadi beberapa ukuran WebP, lalu didaftarkan ke Galeri Media.',
  extraDetails = [],
  onCancel,
  onConfirm,
}: MediaUploadConfirmDialogProps) {
  return <MediaConfirmDialog
    busy={busy}
    busyLabel="Mengunggah..."
    confirmLabel="Ya, unggah"
    description={description}
    details={[
      { label: 'File', value: selectedFileNames(files) },
      { label: 'Digunakan untuk', value: destination },
      { label: 'Akses awal', value: access },
      ...extraDetails,
    ]}
    icon="upload"
    onCancel={onCancel}
    onConfirm={onConfirm}
    title={`Unggah ${files.length} media?`}
  />
}
