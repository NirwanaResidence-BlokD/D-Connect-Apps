import { CustomSelect } from '../../components/form/CustomSelect'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, KeyRound, Plus, RefreshCw, Search, ShieldAlert, ShieldCheck, UserCheck, UserRoundCog, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { accessAdminDemoService } from '../../features/access-admin/accessAdminDemoService'
import { accessAdminService } from '../../features/access-admin/accessAdminService'
import { isLastActiveSuperadmin, roleNames } from '../../features/access-admin/accessDomain'
import { ConfirmAccessActionDialog } from '../../features/access-admin/components/ConfirmAccessActionDialog'
import { CreateStaffDialog } from '../../features/access-admin/components/CreateStaffDialog'
import { PasswordDialog } from '../../features/access-admin/components/PasswordDialog'
import { UserRolesDialog } from '../../features/access-admin/components/UserRolesDialog'
import type { AccessAdminService, AccessProfile, CreateStaffInput } from '../../features/access-admin/types'
import { useAccessAdmin } from '../../features/access-admin/useAccessAdmin'
import { useAuth } from '../../features/auth/AuthProvider'
import { formatWibDate } from '../../lib/utils'
import './accessAdmin.css'

type AccountAction = { profile: AccessProfile; nextActive: boolean } | null
type ProfileSortOrder = 'name_asc' | 'created_desc' | 'status'
const PAGE_SIZE = 10

