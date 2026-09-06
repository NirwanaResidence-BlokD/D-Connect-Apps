import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'

const auth = vi.hoisted(() => ({
  configured: true,
  enterDemo: vi.fn(),
  signIn: vi.fn(),
}))

const toastError = vi.hoisted(() => vi.fn())

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

vi.mock('sonner', () => ({
  toast: { error: toastError },
}))

function renderLogin(from = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard/*" element={<div>Dashboard tujuan</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    auth.signIn.mockReset()
    auth.enterDemo.mockReset()
    toastError.mockReset()
  })

  it('rejects an invalid email and a password shorter than eight characters', async () => {
    renderLogin()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alamat-salah' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pendek' } })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk/ }))

    expect(await screen.findByText('Masukkan alamat email yang valid.')).toBeInTheDocument()
    expect(screen.getByText('Password minimal 8 karakter.')).toBeInTheDocument()
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('submits valid credentials and returns to the originally requested dashboard route', async () => {
    auth.signIn.mockResolvedValue({})
    renderLogin('/dashboard/agenda')

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pengurus@d-connect.id' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'rahasia123' } })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk/ }))

    await waitFor(() => {
      expect(auth.signIn).toHaveBeenCalledWith('pengurus@d-connect.id', 'rahasia123')
    })
    expect(await screen.findByText('Dashboard tujuan')).toBeInTheDocument()
  })

  it('shows an authentication error without leaving the login page', async () => {
    auth.signIn.mockResolvedValue({ error: 'Email atau password salah.' })
    renderLogin()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pengurus@d-connect.id' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'rahasia123' } })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk/ }))

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith('Email atau password salah.')
    })
    expect(screen.getByRole('heading', { name: 'Masuk ke D-Connect' })).toBeInTheDocument()
  })
})
