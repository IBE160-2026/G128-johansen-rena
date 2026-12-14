import { useState } from 'react'
import { useTrip } from '../context/TripContext.jsx'
import Dialog from '../components/Dialog.jsx'
import SignedImage from '../components/SignedImage.jsx'
import { freshUrl } from '../lib/media.js'
import { teamColorToken } from '../lib/teams.js'
import { SUBMISSION_STATUS } from '../lib/core.js'

function timeOf(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function Team() {
  const { data, own, leaderboard, offline } = useTrip()
  const { teams, members, submissions, checkpoints } = data
  const myTeam = teams.find((team) => team.id === own.team_id)
  const mine = [...(submissions ?? [])].filter((entry) => entry.team_id === own.team_id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  const titleOf = (id) => checkpoints.find((c) => c.id === id)?.title ?? 'Post'
  const [proof, setProof] = useState(null) // { id, url, title }: bildebeviset i stort format (funn 6 fra Oslo-testen)
  return <div className="page-stack"><div className="page-heading"><span className="eyebrow">LAGET</span><h1>Laget<span className="copper-dot">.</span></h1><p>Dere som er med i samme lag.</p></div>
    <section className="surface team-banner" style={myTeam ? { '--team-color': `var(--${teamColorToken(myTeam, teams)})` } : undefined}><span className="eyebrow">MITT LAG</span><h2 className="h3">{myTeam ? `${myTeam.emoji} ${myTeam.name}` : 'Ikke på lag'}</h2><p className="muted">{myTeam ? members.filter((member) => member.team_id === myTeam.id).map((member) => member.display_name).join(' · ') : 'Arrangøren tildeler lag.'}</p>{!offline && <div className="points-summary"><strong>{leaderboard.find((t) => t.id === myTeam?.id)?.points ?? 0}</strong><span>godkjente poeng</span></div>}</section>
    <section className="surface"><span className="eyebrow">INNSENDINGER</span><h2 className="h3">Lagets innsendinger</h2>{offline ? <p className="muted">Innsendinger vises når du er på nett.</p> : mine.length ? <ul className="submission-list">{mine.map((entry) => <li key={entry.id} className="submission-item"><div className="submission-details"><strong>{titleOf(entry.checkpoint_id)}</strong><small>{timeOf(entry.created_at)}</small>{entry.url ? <button type="button" className="submission-thumbnail team-proof" aria-label={`Vis bildebeviset for ${titleOf(entry.checkpoint_id)} i stort format`} aria-haspopup="dialog" onClick={() => setProof({ id: entry.id, url: entry.url, title: titleOf(entry.checkpoint_id) })}><SignedImage src={entry.url} alt="" loading="lazy"/><span>Se større bilde ↗</span></button> : <p className="muted">Bildebevis mangler eller er slettet etter 30 dager.</p>}{entry.note && <p>{entry.note}</p>}{entry.status === 'rejected' && entry.rejection_reason && <p className="reject-reason">Begrunnelse: {entry.rejection_reason}</p>}</div><span className={`status ${entry.status}`}>{SUBMISSION_STATUS[entry.status]?.icon} {SUBMISSION_STATUS[entry.status]?.label ?? entry.status}</span></li>)}</ul> : <p className="muted">Laget har ikke sendt inn noe ennå.</p>}</section>
    {proof && <Dialog className="photo-modal" aria-label={`Bildebeviset for ${proof.title} i stort format`} onClose={() => setProof(null)}><button className="modal-close" aria-label="Lukk bilde" onClick={() => setProof(null)}>×</button><SignedImage src={freshUrl(submissions, proof.id, proof.url)} alt={`Lagets innsendte bildebevis for ${proof.title}`}/></Dialog>}
  </div>
}
