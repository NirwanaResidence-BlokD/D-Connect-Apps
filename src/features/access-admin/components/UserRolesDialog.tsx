import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { wouldRemoveLastSuperadminRole } from '../accessDomain'
import type { AccessAdminSnapshot, AccessProfile } from '../types'
import { AccessDialog } from './AccessDialog'

export function UserRolesDialog({ snapshot, profile, busy, onClose, onSubmit }: {
  snapshot: AccessAdminSnapshot
  profile: AccessProfile
  busy: boolean
  onClose: () => void
  onSubmit: (roleIds: string[]) => Promise<boolean>
}) {
  const [roleIds, setRoleIds] = useState(profile.roleIds)
  const [reviewing, setReviewing] = useState(false)
  const blocksLastSuperadmin = wouldRemoveLastSuperadminRole(snapshot, profile, roleIds)

  function toggle(roleId: string) {
    setReviewing(false)
    setRoleIds((current) => current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId])
  }

  async function save() {
    if (await onSubmit(roleIds)) onClose()
  }

  return (
    <AccessDialog accessibleTitle="Atur role pengurus" busy={busy} description={`${profile.displayName} · ${profile.email}`} eyebrow="Peran akun" onClose={onClose} title="Atur peran pengurus">
      <div className="access-role-picker access-role-picker--dialog">{snapshot.roles.map((role) => <label className={roleIds.includes(role.id) ? 'is-selected' : ''} key={role.id}><input checked={roleIds.includes(role.id)} disabled={busy} onChange={() => toggle(role.id)} type="checkbox" /><ShieldCheck size={17} /><span><strong>{role.name}</strong><small>{role.description}</small></span></label>)}</div>
      {roleIds.length === 0 ? <div className="access-warning"><AlertTriangle size={17} /> Akun harus memiliki minimal satu peran.</div> : null}
      {blocksLastSuperadmin ? <div className="access-warning"><AlertTriangle size={17} /> Peran Superadmin tidak dapat dicabut dari satu-satunya Superadmin aktif.</div> : null}
      {reviewing ? <div className="access-confirm-summary"><strong>Konfirmasi perubahan peran</strong><p>Peran aktif setelah disimpan: {snapshot.roles.filter((role) => roleIds.includes(role.id)).map((role) => role.name).join(', ')}.</p></div> : null}
      <footer className="access-dialog__actions"><button className="access-button access-button--secondary" disabled={busy} onClick={onClose} type="button">Batal</button>{reviewing ? <button aria-label="Ya, simpan role" className="access-button access-button--primary" disabled={busy || blocksLastSuperadmin || roleIds.length === 0} onClick={() => void save()} type="button">{busy ? 'Menyimpan…' : 'Ya, simpan peran'}</button> : <button className="access-button access-button--primary" disabled={blocksLastSuperadmin || roleIds.length === 0} onClick={() => setReviewing(true)} type="button">Tinjau perubahan</button>}</footer>
    </AccessDialog>
  )
}