export function UserRolePage({ service }: { service?: AccessAdminService }) {
  const { can, isDemo, isSuperadmin, user } = useAuth()
  const activeService = service ?? (isDemo ? accessAdminDemoService : accessAdminService)
  const { snapshot, loading, saving, error, notice, reload, mutate, clearNotice } = useAccessAdmin(activeService)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [sortOrder, setSortOrder] = useState<ProfileSortOrder>('name_asc')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [rolesProfile, setRolesProfile] = useState<AccessProfile | null>(null)
  const [resetProfile, setResetProfile] = useState<AccessProfile | null>(null)
  const [accountAction, setAccountAction] = useState<AccountAction>(null)
  const [selfPasswordOpen, setSelfPasswordOpen] = useState(false)
  const canManageUsers = isSuperadmin && can('users.manage')
  const canManageRoles = isSuperadmin && can('roles.manage')

  const profiles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id')
    const matches = snapshot.profiles.filter((profile) => {
      const matchesSearch = !query || profile.displayName.toLocaleLowerCase('id').includes(query) || profile.email.toLocaleLowerCase('id').includes(query)
      const matchesStatus = status === 'all' || (status === 'active' ? profile.isActive : !profile.isActive)
      return matchesSearch && matchesStatus
    })
    return matches.sort((left, right) => {
      const byName = left.displayName.localeCompare(right.displayName, 'id')
      if (sortOrder === 'created_desc') return right.createdAt.localeCompare(left.createdAt) || byName
      if (sortOrder === 'status') return Number(right.isActive) - Number(left.isActive) || byName
      return byName
    })
  }, [search, snapshot.profiles, sortOrder, status])
  const pageCount = Math.max(1, Math.ceil(profiles.length / PAGE_SIZE))
  const activePage = Math.min(page, pageCount)
  const visibleProfiles = profiles.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)

  if (loading) return <section className="access-page access-loading" aria-label="Memuat akun pengurus"><span /><span /><span /></section>
  if (!isSuperadmin) return <section className="access-state"><ShieldAlert size={32} /><h2>Superadmin diperlukan</h2><p>Administrasi akun dan peran hanya dapat dilakukan oleh Superadmin aktif.</p></section>
  if (error && snapshot.profiles.length === 0) return <section className="access-state access-state--error"><AlertCircle size={32} /><h2>Data akun belum dapat dimuat</h2><p>{error}</p><button className="access-button access-button--primary" onClick={() => void reload()} type="button"><RefreshCw size={17} /> Coba lagi</button></section>

  const createStaff = (input: CreateStaffInput) => mutate(() => activeService.createStaff(input), 'Akun pengurus berhasil dibuat.')

  return (
    <section className="access-page">
      <header className="access-page-heading"><div><span>Administrasi akun</span><h2>Akun & Peran</h2><p>Kelola akun pengurus, status aktif, kata sandi, dan peran.</p></div><div><button aria-label="Ganti password saya" className="access-button access-button--secondary" onClick={() => setSelfPasswordOpen(true)} type="button"><KeyRound size={16} /> Ganti kata sandi saya</button>{canManageUsers ? <button className="access-button access-button--primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={17} /> Tambah akun</button> : null}</div></header>
      {notice ? <div className="access-alert access-alert--success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button aria-label="Tutup pemberitahuan" onClick={clearNotice} type="button"><X size={16} /></button></div> : null}
      {error ? <div className="access-alert access-alert--error" role="alert"><AlertCircle size={18} /><span>{error}</span><button aria-label="Muat ulang data" onClick={() => void reload()} type="button"><RefreshCw size={16} /></button></div> : null}

      <div className="access-overview-grid"><article><UserRoundCog size={22} /><div><span>Total akun</span><strong>{snapshot.profiles.length}</strong></div></article><article><UserCheck size={22} /><div><span>Akun aktif</span><strong>{snapshot.profiles.filter((profile) => profile.isActive).length}</strong></div></article><article><ShieldCheck size={22} /><div><span>Superadmin aktif</span><strong>{snapshot.activeSuperadminCount}</strong></div></article></div>

      <section className="access-panel"><header className="access-panel-toolbar"><label><Search size={17} /><input aria-label="Cari akun pengurus" onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Cari nama atau email" type="search" value={search} /></label><div><CustomSelect aria-label="Filter status akun" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1) }} value={status}><option value="all">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option></CustomSelect><CustomSelect aria-label="Urutkan akun pengurus" onChange={(event) => { setSortOrder(event.target.value as ProfileSortOrder); setPage(1) }} value={sortOrder}><option value="name_asc">Nama pengurus</option><option value="created_desc">Terbaru dibuat</option><option value="status">Status aktif</option></CustomSelect></div></header>
        {profiles.length === 0 ? <div className="access-empty"><UserRoundCog size={30} /><h3>Akun tidak ditemukan</h3><p>Ubah pencarian atau filter status untuk melihat akun lain.</p></div> : <><div className="access-table-wrap"><table className="access-table"><thead><tr><th>Pengurus</th><th>Peran</th><th>Status</th><th>Dibuat</th><th><span className="sr-only">Aksi</span></th></tr></thead><tbody>{visibleProfiles.map((profile) => { const lastSuperadmin = isLastActiveSuperadmin(snapshot, profile); return <tr key={profile.id}><td data-label="Pengurus"><strong>{profile.displayName}</strong><small>{profile.email}{profile.id === user?.id ? ' · Anda' : ''}</small></td><td data-label="Peran"><span>{roleNames(profile, snapshot.roles)}</span></td><td data-label="Status"><span className={profile.isActive ? 'access-status access-status--active' : 'access-status access-status--inactive'}>{profile.isActive ? 'Aktif' : 'Nonaktif'}</span>{lastSuperadmin ? <small>Satu-satunya Superadmin aktif</small> : null}</td><td data-label="Dibuat"><span>{formatWibDate(profile.createdAt)}</span></td><td className="access-table-actions"><div>{canManageRoles ? <button aria-label="Atur role" onClick={() => setRolesProfile(profile)} type="button">Atur peran</button> : null}{canManageUsers ? <button aria-label="Reset password" onClick={() => setResetProfile(profile)} type="button">Atur ulang kata sandi</button> : null}{canManageUsers ? <button className={profile.isActive ? 'is-danger' : ''} disabled={lastSuperadmin} onClick={() => setAccountAction({ profile, nextActive: !profile.isActive })} title={lastSuperadmin ? 'Minimal satu Superadmin aktif harus tetap tersedia.' : undefined} type="button">{profile.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button> : null}</div></td></tr>})}</tbody></table></div><nav aria-label="Pagination akun dan peran" className="access-pagination"><span>Halaman {activePage} dari {pageCount} - {profiles.length} akun</span><div><button aria-label="Halaman akun sebelumnya" disabled={activePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={17} /></button><button aria-label="Halaman akun berikutnya" disabled={activePage === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} type="button"><ChevronRight size={17} /></button></div></nav></>}
      </section>

      {createOpen ? <CreateStaffDialog busy={saving} onClose={() => setCreateOpen(false)} onSubmit={createStaff} roles={snapshot.roles} /> : null}
      {rolesProfile ? <UserRolesDialog busy={saving} onClose={() => setRolesProfile(null)} onSubmit={(roleIds) => mutate(() => activeService.setStaffRoles(rolesProfile.id, roleIds), 'Role akun berhasil diperbarui.')} profile={rolesProfile} snapshot={snapshot} /> : null}
      {resetProfile ? <PasswordDialog busy={saving} description={`Tetapkan password final baru untuk ${resetProfile.displayName}.`} onClose={() => setResetProfile(null)} onSubmit={(password) => mutate(() => activeService.resetStaffPassword(resetProfile.id, password), 'Password akun berhasil direset.')} title="Reset password pengurus" /> : null}
      {selfPasswordOpen ? <PasswordDialog busy={saving} description="Password baru langsung berlaku untuk akun yang sedang Anda gunakan." onClose={() => setSelfPasswordOpen(false)} onSubmit={(password) => mutate(() => activeService.changeOwnPassword(password), 'Password Anda berhasil diperbarui.')} title="Ganti password saya" /> : null}
      {accountAction ? <ConfirmAccessActionDialog busy={saving} confirmation={accountAction.nextActive ? 'Akun dapat kembali login dan menggunakan hak akses dari peran yang dimilikinya.' : 'Sesi aktif akan kehilangan akses data saat pemeriksaan hak akses berikutnya.'} danger={!accountAction.nextActive} description={`${accountAction.profile.displayName} · ${accountAction.profile.email}`} onClose={() => setAccountAction(null)} onConfirm={() => mutate(() => activeService.setAccountActive(accountAction.profile.id, accountAction.nextActive), accountAction.nextActive ? 'Akun berhasil diaktifkan.' : 'Akun berhasil dinonaktifkan.')} title={accountAction.nextActive ? 'Aktifkan akun?' : 'Nonaktifkan akun?'} /> : null}
    </section>
  )
}
