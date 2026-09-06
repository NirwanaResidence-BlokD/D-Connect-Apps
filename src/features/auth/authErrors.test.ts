import { describe, expect, it } from 'vitest'
import { localizeSignInError } from './authErrors'

describe('localizeSignInError', () => {
  it('translates invalid credentials without exposing the provider message', () => {
    expect(localizeSignInError({ code: 'invalid_credentials', message: 'Invalid login credentials' }))
      .toBe('Email atau password tidak sesuai.')
  })

  it('explains inactive authentication states in Indonesian', () => {
    expect(localizeSignInError({ code: 'email_not_confirmed' }))
      .toBe('Email akun belum dikonfirmasi. Hubungi Superadmin.')
    expect(localizeSignInError({ code: 'user_banned' }))
      .toBe('Akun dinonaktifkan. Hubungi Superadmin.')
  })

  it('uses a safe localized fallback for unknown provider errors', () => {
    expect(localizeSignInError({ message: 'Unexpected upstream failure details' }))
      .toBe('Login belum berhasil. Periksa koneksi lalu coba lagi.')
  })
})
