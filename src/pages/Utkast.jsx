import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTrip } from '../context/TripContext.jsx'
import DemoBanner from '../components/DemoBanner.jsx'
import DraftEditor from '../components/DraftEditor.jsx'
import useSession from '../hooks/useSession.js'
import useDraftAutosave from '../hooks/useDraftAutosave.js'
import { clearDraft, isCurrentDraft, loadDraft, saveDraft } from '../lib/draftStore.js'
import { canPublish, loadDraftTrip, publishDraft, publishDraftTrip, saveDraftChanges } from '../lib/api.js'
import { livePublishState, runLivePublish } from '../lib/livePublish.js'

const storage = (() => { try { return window.localStorage } catch { return null } })()
const safe = storage ?? { getItem: () => null, setItem: () => { throw new Error('ingen lagring') } }

const STALE_DRAFT = 'Utkastet er publisert eller byttet ut i en annen fane. Last siden på nytt.'

export default function Utkast() {
  const { isOrganizer } = useTrip()
  const [stored] = useState(() => loadDraft(safe))
  const [draft, setDraft] = useState(stored?.draft ?? null)
  const draftRef = useRef(draft)
  const [saved, setSaved] = useState('')
  const [publishError, setPublishError] = useState('')
  const navigate = useNavigate()

  if (!isOrganizer) return <Navigate to="/" replace />

  if (!draft) {
    return (
      <>
        <DemoBanner />
        <main className="start">
          <div className="start-panel">
            <span className="eyebrow">UTKAST</span>
            <h1>Ingen utkast ennå.</h1>
            <Link className="button gold role-button" to="/ny-tur">Lag en ny tur</Link>
          </div>
        </main>
      </>
    )
  }

  /** Alle endringer går hit: nytt utkast i visningen og lagret med en gang. */
  function apply(next) {
    if (next === draftRef.current) return
    // en gammel fane skal ikke lagre et lukket utkast på nytt eller skrive over et nytt
    if (!isCurrentDraft(safe, stored.created_at)) { setPublishError(STALE_DRAFT); return }
    draftRef.current = next
    setDraft(next)
    setPublishError('')
    setSaved(saveDraft(safe, stored.request, next, new Date(stored.created_at ?? Date.now())) ? 'Lagret' : 'Kunne ikke lagre')
  }
  /** Publiserer etter bekreftelse. Utkastet tømmes først når turen er lagret. */
  function publish() {
    if (!canPublish(draftRef.current)) return
    if (!window.confirm('Publisere turen? Den får turkode, lenke og QR-kode (i demo virker de bare i denne nettleseren), og utkastet lukkes. Du kan ikke angre publiseringen.')) return
    if (!isCurrentDraft(safe, stored.created_at)) { setPublishError(STALE_DRAFT); return } // sjekkes etter bekreftelsen
    const result = publishDraft(safe, draftRef.current, stored.request)
    if (!result.ok) {
      setPublishError(result.error === 'STORAGE_FAILED'
        ? 'Turen kunne ikke lagres. Lagringen i nettleseren kan være full eller sperret. Fjern noen bilder i demoen og prøv igjen. Utkastet ditt er beholdt.'
        : 'Turen kunne ikke publiseres. Prøv igjen. Utkastet ditt er beholdt.')
      return
    }
    clearDraft(safe)
    navigate(`/del/${result.data.trip.slug}`, { replace: true })
  }
  const update = (fn) => apply(fn(draftRef.current))

  return (
    <>
      <DemoBanner />
      <DraftEditor draft={draft} update={update} intro="Demo: KI-en er simulert, og destinasjonen er alltid prøveturens. Endringer lagres med en gang."
        participantCount={stored.request?.participant_count} saveStatus={saved} publishAllowed={canPublish(draft)} onPublish={publish} publishError={publishError} />
    </>
  )
}

const LIVE_STATUS = { '': '', saving: 'Lagrer …', saved: 'Lagret' }

