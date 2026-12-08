import { useState } from 'react'
import { Button, ErrorNote, Label, TextInput } from '../../components/ui'
import { supabase } from '../../lib/supabase'

export function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'link' | 'password'>('link')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const redirect = window.location.origin + window.location.pathname
    const { error } =
      mode === 'link'
        ? await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } })
        : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setError(error)
    else if (mode === 'link') setSent(true)
  }

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent font-serif text-3xl text-white">£</div>
          <h1 className="text-2xl font-semibold">Theatre Budget</h1>
          <p className="mt-1 text-sm text-zinc-500">Build a show budget one card at a time.</p>
        </div>
        {sent ? (
          <div className="rounded-2xl bg-white p-5 text-center ring-1 ring-zinc-200">
            <div className="font-medium">Check your email</div>
            <p className="mt-1 text-sm text-zinc-500">We sent a sign-in link to {email}. Open it on this device.</p>
            <Button variant="ghost" className="mt-3" onClick={() => setSent(false)}>Use a different email</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label>Email</Label>
              <TextInput type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {mode === 'password' && (
              <div>
                <Label>Password</Label>
                <TextInput type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            )}
            <ErrorNote error={error} />
            <Button size="lg" className="w-full" disabled={busy}>
              {mode === 'link' ? 'Email me a sign-in link' : 'Sign in'}
            </Button>
            <button type="button" className="w-full text-center text-sm text-zinc-500" onClick={() => setMode(mode === 'link' ? 'password' : 'link')}>
              {mode === 'link' ? 'Use a password instead' : 'Use a sign-in link instead'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
