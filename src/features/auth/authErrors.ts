type AuthErrorLike = {
  code?: string
  message?: string
}

export function localizeSignInError(error: AuthErrorLike) {
  const code = error.code?.toLowerCase()
  const message = error.message?.toLowerCase() ?? ''

  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'Email atau password tidak sesuai.'
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'Email akun belum dikonfirmasi. Hubungi Superadmin.'
  }
  if (code === 'user_banned' || message.includes('banned')) {
    return 'Akun dinonaktifkan. Hubungi Superadmin.'
  }
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || message.includes('rate limit')) {
    return 'Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.'
  }

  return 'Login belum berhasil. Periksa koneksi lalu coba lagi.'
}
