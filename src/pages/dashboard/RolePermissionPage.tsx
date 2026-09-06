import { AlertCircle, CheckCircle2, LockKeyhole, Plus, RefreshCw, Search, ShieldAlert, ShieldCheck, Trash2, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { accessAdminDemoService } from '../../features/access-admin/accessAdminDemoService'
import { accessAdminService } from '../../features/access-admin/accessAdminService'
import { groupPermissions } from '../../features/access-admin/accessDomain'
import { ConfirmAccessActionDialog } from '../../features/access-admin/components/ConfirmAccessActionDialog'
import { RoleEditorDialog } from '../../features/access-admin/components/RoleEditorDialog'
import type { AccessAdminService, AccessRole, SaveRoleInput } from '../../features/access-admin/types'
import { useAccessAdmin } from '../../features/access-admin/useAccessAdmin'
import { useAuth } from '../../features/auth/AuthProvider'
import './accessAdmin.css'

export function RolePermissionPage({ service }: { service?: AccessAdminService }) {
  const { can, isDemo, isSuperadmin } = useAuth()
  const activeService = service ?? (isDemo ? accessAdminDemoService : accessAdminService)
  const { snapshot, loading, saving, error, notice, reload, mutate, clearNotice } = useAccessAdmin(activeService)
  const [selectedRoleId, setSelectedRoleId] = useState('')
  const [search, setSearch] = useState('')
  const [editingRole, setEditingRole] = useState<AccessRole | null | undefined>(undefined)
  const [deleteRole, setDeleteRole] = useState<AccessRole | null>(null)
  const selectedRole = snapshot.roles.find((role) => role.id === selectedRoleId) ?? snapshot.roles[0]
  const canManageRoles = isSuperadmin && can('roles.manage')
  const canManagePermissions = isSuperadmin && can('permissions.manage')
  const permissionGroups = useMemo(() => groupPermissions(snapshot.permissions).map((group) => ({ ...group, permissions: group.permissions.filter((permission) => permission.key.toLocaleLowerCase('id').includes(search.trim().toLocaleLowerCase('id')) || permission.description.toLocaleLowerCase('id').includes(search.trim().toLocaleLowerCase('id'))) })).filter((group) => group.permissions.length), [search, snapshot.permissions])

  if (loading) return <section className="access-page access-loading" aria-label="Memuat peran dan hak akses"><span /><span /><span /></section>
  if (!isSuperadmin) return <section className="access-state"><ShieldAlert size={32} /><h2>Superadmin diperlukan</h2><p>Peran dan hak akses hanya dapat diubah oleh Superadmin aktif.</p></section>
  if (error && snapshot.roles.length === 0) return <section className="access-state access-state--error"><AlertCircle size={32} /><h2>Peran belum dapat dimuat</h2><p>{error}</p><button className="access-button access-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></section>

  const saveRole = (input: SaveRoleInput) => mutate(() => activeService.saveRole(input), input.id ? 'Peran dan hak akses berhasil diperbarui.' : 'Peran baru berhasil dibuat.')

  return (
    <section className="access-page">
      <header className="access-page-heading"><div><span>Kontrol akses</span><h2>Peran & Hak Akses</h2><p>Susun hak akses pengurus dan tinjau dampaknya sebelum diterapkan.</p></div>{canManageRoles ? <button aria-label="Buat role" className="access-button access-button--primary" onClick={() => setEditingRole(null)} type="button"><Plus size={17} /> Buat peran</button> : null}</header>
      {notice ? <div className="access-alert access-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="access-alert access-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang data" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}
      {selectedRole ? <div className="access-role-layout"><aside className="access-role-sidebar"><header><span>Daftar peran</span><strong>{snapshot.roles.length}</strong></header>{snapshot.roles.map((role) => <button className={role.id === selectedRole.id ? 'is-active' : ''} key={role.id} onClick={() => setSelectedRoleId(role.id)} type="button"><span className="access-role-icon">{role.isSystem ? <LockKeyhole size={17} /> : <ShieldCheck size={17} />}</span><span><strong>{role.name}</strong><small>{role.memberCount} akun · {role.permissionIds.length} hak akses</small></span></button>)}</aside><main className="access-role-detail"><header><div><span>{selectedRole.isSystem ? 'Peran sistem' : 'Peran tambahan'}</span><h3>{selectedRole.name}</h3><p>{selectedRole.description || 'Belum ada deskripsi peran.'}</p></div><div>{canManageRoles ? <button aria-label="Edit role" onClick={() => setEditingRole(selectedRole)} type="button">Edit peran</button> : null}{canManageRoles && !selectedRole.isSystem ? <button className="is-danger" disabled={selectedRole.memberCount > 0} onClick={() => setDeleteRole(selectedRole)} title={selectedRole.memberCount > 0 ? 'Pindahkan semua akun dari peran ini terlebih dahulu.' : undefined} type="button"><Trash2 size={15} /> Hapus</button> : null}</div></header><div className="access-role-metrics"><span><Users size={17} /><strong>{selectedRole.memberCount}</strong> akun</span><span><ShieldCheck size={17} /><strong>{selectedRole.permissionIds.length}</strong> hak akses aktif</span>{selectedRole.key === 'superadmin' ? <span><LockKeyhole size={17} /> Semua hak akses</span> : null}</div><label className="access-permission-search"><Search size={17} /><input aria-label="Cari hak akses" onChange={(event) => setSearch(event.target.value)} placeholder="Cari hak akses atau deskripsi" type="search" value={search} /></label><div className="access-permission-readonly">{permissionGroups.map((group) => <section key={group.key}><header><strong>{group.label}</strong><small>{group.permissions.filter((permission) => selectedRole.permissionIds.includes(permission.id)).length}/{group.permissions.length}</small></header>{group.permissions.map((permission) => <div className={selectedRole.permissionIds.includes(permission.id) || selectedRole.key === 'superadmin' ? 'is-enabled' : ''} key={permission.id}><span><strong>{permission.description}</strong></span><span>{selectedRole.permissionIds.includes(permission.id) || selectedRole.key === 'superadmin' ? 'Aktif' : 'Tidak aktif'}</span></div>)}</section>)}</div></main></div> : <div className="access-empty"><ShieldCheck size={30} /><h3>Belum ada peran</h3><p>Buat peran pertama untuk mulai menyusun hak akses.</p></div>}
      {editingRole !== undefined ? <RoleEditorDialog busy={saving} canManagePermissions={canManagePermissions} onClose={() => setEditingRole(undefined)} onSubmit={saveRole} permissions={snapshot.permissions} role={editingRole} /> : null}
      {deleteRole ? <ConfirmAccessActionDialog accessibleTitle={`Hapus role ${deleteRole.name}?`} busy={saving} confirmation="Peran akan dihapus permanen. Riwayat perubahan tetap menyimpan catatan ini." danger description={deleteRole.description || deleteRole.key} onClose={() => setDeleteRole(null)} onConfirm={() => mutate(() => activeService.deleteRole(deleteRole.id), 'Peran berhasil dihapus.')} title={`Hapus peran ${deleteRole.name}?`} /> : null}
    </section>
  )
}
