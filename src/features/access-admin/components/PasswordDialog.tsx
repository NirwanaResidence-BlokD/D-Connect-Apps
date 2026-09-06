import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AccessDialog } from './AccessDialog'

export function PasswordDialog({ title, description, busy, onClose, onSubmit }: {
  title: string
  description: string
  busy: boolean
  onClose: () => void
  onSubmit: (password: string) => Promise<boolean>
}) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState(false)

  function review(event: FormEvent) {
    event.preventDefault()
    if (password.length < 8 || password.length > 128) return setError('Password harus terdiri dari 8 sampai 128 karakter.')
    if (password !== confirmation) return setError('Konfirmasi password tidak sama.')
    setError(null)
    setReviewing(true)
  }

  async function confirm() {
    if (await onSubmit(password)) onClose()
  }

  if (reviewing) {
    return (
      <AccessDialog busy={busy} description="Periksa akibat perubahan sebelum password baru diterapkan." eyebrow="Konfirmasi keamanan" onClose={() => setReviewing(false)} title={title}>
        <div className="access-confirm-summary"><ShieldCheck size={18} /><span>Password baru akan langsung menggantikan password akun. Nilainya tidak ditampilkan kembali dan tidak dicatat dalam riwayat perubahan.</span></div>
        <footer className="access-dialog__actions"><button className="access-button access-button--secondary" disabled={busy} onClick={() => setReviewing(false)} type="button">Kembali mengedit</button><button className="access-button access-button--primary" disabled={busy} onClick={() => void confirm()} type="button">{busy ? 'Menyimpan...' : 'Ya, simpan password baru'}</button></footer>
      </AccessDialog>
    )
  }

  return (
    <AccessDialog busy={busy} description={description} eyebrow="Keamanan akun" onClose={onClose} title={title}>
      <form className="access-form" onSubmit={review}>
        <div className="access-password-note"><ShieldCheck size={18} /><span>Password tidak pernah disimpan di database aplikasi atau riwayat perubahan.</span></div>
        <label><span>Password baru</span><div className="access-password-control"><KeyRound size={17} /><input autoComplete="new-password" disabled={busy} onChange={(event) => { setPassword(event.target.value); setError(null) }} type={show ? 'text' : 'password'} value={password} /><button aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShow((value) => !value)} type="button">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
        <label><span>Konfirmasi password</span><input autoComplete="new-password" disabled={busy} onChange={(event) => { setConfirmation(event.target.value); setError(null) }} type={show ? 'text' : 'password'} value={confirmation} /></label>
        {error ? <p className="access-form-error">{error}</p> : null}
        <footer className="access-dialog__actions"><button className="access-button access-button--secondary" disabled={busy} onClick={onClose} type="button">Batal</button><button className="access-button access-button--primary" disabled={busy} type="submit">Tinjau perubahan</button></footer>
      </form>
    </AccessDialog>
  )
}
