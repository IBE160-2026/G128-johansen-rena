import { memberCounts, memberDetails, removeQuestion, teamColorToken } from '../../lib/teams.js'

export default function TeamsTab({ data, working, perform, moveMember, removeMember, demoMode }) {
  const { counts, withoutTeam } = memberCounts(data.members, data.teams)
  return <section className="surface">
    <span className="eyebrow">DELTAKERFORDELING</span>
    <h2 className="h3">Lag og medlemmer</h2>
    <p className="muted">Flytt deltakere mellom lag. Innsendinger og poeng blir hos laget som sendte dem, også etter at en deltaker er flyttet eller fjernet.</p>
    <ul className="team-counts">
      {data.teams.map((team) => <li key={team.id} className="team-chip" style={{ '--team-color': `var(--${teamColorToken(team, data.teams)})` }}>
        <span aria-hidden="true">{team.emoji}</span> {team.name} <b>{counts.get(team.id)}</b>
      </li>)}
      <li className="team-chip none">Uten lag <b>{withoutTeam}</b></li>
    </ul>
    <div className="member-list">
      {data.members.map((member) => {
        const details = memberDetails(member, data.submissions)
        const organizer = member.role === 'organizer'
        const teamName = data.teams.find((entry) => entry.id === member.team_id)?.name ?? null
        const who = `${member.display_name} (${details})` // skiller like navn (dubletter fra før) i skjermleseren
        return <div className="admin-row" key={member.id}>
          <div>
            <strong>{member.display_name}</strong>
            <small>{organizer ? `Arrangør · ${details}` : details}</small>
          </div>
          <div className="row-buttons">
            <select aria-label={`Lag for ${who}`} value={member.team_id ?? ''} disabled={working}
              onChange={(e) => perform(() => moveMember(member.id, e.target.value || null))}>
              <option value="">Uten lag</option>
              {data.teams.map((team) => <option key={team.id} value={team.id}>{team.emoji} {team.name}</option>)}
            </select>
            {!organizer && <button type="button" className="delete" disabled={working} aria-label={`Fjern ${who}`}
              onClick={() => { if (window.confirm(removeQuestion({ name: member.display_name, details, team: teamName, demo: demoMode }))) perform(() => removeMember(member.id)) }}>Fjern</button>}
          </div>
        </div>
      })}
    </div>
  </section>
}
