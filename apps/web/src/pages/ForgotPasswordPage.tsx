import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { AuthScene } from '@/features/auth/AuthScene'
import { api, ApiError } from '@/lib/api'
import { describedBy } from '@/lib/forms'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter the email you signed up with.')
      return
    }
    if (password.length < 8) {
      setError('The new password must be at least 8 characters.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await api.setNewPassword({ email, password })
      setDone(true)
      setPassword('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthScene
      verbs={['Gain', 'Earn', 'Save']}
      headlineLabel="Forgot your password? We will help you back in."
      secondLine="We will help you back in."
      intro="Type your email and a new password. The password is changed straight away."
      headerLink={{ to: '/login', hint: 'Remembered it?', label: 'Log in' }}
      cardLabelledBy="forgot-title"
    >
      {done ? (
        <div role="status">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-wine-700">
            <CheckCircle2 className="size-7" aria-hidden="true" />
          </span>
          <h2 id="forgot-title" className="mt-4 text-3xl">
            Password changed
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">You can now log in with your new password.</p>
          <Link to="/login" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-wine-700 hover:underline">
            <ArrowLeft className="size-4 rotate-180" aria-hidden="true" />
            Go to log in
          </Link>
        </div>
      ) : (
        <>
          <h2 id="forgot-title" className="text-3xl">
            Forgot your password?
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Local sample: no email is sent.</p>

          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-semibold">
                Email
              </label>
              <Input
                id="forgot-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError(null)
                }}
                aria-invalid={!!error || undefined}
                aria-describedby={describedBy('forgot-email', error)}
              />
              {error ? (
                <p id="forgot-email-error" role="alert" className="mt-1.5 text-sm font-semibold text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="forgot-password" className="mb-1.5 block text-sm font-semibold">
                New password
              </label>
              <Input
                id="forgot-password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError(null)
                }}
              />
            </div>
            {error ? (
              <p id="forgot-error" role="alert" className="text-sm font-semibold text-destructive">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="press flex h-13 w-full items-center justify-center rounded-[14px] bg-wine-700 text-base font-bold text-wine-on transition-colors hover:bg-wine-600 disabled:opacity-70"
            >
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? 'Saving…' : 'Change password'}
            </button>
          </form>

          <Link to="/login" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-wine-700 hover:underline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to log in
          </Link>
        </>
      )}
    </AuthScene>
  )
}
