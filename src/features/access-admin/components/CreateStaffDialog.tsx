import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import type { AccessRole, CreateStaffInput } from '../types'
import { AccessDialog } from './AccessDialog'

const schema = z.object({
  displayName: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(80),
  email: z.string().trim().email('Email tidak valid.').max(254),
  password: z.string().min(8, 'Password minimal 8 karakter.').max(128),
  confirmPassword: z.string(),
  roleIds: z.array(z.string()).min(1, 'Pilih minimal satu peran.'),
}).refine((value) => value.password === value.confirmPassword, {
  message: 'Konfirmasi password tidak sama.', path: ['confirmPassword'],
})

export function CreateStaffDialog({ roles, busy, onClose, onSubmit }: {
  roles: AccessRole[]
  busy: boolean
  onClose: () => void
  onSubmit: (input: CreateStaffInput) => Promise<boolean>
}) {
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [roleIds, setRoleIds] = useState<string[]>([])
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reviewInput, setReviewInput] = useState<CreateStaffInput | null>(null)

  function review(event: FormEvent) {
    event.preventDefault()
    const result = schema.safeParse({ displayName, email, password, confirmPassword, roleIds })
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message])))
      return
    }
    setErrors({})
    setReviewInput({ displayName: result.data.displayName, email: result.data.email, password: result.data.password, roleIds: result.data.roleIds })
  }

  async function confirm() {
    if (reviewInput && await onSubmit(reviewInput)) onClose()
  }

  function toggleRole(roleId: string) {
    setReviewInput(null)
    setRoleIds((current) => current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId])
  }

  return (
    <AccessDialog busy={busy} description="Gunakan kata sandi akhir. D-Connect tidak mengirim data masuk sementara melalui email." eyebrow="Akun pengurus" onClose={onClose} size="large" title="Tambah akun baru">
      <form className="access-form" onSubmit={review}>
        <div className="access-form-grid">
          <label><span>Nama pengurus</span><input disabled={busy} onChange={(event) => { setDisplayName(event.target.value); setReviewInput(null) }} placeholder="Contoh: Sekretaris Blok D" value={displayName} />{errors.displayName ? <small>{errors.displayName}</small> : null}</label>
          <label><span>Email</span><input disabled={busy} onChange={(event) => { setEmail(event.target.value); setReviewInput(null) }} placeholder="nama@example.com" type="email" value={email} />{errors.email ? <small>{errors.email}</small> : null}</label>
          <label><span>Password final</span><div className="access-password-control"><input disabled={busy} onChange={(event) => { setPassword(event.target.value); setReviewInput(null) }} type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShowPassword((value) => !value)} type="button">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{errors.password ? <small>{errors.password}</small> : null}</label>
          <label><span>Konfirmasi password</span><input disabled={busy} onChange={(event) => { setConfirmPassword(event.target.value); setReviewInput(null) }} type={showPassword ? 'text' : 'password'} value={confirmPassword} />{errors.confirmPassword ? <small>{errors.confirmPassword}</small> : null}</label>
        </div>
        <fieldset className="access-role-picker"><legend>Peran awal</legend><div>{roles.map((role) => <label className={roleIds.includes(role.id) ? 'is-selected' : ''} key={role.id}><input checked={roleIds.includes(role.id)} disabled={busy} onChange={() => toggleRole(role.id)} type="checkbox" /><ShieldCheck size={17} /><span><strong>{role.name}</strong><small>{role.description}</small></span></label>)}</div>{errors.roleIds ? <small>{errors.roleIds}</small> : null}</fieldset>
        {reviewInput ? <div className="access-confirm-summary"><strong>Konfirmasi akun pengurus</strong><p>Nama: {reviewInput.displayName}</p><p>Email: {reviewInput.email}</p><p>Peran awal: {roles.filter((role) => reviewInput.roleIds.includes(role.id)).map((role) => role.name).join(', ')}.<span className="sr-only">Role awal: {roles.filter((role) => reviewInput.roleIds.includes(role.id)).map((role) => role.name).join(', ')}.</span></p><p>Kata sandi akhir akan langsung berlaku setelah akun dibuat.</p></div> : null}
        <footer className="access-dialog__actions"><button className="access-button access-button--secondary" disabled={busy} onClick={onClose} type="button">Batal</button>{reviewInput ? <button className="access-button access-button--primary" disabled={busy} onClick={() => void confirm()} type="button">{busy ? 'Membuat akun...' : 'Ya, buat akun'}</button> : <button className="access-button access-button--primary" disabled={busy} type="submit">Tinjau akun</button>}</footer>
      </form>
    </AccessDialog>
  )
}
