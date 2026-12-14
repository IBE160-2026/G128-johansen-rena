import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTrip } from '../context/TripContext.jsx'
import { DEMO_ORGANIZER_ID, formatDate } from '../lib/core.js'
import { normalizeJoinCode } from '../lib/joinTrip.js'
import { authErrorMessage } from '../lib/auth.js'
import { CONSENT_LABEL, CONSENT_TEXT } from '../lib/mediaRetention.js'
import DemoBanner from '../components/DemoBanner.jsx'
import Turnstile from '../components/Turnstile.jsx'
import useCaptcha from '../hooks/useCaptcha.js'
import { captchaNeeded } from '../lib/turnstile.js'

/** Samtykket til bilder (beslutning 7, 2026-12-03): må hakes av før man blir med, og lagres ikke. */
function Consent({ checked, onChange }) {
  return (
    <div className="consent">
      <p id="consent-text">{CONSENT_TEXT}</p>
      <label className="consent-check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby="consent-text"/><span>{CONSENT_LABEL}</span></label>
    </div>
  )
}

export default function Welcome() {
  const { data, demoMode, demoLogin, join, organizerEmail, error, setError, notMember, userId } = useTrip()
  const [mode, setMode] = useState('participant')
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('') // feil som hører til navnefeltet (for eksempel et navn som er i bruk)
  const nameRef = useRef(null)
  useEffect(() => { if (nameError) nameRef.current?.focus() }, [nameError]) // etter visningen, så feilen leses opp med feltet
  const [params] = useSearchParams()
  const linkCode = normalizeJoinCode(params.get('kode')) // turkoden fra delingslenken (Story 2.7)
  const [code, setCode] = useState(linkCode)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [consent, setConsent] = useState(false)
  const captcha = useCaptcha()
  const needsToken = captchaNeeded({ mode, userId })
  const captchaBlocked = needsToken && captcha.blocked
  const trip = data?.trip

  async function handleSubmit(e) {
    e.preventDefault()
    if (captchaBlocked) return
    setBusy(true)
    setError('')
    setNameError('')
    const token = needsToken ? captcha.token : null
    try {
      if (mode === 'organizer') { await organizerEmail(email, token); setSent(true) }
      else await join(name, code, token)
    } catch (err) {
      if (mode === 'participant' && err.field === 'name') setNameError(err.message)
      else setError(mode === 'organizer' ? authErrorMessage(err) : err.message)
    }
    finally {
      if (token) captcha.reset() // et token kan bare brukes én gang
      setBusy(false)
    }
  }

  return (
    <>
    <DemoBanner />
    <main className="welcome">
      <div className="welcome-panel">
        <div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/>{trip ? <><p className="eyebrow">TURAPP</p><h1>{trip.name}</h1><p>{trip.description}</p><div className="welcome-foot">{formatDate(trip.start_date, { day: 'numeric', month: 'long' }).toUpperCase()} — {formatDate(trip.end_date, { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</div></> : <><p className="eyebrow">DU ER INVITERT</p><h1>Bli med på turen.</h1><p>Skriv inn navnet ditt og koden du fikk av arrangøren.</p></>}</div>
        <div className="welcome-form">
          <span className="eyebrow">VELKOMMEN</span>
          <h2>Din tur starter her.</h2>
          <p className="muted">Alt du trenger for turen, samlet på ett sted.</p>
          {error && <div className="notice danger" role="alert">{error}</div>}
          {notMember && !error && !nameError && <div className="notice" role="status">Du er ikke med på denne turen. Skriv inn navn og kode for å bli med.</div>}
          {demoMode ? (
            <>
              {linkCode && <p className="link-code">Turkode fra lenken: <strong>{linkCode}</strong></p>}
              {linkCode && trip?.join_code && linkCode.toUpperCase() !== trip.join_code && <p className="field-error">Koden stemmer ikke med denne turen.</p>}
              <label htmlFor="demo-member">Velg deltaker</label>
              <select id="demo-member" value={name} onChange={(e) => setName(e.target.value)}><option value="">Velg navn …</option>{(data?.members ?? []).map((member) => <option key={member.id} value={member.user_id}>{member.display_name}</option>)}</select>
              <Consent checked={consent} onChange={setConsent}/>
              <button className="button primary full" disabled={!name || !consent} onClick={() => demoLogin(name)}>Gå inn på turen →</button>
              <button className="button ghost full" onClick={() => demoLogin(DEMO_ORGANIZER_ID)}>Se som arrangør</button>
              <p className="micro">Demomodus: ingen ekte kontoer eller data brukes.</p>
            </>
          ) : (
            <>
              <div className="segmented"><button className={mode === 'participant' ? 'chosen' : ''} onClick={() => setMode('participant')}>Deltaker</button><button className={mode === 'organizer' ? 'chosen' : ''} onClick={() => { setMode('organizer'); setNameError('') }}>Arrangør</button></div>
              {sent ? <div className="notice">Vi har sendt deg en innloggingslenke. Sjekk e-posten din.</div> : (
                <form onSubmit={handleSubmit} className="form-stack">
                  {mode === 'participant' ? <><label htmlFor="name">Ditt navn</label><input id="name" ref={nameRef} value={name} maxLength={50} onChange={(e) => { setName(e.target.value); setNameError('') }} required placeholder="Fornavn" aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? 'name-error' : undefined}/>{nameError && <p className="field-error" id="name-error" role="alert">{nameError}</p>}<label htmlFor="code">Invitasjonskode</label><input id="code" value={code} onChange={(e) => setCode(e.target.value)} required placeholder="Kode fra arrangøren" autoCapitalize="characters" autoComplete="off" spellCheck="false" maxLength={40}/><Consent checked={consent} onChange={setConsent}/></> : <><label htmlFor="email">E-postadresse</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="deg@eksempel.no"/></>}
                  {needsToken && <Turnstile {...captcha.widget}/>}
                  {needsToken && captcha.loadError && <p className="field-error" role="alert">{captcha.loadError}</p>}
                  <button className="button primary full" disabled={busy || captchaBlocked || (mode === 'participant' && !consent)}>{busy ? 'Et øyeblikk …' : mode === 'participant' ? 'Bli med på turen →' : 'Send innloggingslenke →'}</button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </main>
    </>
  )
}
