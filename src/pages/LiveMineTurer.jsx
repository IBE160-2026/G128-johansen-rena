import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import useSession from '../hooks/useSession.js'
import { listMyTrips, signOutUser } from '../lib/api.js'
import { formatDate, openTripPath } from '../lib/core.js'

// Mine turer i live-modus (Story 2.1): turene der brukeren er arrangør. «Ny tur» (Story 2.4) lager et utkast med KI. «Åpne» på et utkast går til redigeringen (Story 2.5). «Del» på en publisert tur går til delingssiden (Story 2.7).
export default function LiveMineTurer() {
  const { session, loading } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const userId = session?.user && !session.user.is_anonymous ? session.user.id : null
  const [result, setResult] = useState({ userId: null, trips: [], error: '' })

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    listMyTrips(userId)
      .then((trips) => { if (active) setResult({ userId, trips, error: '' }) })
      .catch(() => { if (active) setResult({ userId, trips: [], error: 'Kunne ikke hente turene dine. Prøv igjen om litt.' }) })
    return () => { active = false }
  }, [userId])

  if (loading) return <main className="center-screen"><div className="loader"/><p>Et øyeblikk …</p></main>
  if (!userId) return <Navigate to={`/logg-inn${location.hash}`} replace /> // feil fra lenken (#error_code=…) følger med

  const tripsLoading = result.userId !== userId
  const { trips, error } = result

  async function logOut() {
    navigate('/', { replace: true }) // først, så SIGNED_OUT ikke sender oss til innloggingen
    try { await signOutUser() } catch {
      try { await signOutUser({ scope: 'local' }) } catch { /* ingenting mer å gjøre */ }
    }
  }

  return (
    <main className="start">
      <div className="start-panel">
        <span className="eyebrow">ARRANGØR</span>
        <h1>Mine turer</h1>
        <Link className="button gold role-button" to="/ny-tur">Ny tur</Link>
        {error && <div className="notice danger" role="alert">{error}</div>}
        {tripsLoading ? <p className="muted">Henter turene …</p> : !error && trips.length === 0 && <p>Ingen turer ennå.</p>}
        <ul className="trip-list">
          {trips.map((trip) => (
            <li key={trip.id} className="surface">
              <div>
                <strong>{trip.name}</strong>
                <small>{trip.status === 'published' ? 'Publisert · ' : 'Utkast · '}{formatDate(trip.start_date, { day: 'numeric', month: 'long' })} – {formatDate(trip.end_date, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
              </div>
              <div className="trip-actions">
                <Link className="button gold role-button" to={openTripPath(trip)} aria-label={`Åpne ${trip.name}`}>Åpne</Link>
                {trip.status === 'published' && <Link className="button outline role-button" to={`/del/${encodeURIComponent(trip.slug)}`} aria-label={`Del ${trip.name}`}>Del</Link>}
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="button outline full role-button" onClick={logOut}>Logg ut</button>
      </div>
    </main>
  )
}
