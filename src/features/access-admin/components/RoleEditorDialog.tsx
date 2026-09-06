import { AlertTriangle, Check, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  groupPermissions,
  normalizePermissionSelection,
  permissionChangeSummary,
  permissionDependencyKeys,
  togglePermissionSelection,
} from '../accessDomain'
import type { AccessPermission, AccessRole, SaveRoleInput } from '../types'
import { AccessDialog } from './AccessDialog'

export function RoleEditorDialog({ role, permissions, canManagePermissions, busy, onClose, onSubmit }: {
  role: AccessRole | null
  permissions: AccessPermission[]
  canManagePermissions: boolean
  busy: boolean
  onClose: () => void
  onSubmit: (input: SaveRoleInput) => Promise<boolean>
}) {
  const [key, setKey] = useState(role?.key ?? '')
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [permissionIds, setPermissionIds] = useState(() => normalizePermissionSelection(role?.permissionIds ?? [], permissions))
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const groups = useMemo(() => groupPermissions(permissions), [permissions])
  const changes = role ? permissionChangeSummary(role, permissionIds, permissions) : {
    added: permissions.filter((permission) => permissionIds.includes(permission.id)),
    removed: [],
  }

  function toggle(permissionId: string) {
    setReviewing(false)
    setPermissionIds((current) => togglePermissionSelection(current, permissionId, permissions))
  }

  function review() {
    if (!/^[a-z][a-z0-9_]*$/.test(key)) return setError('Kode peran hanya boleh berisi huruf kecil, angka, dan garis bawah.')
    if (name.trim().length < 2) return setError('Nama peran minimal 2 karakter.')
    setPermissionIds((current) => normalizePermissionSelection(current, permissions))
    setError(null)
    setReviewing(true)
  }

  async function save() {
    const normalizedPermissionIds = normalizePermissionSelection(permissionIds, permissions)
    if (await onSubmit({ id: role?.id ?? null, key: key.trim(), name: name.trim(), description: description.trim(), permissionIds: normalizedPermissionIds })) onClose()
  }

  return (
    <AccessDialog accessibleTitle={role ? undefined : 'Buat role baru'} busy={busy} description="Peran berisi kumpulan hak akses. Perubahan diterapkan ke seluruh akun yang memakai peran ini." eyebrow="Peran & Hak Akses" onClose={onClose} size="large" title={role ? `Edit ${role.name}` : 'Buat peran baru'}>
      <div className="access-form-grid">
        <label><span>Nama peran</span><input disabled={busy} onChange={(event) => { setName(event.target.value); setReviewing(false) }} value={name} /></label>
        <label><span>Kode peran</span><input disabled={busy || Boolean(role?.isSystem)} onChange={(event) => { setKey(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')); setReviewing(false) }} placeholder="contoh: koordinator_acara" value={key} />{role?.isSystem ? <small>Kode peran bawaan dikunci.</small> : null}</label>
      </div>
      <label className="access-form-field"><span>Deskripsi</span><textarea disabled={busy} onChange={(event) => { setDescription(event.target.value); setReviewing(false) }} rows={3} value={description} /></label>
      {role?.key === 'superadmin' ? <div className="access-password-note"><ShieldCheck size={18} /><span>Superadmin selalu memiliki seluruh hak akses. Daftar berikut hanya untuk dokumentasi dan tidak membatasi aksesnya.</span></div> : null}
      <div className="access-permission-groups">{groups.map((group) => <section key={group.key}><header><span>{group.label}</span><small>{group.permissions.filter((permission) => permissionIds.includes(permission.id)).length}/{group.permissions.length}</small></header><div>{group.permissions.map((permission) => {
        const dependencyKeys = permissionDependencyKeys(permission.id, permissions)
        return <label className={permissionIds.includes(permission.id) ? 'is-selected' : ''} key={permission.id}><input aria-label={permission.key} checked={permissionIds.includes(permission.id)} disabled={busy || !canManagePermissions} onChange={() => toggle(permission.id)} type="checkbox" /><span className="access-permission-check">{permissionIds.includes(permission.id) ? <Check size={13} /> : null}</span><span><strong>{permission.key}</strong><small>{permission.description}</small>{dependencyKeys.length ? <small>Memerlukan: {dependencyKeys.join(', ')}</small> : null}</span></label>
      })}</div></section>)}</div>
      {!canManagePermissions ? <div className="access-warning"><AlertTriangle size={17} /> Hak pengelolaan peran diperlukan untuk mengubah pilihan ini.<code className="sr-only">permissions.manage</code></div> : null}
      {error ? <p className="access-form-error">{error}</p> : null}
      {reviewing ? <div className="access-review-grid"><div><strong>Ditambahkan ({changes.added.length})</strong>{changes.added.length ? changes.added.map((permission) => <span key={permission.id}>+ {permission.key}</span>) : <span>Tidak ada</span>}</div><div><strong>Dicabut ({changes.removed.length})</strong>{changes.removed.length ? changes.removed.map((permission) => <span key={permission.id}>- {permission.key}</span>) : <span>Tidak ada</span>}</div></div> : null}
      <footer className="access-dialog__actions"><button className="access-button access-button--secondary" disabled={busy} onClick={onClose} type="button">Batal</button>{reviewing ? <button className="access-button access-button--primary" disabled={busy} onClick={() => void save()} type="button">{busy ? 'Menyimpan…' : 'Ya, simpan perubahan'}</button> : <button className="access-button access-button--primary" disabled={busy} onClick={review} type="button">Tinjau perubahan</button>}</footer>
    </AccessDialog>
  )
}
