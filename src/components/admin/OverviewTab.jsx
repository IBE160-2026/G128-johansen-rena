import { useState } from 'react'
import { resetTexts } from '../../lib/api.js'
import { destinationTexts } from '../../lib/core.js'
import { TEXT_LIMITS } from '../../lib/validate.js'

export default function OverviewTab({ data, leaderboard, pendingCount, working, perform, updateTrip, demoMode, resetDemo }) {
  const [announcement, setAnnouncement] = useState(data.trip.announcement ?? '')
  const reset = resetTexts(data.trip)
  const revealed = !!data.trip.destination_revealed
  const destination = destinationTexts(revealed)
  return <div className="page-stack">
    <div className="stat-grid">
      <div className="stat-card"><span className="eyebrow">DELTAKERE</span><strong>{data.members.length}</strong></div>
      <div className="stat-card"><span className="eyebrow">LAG</span><strong>{data.teams.length}</strong></div>
      <div className="stat-card"><span className="eyebrow">VENTER PÅ SVAR</span><strong>{pendingCount}</strong></div>
    </div>
    <section className="surface">
      <div className="section-title"><div><span className="eyebrow">TURINNSTILLINGER</span><h2 className="h3">Informasjon til deltakerne</h2></div></div>
      <form className="form-stack" onSubmit={(e) => { e.preventDefault(); perform(() => updateTrip({ announcement })) }}>
        <label htmlFor="announcement">Felles beskjed</label>
        <textarea id="announcement" rows="3" maxLength={TEXT_LIMITS.trip.announcement} value={announcement} onChange={(e) => setAnnouncement(e.target.value)} />
        <button className="button primary" disabled={working}>Lagre beskjed</button>
      </form>
      <div className="settings-row">
        <span><strong>{destination.title}</strong><small>{destination.description}</small></span>
        <button className={`button small ${revealed ? 'outline' : 'primary'}`} disabled={working}
          onClick={() => perform(() => updateTrip({ destination_revealed: !revealed }))}>
          {destination.button}
        </button>
      </div>
      {demoMode && <div className="settings-row">
        <span><strong>{reset.title}</strong><small>{reset.description}</small></span>
        <button className="button small danger-button" onClick={() => { if (window.confirm(reset.question)) resetDemo() }}>Nullstill</button>
      </div>}
    </section>
    <section className="surface">
      <div className="section-title"><h2 className="h3">Stillingen</h2></div>
      {leaderboard.map((team) => <div className="admin-row" key={team.id}><span>{team.emoji} {team.name}</span><strong>{team.points} p</strong></div>)}
    </section>
  </div>
}
