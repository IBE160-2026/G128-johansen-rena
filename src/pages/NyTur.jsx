import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useTrip } from '../context/TripContext.jsx'
import DemoBanner from '../components/DemoBanner.jsx'
import useSession from '../hooks/useSession.js'
import { clearRequest, emptyForm, loadForm, saveForm, validateForm } from '../lib/tripRequest.js'
import { generateTrip, saveDraftTrip } from '../lib/api.js'
import { saveDraft } from '../lib/draftStore.js'
import { canRetryGenerate, generateFailureText } from '../lib/generate.js'

const storage = (() => { try { return window.localStorage } catch { return null } })()
const safe = storage ?? { getItem: () => null, setItem: () => { throw new Error('ingen lagring') }, removeItem: () => {} }

const STEP_LABELS = { plan: 'Planlegger turen', content: 'Lager innhold', check: 'Kontrollerer utkastet' }
const STEPS = Object.keys(STEP_LABELS)
// Fast tekst under beskrivelsen (funn 1 fra Oslo-testen): KI-en plasserer postene, og plasseringene kan være unøyaktige
const DESCRIPTION_HELP = 'Jo mer du forteller om området, stedene dere vil innom og hva dere liker å gjøre, desto bedre blir utkastet. Plasseringene til postene er forslag, og du kan flytte dem i utkastet.'

// Story 2.2: skjema for en ny tur. Story 2.3: generering med mock-agenten (demo, lagres i nettleseren).
export default function NyTur() {
  const { isOrganizer } = useTrip()
  if (!isOrganizer) return <Navigate to="/" replace />
  const save = async (req, draft) => (saveDraft(safe, req, draft) ? { ok: true, to: '/utkast' } : { ok: false, code: 'storage' })
  return <NyTurFlow save={save} note="Demo: KI-en er simulert, og destinasjonen er alltid prøveturens" />
}

// Story 2.4: Ny tur i live-modus. Krever innlogget e-postbruker; utkastet lagres som tur med status draft.
export function LiveNyTur() {
  const { session, loading } = useSession()
  const location = useLocation()
  if (loading) return <main className="center-screen"><div className="loader"/><p>Et øyeblikk …</p></main>
  const user = session?.user
  if (!user || user.is_anonymous || !user.email) return <Navigate to={`/logg-inn${location.hash}`} replace />
  const save = async (req, draft) => {
    const result = await saveDraftTrip(draft, req)
    return result.ok ? { ok: true, to: '/mine-turer' } : { ok: false, code: result.error.code }
  }
  return <NyTurFlow save={save} />
}

