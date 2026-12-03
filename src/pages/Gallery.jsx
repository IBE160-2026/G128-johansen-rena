import { useState } from 'react'
import { useTrip } from '../context/TripContext.jsx'
import { countText, formatDate } from '../lib/core.js'
import { osloDate, purgeDate } from '../lib/mediaRetention.js'
import Dialog from '../components/Dialog.jsx'

export default function Gallery() {
  const { data, userId, isOrganizer, addPhoto, deletePhoto, setError } = useTrip()
  const [busy, setBusy] = useState(false)
  const [focused, setFocused] = useState(null)
  const [failed, setFailed] = useState(() => new Set()) // bilder der den signerte URL-en ikke lastet (for eksempel utløpt)

  async function upload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    try { await addPhoto(file); setError('') }
    catch (err) { setError(err.message) }
    finally { setBusy(false); e.target.value = '' }
  }

  async function remove(photo) {
    if (!window.confirm('Vil du slette dette bildet?')) return
    try { await deletePhoto(photo); setFocused(null); setError('') }
    catch (err) { setError(err.message) }
  }

  const deletesOn = purgeDate(data.trip.end_date)
  const retention = deletesOn && osloDate() >= deletesOn
    ? 'Bildene fra turen slettes automatisk 30 dager etter turen, og det er nå gått.'
    : deletesOn
    ? `Bildene slettes automatisk ${formatDate(deletesOn, { day: 'numeric', month: 'long', year: 'numeric' })}, 30 dager etter turen.`
    : 'Bildene slettes automatisk 30 dager etter turen.'

  return <div className="page-stack"><div className="page-heading row-heading"><div><span className="eyebrow">MINNENE</span><h1>Bilder<span className="copper-dot">.</span></h1><p>{countText(data.photos.length, 'bilde', 'bilder')} fra turen</p><p className="retention-note">{retention}</p></div><label className={`button primary upload-button ${busy ? 'disabled' : ''}`}><input type="file" accept="image/*" disabled={busy} onChange={upload}/>{busy ? 'Laster opp …' : '+ Del bilde'}</label></div>
    {data.photos.length ? <div className="gallery-grid">{data.photos.map((photo) => { const who = data.members.find((m) => m.user_id === photo.uploaded_by)?.display_name || 'Arrangør'; const canDelete = photo.uploaded_by === userId || isOrganizer; return photo.url && !failed.has(photo.id) ? <button className="photo-card" key={photo.id} onClick={() => setFocused(photo)}><img src={photo.url} alt={`Bilde fra ${data.trip.name}, lastet opp av ${who}`} loading="lazy" onError={() => setFailed((previous) => new Set(previous).add(photo.id))}/><span>{who}</span></button> : <div className="photo-card photo-missing" key={photo.id} role="img" aria-label={`Bildet fra ${who} kan ikke vises nå`}><b aria-hidden="true">🖼️</b><p>Bildet kan ikke vises nå</p><span>{who}</span>{canDelete && <button className="button small outline" onClick={() => remove(photo)}>Slett bildet</button>}</div> })}</div> : <div className="empty-state tall"><span>📷</span><h2 className="h3">Ingen bilder ennå</h2><p>Del det første minnet fra turen med gjengen.</p></div>}
    {focused?.url && <Dialog className="photo-modal" aria-label="Vis bilde" onClose={() => setFocused(null)}><button className="modal-close" onClick={() => setFocused(null)} aria-label="Lukk">×</button><img src={focused.url} alt={`Stort bilde fra ${data.trip.name}, lastet opp av ${data.members.find((m) => m.user_id === focused.uploaded_by)?.display_name || 'Arrangør'}`}/>{(focused.uploaded_by === userId || isOrganizer) && <button className="button danger-button" onClick={() => remove(focused)}>Slett bildet</button>}</Dialog>}
  </div>
}
