import { useState } from 'react'
import ChangedChip from '../components/ChangedChip.jsx'
import { useTrip } from '../context/TripContext.jsx'
import { countText, currentTripDay, formatDate, sortEvents } from '../lib/core.js'

export default function Program() {
  const { data, changes } = useTrip()
  const { trip, program } = data
  const days = []
  for (let value = trip.start_date; value <= trip.end_date;) {
    days.push(value)
    const date = new Date(`${value}T12:00:00Z`)
    date.setUTCDate(date.getUTCDate() + 1)
    value = date.toISOString().slice(0, 10)
    if (days.length > 31) break
  }
  const [selected, setSelected] = useState(() => currentTripDay(trip.start_date, trip.end_date))
  const items = sortEvents(program.filter((event) => event.event_date === selected))

  return <div className="page-stack"><div className="page-heading"><span className="eyebrow">{trip.name.toUpperCase()}</span><h1>Program<span className="copper-dot">.</span></h1><p>Hele turen, dag for dag.</p></div>
    <div className="day-tabs">{days.map((date) => <button key={date} className={selected === date ? 'active' : ''} onClick={() => setSelected(date)}><span>{formatDate(date, { weekday: 'short' })}</span><strong>{date.slice(-2)}</strong></button>)}</div>
    <section className="surface"><div className="section-title"><div><span className="eyebrow">DAGENS PROGRAM</span><h2 className="h3">{formatDate(selected)}</h2></div><span className="pill">{countText(items.length, 'punkt', 'punkter')}</span></div>
      {items.length ? <div className="timeline big">{items.map((event) => {
        const changed = changes.isChanged(event)
        const open = () => changes.markSeen(event)
        return <div className={`timeline-item${changed ? ' changed' : ''}`} key={event.id} onClick={changed ? open : undefined} onKeyDown={changed ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } } : undefined} tabIndex={changed ? 0 : undefined} role={changed ? 'button' : undefined}><time>{event.start_time.slice(0, 5)}</time><div><strong>{event.title}</strong>{changed && <ChangedChip />}<p>{event.description}</p></div></div>
      })}</div> : <div className="empty-state"><span>☀</span><h2 className="h3">En rolig dag</h2><p>Ingen aktiviteter er lagt inn ennå.</p></div>}
    </section>
  </div>
}
