import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { BrandMark } from '../components/brand/BrandMark'
import { useAuth } from '../features/auth/AuthProvider'

const loginSchema = z.object({
  email: z.string().email('Masukkan alamat email yang valid.'),
  password: z.string().min(8, 'Password minimal 8 karakter.'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const { signIn, enterDemo, configured } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const destination = (location.state as { from?: string } | null)?.from ?? '/dashboard'
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const submit = async (values: LoginValues) => {
    const result = await signIn(values.email, values.password)
    if (result.error) {
      toast.error(result.error)
      return
    }
    navigate(destination, { replace: true })
  }

  const openPreview = () => {
    enterDemo()
    navigate('/dashboard', { replace: true })
  }

  return (
    <main className="login-page" id="main-content">
      <div className="login-page__visual">
        <div className="login-page__pattern" aria-hidden="true" />
        <Link to="/" className="login-back"><ArrowLeft size={17} /> Kembali ke website</Link>
        <div className="login-story">
          <BrandMark inverse />
          <span className="eyebrow eyebrow--light">Dashboard Pengurus</span>
          <h1>Kelola lingkungan dengan lebih tenang dan terstruktur.</h1>
          <p>Satu dashboard untuk administrasi warga, dana kegiatan, agenda, aspirasi, dan arsip komunitas.</p>
          <div className="login-story__points">
            <span><ShieldCheck size={18} /> Akses sesuai peran pengurus</span>
            <span><LockKeyhole size={18} /> Data privat tidak masuk area publik</span>
          </div>
        </div>
        <div className="login-page__quote">“Teknologi yang baik terasa sederhana saat digunakan.”</div>
      </div>

      <div className="login-page__form-wrap">
        <div className="login-mobile-brand"><BrandMark /><Link to="/">Beranda</Link></div>
        <form className="login-card" onSubmit={handleSubmit(submit)} noValidate>
          <div className="login-card__heading"><span>Selamat datang kembali</span><h2>Masuk ke D-Connect</h2><p>Gunakan akun pengurus yang diberikan oleh Superadmin.</p></div>
          <label className="form-field">
            <span>Email</span>
            <div className={errors.email ? 'input-shell input-shell--error' : 'input-shell'}><Mail size={18} /><input type="email" autoComplete="email" placeholder="nama@d-connect.id" {...register('email')} /></div>
            {errors.email && <small className="field-error">{errors.email.message}</small>}
          </label>
          <label className="form-field">
            <span>Password</span>
            <div className={errors.password ? 'input-shell input-shell--error' : 'input-shell'}><LockKeyhole size={18} /><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Minimal 8 karakter" {...register('password')} /><button type="button" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
            {errors.password && <small className="field-error">{errors.password.message}</small>}
          </label>
          <div className="login-card__help"><span>Session maksimal 8 jam</span><span>Lupa password? Hubungi Superadmin.</span></div>
          <button className="button button--primary button--wide button--large" type="submit" disabled={isSubmitting}>{isSubmitting ? <span className="inline-spinner inline-spinner--light" /> : <>Masuk <ArrowRight size={18} /></>}</button>
          {!configured && import.meta.env.DEV && <div className="dev-preview"><span>Supabase belum dikonfigurasi.</span><button type="button" onClick={openPreview}>Buka preview dashboard</button></div>}
        </form>
        <p className="login-legal">Dengan masuk, Anda menyetujui <Link to="/ketentuan-penggunaan">Ketentuan Penggunaan</Link> dan <Link to="/kebijakan-privasi">Kebijakan Privasi</Link>.</p>
      </div>
    </main>
  )
}
