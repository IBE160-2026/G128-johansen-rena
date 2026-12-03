import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import useSession from '../hooks/useSession.js'
import { sendMagicLink } from '../lib/api.js'
import { authErrorMessage, validateEmail } from '../lib/auth.js'
import useCaptcha from '../hooks/useCaptcha.js'
import Turnstile from '../components/Turnstile.jsx'

// Innlogging for arrangøren i live-modus (Story 2.1): e-post og magisk lenke tilbake til Mine turer.
export default function Login() {
  const { session, loading } = useSession()
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const captcha = useCaptcha()

  // En utløpt eller brukt lenke kommer tilbake med #error_code=… i adressen.
  useEffect(() => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get('error_code')
    if (code) setError(authErrorMessage({ code }))
  }, [])

  if (!loading && session?.user && !session.user.is_anonymous) return <Navigate to="/mine-turer" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const problem = validateEmail(email)
    setFieldError(problem)
    if (problem || captcha.blocked) return
    setBusy(true)
    try {
      await sendMagicLink(email, `${window.location.origin}/mine-turer`, captcha.token)
      setSent(true)
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      captcha.reset() // et token kan bare brukes én gang
      setBusy(false)
    }
  }

  return (
    <main className="start">
      <div className="start-panel">
        <span className="eyebrow">ARRANGØR</span>
        <h1>Logg inn.</h1>
        {sent ? (
          <>
            <div className="notice" role="status">Vi har sendt deg en innloggingslenke. Sjekk e-posten din.</div>
            <button type="button" className="button outline full role-button" onClick={() => setSent(false)}>Send på nytt eller bytt e-post</button>
          </>
        ) : (
          <>
            <p className="muted">Bare inviterte arrangører kan logge inn. Vi sender deg en lenke på e-post, du trenger ikke passord.</p>
            {error && <div className="notice danger" role="alert">{error}</div>}
            <form onSubmit={handleSubmit} className="form-stack" noValidate>
              <label htmlFor="login-email">E-postadresse</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (fieldError) setFieldError('') }}
                placeholder="deg@eksempel.no"
                aria-invalid={fieldError ? 'true' : undefined}
                aria-describedby={fieldError ? 'login-email-error' : undefined}
              />
              {fieldError && <p id="login-email-error" className="field-error" role="alert">{fieldError}</p>}
              <Turnstile {...captcha.widget}/>
              {captcha.loadError && <p className="field-error" role="alert">{captcha.loadError}</p>}
              <button type="submit" className="button primary full role-button" disabled={busy || captcha.blocked}>{busy ? 'Et øyeblikk …' : 'Send lenke'}</button>
            </form>
          </>
        )}
        <Link className="text-link" to="/">Til start</Link>
      </div>
    </main>
  )
}