/** Skjema, Genererer og feiltilstand. `save(req, draft)` lagrer utkastet og gir `{ ok, to }` eller `{ ok: false, code }`. */
function NyTurFlow({ save, note }) {
  const [form, setForm] = useState(() => loadForm(safe))
  const [request, setRequest] = useState(null)
  const [errors, setErrors] = useState({})
  const [hint, setHint] = useState('')
  const [phase, setPhase] = useState('form') // form | working | failed
  const [step, setStep] = useState('plan')
  const [failure, setFailure] = useState('') // feilkode fra genereringen eller lagringen
  const [pending, setPending] = useState(null) // utkast som ble laget, men ikke lagret (SAVE_FAILED)
  const [saving, setSaving] = useState(false) // lagringen er i gang: Avbryt er låst
  const refs = useRef({})
  const abortRef = useRef(null)
  const navigate = useNavigate()
  const { search } = useLocation()
  useEffect(() => () => { abortRef.current?.abort(); abortRef.current = null }, []) // forlater arrangøren siden, avbrytes genereringen

  function change(field, value) {
    const next = { ...form, [field]: value }
    setForm(next)
    saveForm(safe, next)
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined })) // en gammel feil gjelder ikke en ny verdi
    if (field === 'description') setHint('')
  }

  function submit(event) {
    event.preventDefault()
    const result = validateForm(form)
    setErrors(result.errors)
    setHint(result.hint)
    if (!result.request) {
      refs.current[result.firstInvalid]?.focus()
      return
    }
    setRequest(result.request)
    generate(result.request)
  }

  async function generate(req) {
    if (abortRef.current) return // en generering pågår allerede
    const controller = new AbortController()
    abortRef.current = controller
    setStep('plan')
    setPhase('working')
    try {
      const fail = new URLSearchParams(search).get('mock') === 'feil'
      const result = await generateTrip(req, { signal: controller.signal, onStep: setStep, fail })
      if (controller.signal.aborted) { abortRef.current = null; return }
      if (result.ok) {
        await store(req, result.draft)
        return
      }
      setFailure(result.error?.code ?? '')
      abortRef.current = null
      setPhase('failed')
    } catch (error) {
      abortRef.current = null
      if (error?.name === 'AbortError') return
      console.warn('Generering feilet', error)
      setFailure('')
      setPhase('failed')
    }
  }

  /** Lagrer utkastet. Feiler det, beholdes utkastet, så «Prøv igjen» bare lagrer på nytt (ingen ny generering). */
  async function store(req, draft) {
    setSaving(true)
    let saved
    try {
      saved = await save(req, draft)
    } catch (error) {
      console.warn('Lagring feilet', error)
      saved = { ok: false, code: 'SAVE_FAILED' }
    } finally {
      setSaving(false)
    }
    abortRef.current = null
    if (saved.ok) {
      clearRequest(safe)
      saveForm(safe, emptyForm())
      setPending(null)
      navigate(saved.to)
      return
    }
    setPending(draft)
    setFailure(saved.code)
    setPhase('failed')
  }

  async function retrySave() {
    if (saving || !pending) return
    setStep('check')
    setPhase('working')
    await store(request, pending)
  }

  function cancel() { // Avbryt under generering: beskrivelsen er uendret lagret
    abortRef.current?.abort()
    abortRef.current = null
    setPhase('form')
  }

  function backToForm() {
    clearRequest(safe)
    setRequest(null)
    setPending(null)
    setPhase('form')
  }

  const props = (field) => ({
    id: `nytur-${field}`,
    value: form[field],
    ref: (el) => { refs.current[field] = el },
    onChange: (e) => change(field, e.target.value),
    ...(errors[field] ? { 'aria-invalid': true, 'aria-describedby': `nytur-${field}-error` } : {}),
  })
  const Err = ({ field }) => (errors[field] ? <p className="field-error" id={`nytur-${field}-error`} role="alert">{errors[field]}</p> : null)

  if (phase === 'working') {
    const current = STEPS.indexOf(step)
    return (
      <>
        <DemoBanner />
        <main className="start">
          <div className="start-panel">
            <span className="eyebrow">NY TUR</span>
            <h1>Genererer</h1>
            <ol className="progress-steps surface" role="status" aria-live="polite">
              {STEPS.map((s, i) => (
                <li key={s} className={i === current ? 'active' : i < current ? 'done' : ''} {...(i === current ? { 'aria-current': 'step' } : {})}>
                  <span aria-hidden="true">{i < current ? '✓' : i + 1}</span>
                  {STEP_LABELS[s]}
                  <small>{i < current ? ' (ferdig)' : i === current ? ' (pågår nå)' : ' (venter)'}</small>
                </li>
              ))}
            </ol>
            <p>Ikke lukk siden, dette tar litt tid.</p>
            {note && <p className="muted">{note}</p>}
            <button type="button" className="button gold role-button" disabled>Lag utkast</button>
            <button type="button" className="button role-button outline" onClick={cancel} disabled={saving}>Avbryt</button>
          </div>
        </main>
      </>
    )
  }

  if (phase === 'failed') {
    return (
      <>
        <DemoBanner />
        <main className="start">
          <div className="start-panel">
            <span className="eyebrow">NY TUR</span>
            <h1>Utkastet ble ikke laget</h1>
            <p role="alert">{generateFailureText(failure)}</p>
            {canRetryGenerate(failure) && <button type="button" className="button gold role-button" onClick={() => (failure === 'SAVE_FAILED' && pending ? retrySave() : generate(request))}>Prøv igjen</button>}
            {failure === 'UNAUTHORIZED' && <Link className="button gold role-button" to="/logg-inn">Logg inn</Link>}
            <button type="button" className="button role-button outline" onClick={backToForm}>Rediger beskrivelsen</button>
            <Link className="text-link" to="/mine-turer">Til Mine turer</Link>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <DemoBanner />
      <main className="start">
        <div className="start-panel">
          <span className="eyebrow">NY TUR</span>
          <h1>Ny tur</h1>
          <form className="form-stack new-trip-form" onSubmit={submit} noValidate>
            <label htmlFor="nytur-destination">Destinasjon *</label>
            <input type="text" autoComplete="off" {...props('destination')} />
            {Err({ field: 'destination' })}
            <div className="form-columns">
              <div>
                <label htmlFor="nytur-start_date">Fra *</label>
                <input type="date" {...props('start_date')} />
                {Err({ field: 'start_date' })}
              </div>
              <div>
                <label htmlFor="nytur-end_date">Til *</label>
                <input type="date" {...props('end_date')} />
                {Err({ field: 'end_date' })}
              </div>
            </div>
            <label htmlFor="nytur-participant_count">Deltakere *</label>
            <input type="text" inputMode="numeric" {...props('participant_count')} />
            {Err({ field: 'participant_count' })}
            <div className="form-columns">
              <div>
                <label htmlFor="nytur-team_count">Lag (valgfritt)</label>
                <input type="text" inputMode="numeric" {...props('team_count')} />
                {Err({ field: 'team_count' })}
              </div>
              <div>
                <label htmlFor="nytur-post_count">Antall poster (valgfritt)</label>
                <input type="text" inputMode="numeric" {...props('post_count')} />
                {Err({ field: 'post_count' })}
              </div>
            </div>
            <label htmlFor="nytur-description">Beskrivelse *</label>
            <textarea rows={8} {...props('description')} aria-describedby={[errors.description ? 'nytur-description-error' : hint ? 'nytur-description-hint' : '', 'nytur-description-help'].filter(Boolean).join(' ')} />
            {Err({ field: 'description' })}
            {hint && !errors.description && <p className="field-hint" id="nytur-description-hint" role="status">{hint}</p>}
            <p className="field-help" id="nytur-description-help">{DESCRIPTION_HELP}</p>
            <button type="submit" className="button gold role-button" disabled={phase !== 'form'}>Lag utkast</button>
          </form>
          <Link className="text-link" to="/mine-turer">Til Mine turer</Link>
        </div>
      </main>
    </>
  )
}
