import { memberCounts, teamColorToken } from '../../lib/teams.js'

export default function TeamsTab({ data, working, perform, moveMember }) {
  const { counts, withoutTeam } = memberCounts(data.members, data.teams)
  return <section className="surface">
    <span className="eyebrow">DELTAKERFORDELING</span>
    <h2 className="h3">Lag og medlemmer</h2>
    <p className="muted">Flytt deltakere mellom lag. Innsendinger og poeng blir hos laget som sendte dem, også etter at en deltaker er flyttet.</p>
    <ul className="team-counts">
      {data.teams.map((team) => <li key={team.id} className="team-chip" style={{ '--team-color': `var(--${teamColorToken(team, data.teams)})` }}>
        <span aria-hidden="true">{team.emoji}</span> {team.name} <b>{counts.get(team.id)}</b>
      </li>)}
      <li className="team-chip none">Uten lag <b>{withoutTeam}</b></li>
    </ul>
    <div className="member-list">
      {data.members.map((member) => <div className="admin-row" key={member.id}>
        <strong>{member.display_name}</strong>
        <select aria-label={`Lag for ${member.display_name}`} value={member.team_id ?? ''} disabled={working}
          onChange={(e) => perform(() => moveMember(member.id, e.target.value || null))}>
          <option value="">Uten lag</option>
          {data.teams.map((team) => <option key={team.id} value={team.id}>{team.emoji} {team.name}</option>)}
        </select>
      </div>)}
    </div>
  </section>
}
