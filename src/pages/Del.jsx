import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { useTrip } from '../context/TripContext.jsx'
import DemoBanner from '../components/DemoBanner.jsx'
import useSession from '../hooks/useSession.js'
import { loadPublished, loadShare } from '../lib/api.js'
import { shareDestinationNote, tripPath } from '../lib/core.js'

const storage = (() => { try { return window.localStorage } catch { return null } })()

// Story 2.7: delingssiden for en publisert tur i demo-modus.
export default function Del() {
  const { isOrganizer } = useTrip()
  const { slug } = useParams()
  const published = useMemo(() => loadPublished(storage, slug), [slug])
  const trip = published?.trip ?? null

  if (!isOrganizer) return <Navigate to="/" replace />

  return (
    <>
      <DemoBanner />
      {trip
        ? <ShareView name={trip.name} slug={trip.slug} code={trip.join_code}
            note={`I demo spilles turen med fiktive deltakere (${published.members.length}) i denne nettleseren. På en ekte tur blir deltakerne med fra sine egne telefoner.`} />
        : <ShareMessage title="Fant ikke turen." text="Sjekk adressen, eller finn turen i Mine turer." />}
    </>
  )
}

// Story 2.7 live: delingssiden henter turen og turkoden fra databasen. Bare turens arrangør får dem.
export function LiveDel() {
  const { slug } = useParams()
  const { session, loading, error: sessionError } = useSession()
  const userId = session?.user && !session.user.is_anonymous ? session.user.id : null
  const key = userId ? `${userId}/${slug}` : null
  const [result, setResult] = useState({ key: null, data: null, error: '' })

  useEffect(() => {
    if (!key) return undefined
    let active = true
    loadShare(slug).then((res) => {
      if (active) setResult(res.ok ? { key, data: res.data, error: '' } : { key, data: null, error: res.error.code })
    })
    return () => { active = false }
  }, [key, slug])

  if (loading) return <main className="center-screen"><div className="loader"/><p>Et øyeblikk …</p></main>
  if (!userId && sessionError) return <ShareMessage title="Kunne ikke hente turen." text="Sjekk nettet og last siden på nytt." />
  if (!userId) return <ShareMessage title="Fant ikke turen." text="Logg inn som arrangør av turen for å se turkoden." />
  if (result.key !== key) return <main className="center-screen"><div className="loader"/><p>Henter turen …</p></main>
  if (!result.data) {
    return result.error === 'LOAD_FAILED'
      ? <ShareMessage title="Kunne ikke hente turen." text="Sjekk nettet og last siden på nytt." />
      : <ShareMessage title="Fant ikke turen." text="Sjekk adressen, eller finn turen i Mine turer." />
  }
  const { trip, code } = result.data
  return <ShareView name={trip.name} slug={trip.slug} code={code}
    note={shareDestinationNote(trip.destination_revealed)} />
}

function ShareMessage({ title, text }) {
  return (
    <main className="start">
      <div className="start-panel">
        <h1>{title}</h1>
        <p>{text}</p>
        <Link className="text-link" to="/mine-turer">Til Mine turer</Link>
      </div>
    </main>
  )
}

/** Visningen som demo og live deler: turkode, lenke som forhåndsutfyller koden, og QR-kode. */
function ShareView({ name, slug, code, note }) {
  const link = `${window.location.origin}${tripPath(slug)}?kode=${encodeURIComponent(code)}`
  const [qr, setQr] = useState({ link: '', url: '', failed: false })
  const [copied, setCopied] = useState('') // '' | ok | failed

  // QR-koden lages i nettleseren. Ingenting sendes ut.
  useEffect(() => {
    let active = true
    QRCode.toDataURL(link, { width: 480, margin: 4, errorCorrectionLevel: 'M' })
      .then((url) => { if (active) setQr({ link, url, failed: false }) })
      .catch(() => { if (active) setQr({ link, url: '', failed: true }) })
    return () => { active = false }
  }, [link])

  async function copy() {
    setCopied('')
    try { await navigator.clipboard.writeText(link); setCopied('ok') }
    catch { setCopied('failed') } // utklippstavlen finnes ikke over http på LAN-IP, eller tilgangen er nektet
  }

  const current = qr.link === link ? qr : null

  return (
    <main className="start">
      <div className="start-panel">
        <span className="eyebrow">DEL TUREN</span>
        <h1>{name}</h1>
        <p role="status">Turen er publisert.</p>
        <section className="surface share-card">
          <h2>Turkode</h2>
          <p className="share-code">{code}</p>
          <h2>Lenke</h2>
          <p className="share-link">{link}</p>
          <button type="button" className="button outline role-button" onClick={copy}>Kopier lenke</button>
          {copied === 'ok' && <p className="save-status" role="status">Lenken er kopiert.</p>}
          {copied === 'failed' && <p className="field-error" role="alert">Kunne ikke kopiere. Marker lenken over og kopier den selv.</p>}
          {current?.url && <img className="share-qr" src={current.url} width="240" height="240" alt={`QR-kode med lenken til turen ${name}`} />}
          {current?.failed && <p className="field-error" role="alert">Kunne ikke lage QR-koden. Bruk lenken i stedet.</p>}
        </section>
        <p className="muted">{note}</p>
        <Link className="button gold role-button" to={tripPath(slug)}>Åpne turen</Link>
        <Link className="button outline role-button" to={tripPath(slug, 'admin')}>Til Admin</Link>
        <Link className="text-link" to="/mine-turer">Til Mine turer</Link>
      </div>
    </main>
  )
}