/** Utkast i live (Story 2.5): henter utkastet fra databasen på slug og lagrer hver endring i raden som ble endret. */
export function LiveUtkast() {
  const { slug } = useParams()
  const { session, loading } = useSession()
  const userId = session?.user && !session.user.is_anonymous ? session.user.id : null
  const [result, setResult] = useState({ key: null, draft: null, error: '' })
  const key = userId ? `${userId}/${slug}` : null

  useEffect(() => {
    if (!key) return undefined
    let active = true
    loadDraftTrip(slug).then((res) => {
      if (!active) return
      setResult(res.ok ? { key, draft: res.data, error: '' } : { key, draft: null, error: res.error.code })
    })
    return () => { active = false }
  }, [key, slug])

  if (loading) return <main className="center-screen"><div className="loader"/><p>Et øyeblikk …</p></main>
  if (!userId) return <Navigate to="/logg-inn" replace />
  if (result.key !== key) return <main className="center-screen"><div className="loader"/><p>Henter utkastet …</p></main>
  if (!result.draft) {
    return (
      <main className="start">
        <div className="start-panel">
          <span className="eyebrow">UTKAST</span>
          <h1>{result.error === 'LOAD_FAILED' ? 'Kunne ikke hente utkastet.' : 'Fant ikke utkastet.'}</h1>
          {result.error === 'LOAD_FAILED' && <p>Sjekk nettet og last siden på nytt.</p>}
          <Link className="text-link" to="/mine-turer">Til Mine turer</Link>
        </div>
      </main>
    )
  }
  return <LiveDraft key={key} initial={result.draft} />
}

function LiveDraft({ initial }) {
  const { draft, update, held, status, pending, retry, settle } = useDraftAutosave(initial, saveDraftChanges)
  const navigate = useNavigate()
  const [publishing, setPublishing] = useState(false)
  const [published, setPublished] = useState(false) // en annen fane har publisert turen: siden blir skrivebeskyttet
  const [publishError, setPublishError] = useState(null)
  const heldCount = Object.values(held).reduce((n, list) => n + list.length, 0)
  const statusText = [LIVE_STATUS[status] ?? '', heldCount > 0 ? `${heldCount} felt er ikke lagret.` : ''].filter(Boolean).join(' ')
  const saveError = status === 'error'
    ? <div className="draft-save-error"><p className="field-error" role="alert">Endringen ble ikke lagret. Sjekk nettet og prøv igjen.</p><button type="button" className="button outline small" onClick={retry}>Prøv igjen</button></div>
    : status === 'gone' ? <p className="field-error" role="alert">Endringen ble ikke lagret. Utkastet finnes ikke lenger, eller du har ikke tilgang. Last siden på nytt.</p> : null
  const { allowed: publishAllowed, note: publishNote } = livePublishState({ draft, pending, status, heldCount, publishing, published })
  const sharePath = `/del/${encodeURIComponent(draft.trip.slug)}`

  /** Lagrer det som venter, ber om bekreftelse og publiserer (Story 2.7 live). Utkastet beholdes ved feil. */
  async function publish() {
    if (!publishAllowed) return
    setPublishError(null)
    setPublishing(true)
    try {
      const outcome = await runLivePublish({
        settle,
        confirm: () => window.confirm('Publisere turen? Den får turkode, lenke og QR-kode. Du kan ikke angre publiseringen. Destinasjonen er fortsatt hemmelig for deltakerne til du viser den i Admin.'),
        publish: publishDraftTrip,
      })
      if (outcome === 'published') { navigate(sharePath, { replace: true }); return }
      if (outcome === 'cancelled') return
      if (outcome === 'unsaved') setPublishError('Alle endringer må være lagret og uten feil før turen kan publiseres.')
      else if (outcome === 'ALREADY_PUBLISHED') {
        setPublished(true)
        setPublishError(<>Turen er alt publisert. <Link className="text-link" to={sharePath}>Til delingssiden</Link></>)
      } else if (outcome === 'NOT_FOUND') setPublishError('Fant ikke turen, eller du har ikke tilgang. Last siden på nytt.')
      else setPublishError('Kunne ikke publisere. Prøv igjen.')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <DraftEditor draft={draft} update={update} held={held} intro="Endringer lagres med en gang." readOnly={status === 'gone' || publishing || published}
      saveStatus={statusText} saveError={saveError} publishAllowed={publishAllowed} onPublish={publish} publishNote={publishNote} publishError={publishError} />
  )
}
