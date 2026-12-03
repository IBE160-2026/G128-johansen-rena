import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import LocationPicker from '../components/LocationPicker.jsx'
import ReviewQueue from '../components/ReviewQueue.jsx'
import { useTrip } from '../context/TripContext.jsx'
import { hasSubmissions } from '../lib/scoring.js'
import { formatDate, sortEvents } from '../lib/core.js'
import { pointsFromInput } from '../lib/validate.js'
import { buildCheckpointRecord, validateChange } from '../lib/tripEdit.js'
import { memberCounts, teamColorToken } from '../lib/teams.js'
import { resetTexts } from '../lib/api.js'

const EMPTY_TASK = { title: '', description: '', points: '10', latitude: '', longitude: '', radius_m: '50', requires_location: false }
const tabs = [['overview', 'Oversikt'], ['program', 'Program'], ['checkpoints', 'Rebusposter'], ['teams', 'Lag'], ['inbox', 'Innsendinger']]

export default function Admin() {
  const { data, isOrganizer, leaderboard, updateTrip, write, destroy, review, moveMember, resetDemo, demoMode, setError, path } = useTrip()
  const [params] = useSearchParams()
  const [tab, setTab] = useState(() => (tabs.some(([key]) => key === params.get('fane')) ? params.get('fane') : 'overview'))
  useEffect(() => { // lenken fra I dag skal også virke når Admin allerede er åpen
    const wanted = params.get('fane')
    if (tabs.some(([key]) => key === wanted)) setTab(wanted)
  }, [params])
  const [working, setWorking] = useState(false)
  const [editingProgram, setEditingProgram] = useState(null)
  const [editingTask, setEditingTask] = useState(null)
  const [programOpen, setProgramOpen] = useState(false) // skjemaene er skjult til arrangøren ber om dem
  const [taskOpen, setTaskOpen] = useState(false)
  const [focusedSubmission, setFocusedSubmission] = useState(null)
  const [eventForm, setEventForm] = useState({ event_date: data.trip.start_date, start_time: '12:00', title: '', description: '' })
  const [taskForm, setTaskForm] = useState(EMPTY_TASK)
  const [errors, setErrors] = useState([]) // { field, message } fra validateChange
  const [saved, setSaved] = useState('')
  const [announcement, setAnnouncement] = useState(data.trip.announcement ?? '')

  useEffect(() => { // elementet som redigeres kan slettes (av meg eller en annen enhet)
    if (editingProgram && !data.program.some((item) => item.id === editingProgram)) { setEditingProgram(null); setProgramOpen(false) }
    if (editingTask && !data.checkpoints.some((item) => item.id === editingTask)) { setEditingTask(null); setTaskOpen(false) }
  }, [data.program, data.checkpoints, editingProgram, editingTask])

  if (!isOrganizer) return <div className="page-stack"><h1>Ingen tilgang</h1><p>Dette området er kun for arrangøren.</p><Link to={path()}>Gå tilbake</Link></div>

  async function perform(action) {
    setWorking(true)
    try { await action(); setError('') }
    catch (err) { setError(err.message) }
    finally { setWorking(false) }
  }

  /** Validerer endringen før lagring. Ved feil lagres ingenting, og feilene vises ved feltene. */
  function checkChange(collection, record, id) {
    const result = validateChange(data, collection, record, id)
    setSaved('')
    setErrors(result.ok ? [] : result.errors)
    return result.ok
  }
  const fieldError = (field) => errors.find((e) => e.field === field)?.message
  const fieldProps = (field, id) => (fieldError(field) ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {})
  const FieldError = ({ field, id }) => (fieldError(field) ? <p className="field-error" id={`${id}-error`}>{fieldError(field)}</p> : null)
  const FormErrors = () => (errors.some((e) => !e.field) ? <div className="form-error" role="alert">{errors.filter((e) => !e.field).map((e) => <p key={e.message}>{e.message}</p>)}</div> : null)
  const Saved = () => <p className={saved ? 'save-status' : 'sr-only'} role="status">{saved}</p>
  const SAVED_TEXT = 'Lagret. Deltakerne ser endringen nå.'
  function switchTab(key) { setTab(key); setErrors([]); setSaved(''); setProgramOpen(false); setTaskOpen(false); setEditingProgram(null); setEditingTask(null) }
  const blankEvent = () => ({ event_date: data.trip.start_date, start_time: '12:00', title: '', description: '' })
  function newProgram() { setErrors([]); setSaved(''); setEditingProgram(null); setEventForm(blankEvent()); setProgramOpen(true) }
  function newTask() { setErrors([]); setSaved(''); setEditingTask(null); setTaskForm(EMPTY_TASK); setTaskOpen(true) }
  function closeProgram() { setErrors([]); setEditingProgram(null); setEventForm(blankEvent()); setProgramOpen(false) }
  function closeTask() { setErrors([]); setEditingTask(null); setTaskForm(EMPTY_TASK); setTaskOpen(false) }

  function startProgram(event) {
    setErrors([]); setSaved('')
    setEditingProgram(event.id)
    setProgramOpen(true)
    setEventForm({ event_date: event.event_date, start_time: event.start_time.slice(0, 5), title: event.title, description: event.description ?? '' })
  }

  function startTask(task) {
    setErrors([]); setSaved('')
    setEditingTask(task.id)
    setTaskOpen(true)
    setTaskForm({ title: task.title, description: task.description ?? '', points: String(task.points), latitude: String(task.latitude), longitude: String(task.longitude), radius_m: String(task.radius_m ?? 50), requires_location: task.requires_location === true })
  }

  async function saveProgram(e) {
    e.preventDefault()
    await perform(async () => {
      if (!checkChange('program', eventForm, editingProgram)) return
      await write('program', eventForm, editingProgram)
      closeProgram()
      setSaved(SAVED_TEXT)
    })
  }

  async function toggleTask(task, status) {
    const record = { status }
    if (!checkChange('checkpoints', record, task.id)) return
    await write('checkpoints', record, task.id)
    setSaved(SAVED_TEXT)
  }

  async function saveTask(e) {
    e.preventDefault()
    await perform(async () => {
      const record = buildCheckpointRecord(taskForm, data.checkpoints, editingTask)
      if (!checkChange('checkpoints', record, editingTask)) return
      await write('checkpoints', record, editingTask)
      closeTask()
      setSaved(SAVED_TEXT)
    })
  }

  const pending = data.submissions.filter((submission) => submission.status === 'pending')

  return <div className="page-stack"><div className="page-heading"><span className="eyebrow">ARRANGØRPANELET</span><h1>Administrasjon<span className="copper-dot">.</span></h1><p>Styr program, lag og rebus fra ett sted.</p></div>
    <div className="admin-tabs">{tabs.map(([key, title]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => switchTab(key)}>{title}{key === 'inbox' && pending.length ? <b>{pending.length}</b> : null}</button>)}</div>

    {tab === 'overview' && <div className="page-stack">
      <div className="stat-grid"><div className="stat-card"><span className="eyebrow">DELTAKERE</span><strong>{data.members.length}</strong></div><div className="stat-card"><span className="eyebrow">LAG</span><strong>{data.teams.length}</strong></div><div className="stat-card"><span className="eyebrow">VENTER PÅ SVAR</span><strong>{pending.length}</strong></div></div>
      <section className="surface"><div className="section-title"><div><span className="eyebrow">TURINNSTILLINGER</span><h2 className="h3">Informasjon til deltakerne</h2></div></div>
        <form className="form-stack" onSubmit={(e) => { e.preventDefault(); perform(() => updateTrip({ announcement })) }}><label htmlFor="announcement">Felles beskjed</label><textarea id="announcement" rows="3" maxLength="500" value={announcement} onChange={(e) => setAnnouncement(e.target.value)}/><button className="button primary" disabled={working}>Lagre beskjed</button></form>
        <div className="settings-row"><span><strong>Vis destinasjon</strong><small>Avslør byen for alle deltakere</small></span><button className={`button small ${data.trip.destination_revealed ? 'primary' : 'outline'}`} disabled={working} onClick={() => perform(() => updateTrip({ destination_revealed: !data.trip.destination_revealed }))}>{data.trip.destination_revealed ? 'Synlig ✓' : 'Hemmelig'}</button></div>
        {demoMode && <div className="settings-row"><span><strong>{resetTexts(data.trip).title}</strong><small>{resetTexts(data.trip).description}</small></span><button className="button small danger-button" onClick={() => { if (window.confirm(resetTexts(data.trip).question)) resetDemo() }}>Nullstill</button></div>}
      </section>
      <section className="surface"><div className="section-title"><h2 className="h3">Stillingen</h2></div>{leaderboard.map((team) => <div className="admin-row" key={team.id}><span>{team.emoji} {team.name}</span><strong>{team.points} p</strong></div>)}</section>
    </div>}

    {tab === 'program' && <div className={programOpen ? 'split-admin' : 'page-stack'}>{!programOpen && Saved()}{programOpen && <section className="surface"><span className="eyebrow">{editingProgram ? 'REDIGER' : 'NYTT PUNKT'}</span><h2 className="h3">{editingProgram ? 'Rediger aktivitet' : 'Legg til aktivitet'}</h2><form className="form-stack" onSubmit={saveProgram} noValidate>{FormErrors()}{Saved()}<label htmlFor="event-date">Dato</label><input id="event-date" type="date" min={data.trip.start_date} max={data.trip.end_date} required value={eventForm.event_date} {...fieldProps('event_date', 'event-date')} onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}/>{FieldError({ field: 'event_date', id: 'event-date' })}<label htmlFor="event-time">Tid</label><input id="event-time" type="time" required value={eventForm.start_time} {...fieldProps('start_time', 'event-time')} onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })}/>{FieldError({ field: 'start_time', id: 'event-time' })}<label htmlFor="event-title">Tittel</label><input id="event-title" required maxLength="120" value={eventForm.title} {...fieldProps('title', 'event-title')} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}/>{FieldError({ field: 'title', id: 'event-title' })}<label htmlFor="event-description">Beskrivelse</label><textarea id="event-description" rows="3" maxLength="1000" value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}/><button className="button primary" disabled={working}>{editingProgram ? 'Lagre endringer' : 'Legg til'}</button><button type="button" className="button ghost" onClick={() => { setSaved(''); closeProgram() }}>Avbryt</button></form></section>}
      <section className="surface"><div className="admin-actions"><button type="button" className="button primary" onClick={newProgram}>+ Programpost</button></div><h2 className="h3">Programmet</h2>{sortEvents(data.program).map((event) => <div className="admin-row" key={event.id}><div><small>{formatDate(event.event_date)} · {event.start_time.slice(0, 5)}</small><strong>{event.title}</strong></div><div className="row-buttons"><button onClick={() => startProgram(event)}>Rediger</button><button className="delete" disabled={working} onClick={() => { if (window.confirm('Slette punktet?')) perform(() => destroy('program', event.id)) }}>Slett</button></div></div>)}</section></div>}

    {tab === 'checkpoints' && <div className={taskOpen ? 'split-admin' : 'page-stack'}>{!taskOpen && Saved()}{taskOpen && <section className="surface"><span className="eyebrow">{editingTask ? 'REDIGER' : 'NY POST'}</span><h2 className="h3">{editingTask ? 'Rediger rebuspost' : 'Legg til rebuspost'}</h2><form className="form-stack" onSubmit={saveTask} noValidate>{FormErrors()}{Saved()}<label htmlFor="task-title">Navn / sted</label><input id="task-title" required maxLength="120" value={taskForm.title} {...fieldProps('title', 'task-title')} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}/>{FieldError({ field: 'title', id: 'task-title' })}<label htmlFor="task-description">Oppgave</label><textarea id="task-description" required rows="3" maxLength="1000" {...fieldProps('description', 'task-description')} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}/>{FieldError({ field: 'description', id: 'task-description' })}<label htmlFor="task-points">Poeng</label><input id="task-points" type="number" min="1" max="500" step="1" required value={taskForm.points} {...fieldProps('points', 'task-points')} onChange={(e) => setTaskForm({ ...taskForm, points: e.target.value })}/>{FieldError({ field: 'points', id: 'task-points' })}<div className="form-columns"><div><label htmlFor="task-lat">Breddegrad</label><input id="task-lat" type="number" step="any" min="-90" max="90" required value={taskForm.latitude} {...fieldProps('latitude', 'task-lat')} onChange={(e) => setTaskForm({ ...taskForm, latitude: e.target.value })}/>{FieldError({ field: 'latitude', id: 'task-lat' })}</div><div><label htmlFor="task-lng">Lengdegrad</label><input id="task-lng" type="number" step="any" min="-180" max="180" required value={taskForm.longitude} {...fieldProps('longitude', 'task-lng')} onChange={(e) => setTaskForm({ ...taskForm, longitude: e.target.value })}/>{FieldError({ field: 'longitude', id: 'task-lng' })}</div></div><label htmlFor="task-radius">Radius (meter)</label><input id="task-radius" type="number" min="1" step="1" required value={taskForm.radius_m} {...fieldProps('radius_m', 'task-radius')} onChange={(e) => setTaskForm({ ...taskForm, radius_m: e.target.value })}/>{FieldError({ field: 'radius_m', id: 'task-radius' })}<label className="form-check" htmlFor="task-requires"><input id="task-requires" type="checkbox" checked={taskForm.requires_location} onChange={(e) => setTaskForm({ ...taskForm, requires_location: e.target.checked })}/>Krever at laget er på stedet</label><LocationPicker lat={taskForm.latitude.trim() === '' ? NaN : Number(taskForm.latitude)} lng={taskForm.longitude.trim() === '' ? NaN : Number(taskForm.longitude)} radius={Number(taskForm.radius_m)} area={data.trip.area} onPick={(p) => setTaskForm((f) => ({ ...f, latitude: String(p.lat), longitude: String(p.lng) }))}/><button className="button primary" disabled={working}>{editingTask ? 'Lagre endringer' : 'Legg til post'}</button><button className="button ghost" type="button" onClick={() => { setSaved(''); closeTask() }}>Avbryt</button></form></section>}
      <section className="surface"><div className="admin-actions"><button type="button" className="button primary" onClick={newTask}>+ Post</button></div><h2 className="h3">Rebuspostene</h2>{data.checkpoints.map((task) => { const off = task.status === 'deactivated'; const used = hasSubmissions(task.id, data.submissions); return <div className="admin-row" key={task.id}><div><small>{task.points} poeng{off && <span className="status deactivated"> · ⊘ Deaktivert</span>}</small><strong>{task.title}</strong>{used && <small>Har innsendinger: kan bare deaktiveres.</small>}</div><div className="row-buttons"><button onClick={() => startTask(task)}>Rediger</button>{off ? <button disabled={working} onClick={() => perform(() => toggleTask(task, 'active'))}>Aktiver igjen</button> : <button disabled={working} onClick={() => { if (window.confirm('Deaktivere posten? Lag som har levert beholder poengene, men nye svar tas ikke imot.')) perform(() => toggleTask(task, 'deactivated')) }}>Deaktiver</button>}{!used && <button className="delete" disabled={working} onClick={() => { if (window.confirm('Slette posten?')) perform(() => destroy('checkpoints', task.id)) }}>Slett</button>}</div></div> })}</section></div>}

    {tab === 'teams' && <section className="surface"><span className="eyebrow">DELTAKERFORDELING</span><h2 className="h3">Lag og medlemmer</h2><p className="muted">Flytt deltakere mellom lag. Innsendinger og poeng blir hos laget som sendte dem, også etter at en deltaker er flyttet.</p>
      {(() => { const { counts, withoutTeam } = memberCounts(data.members, data.teams); return <ul className="team-counts">{data.teams.map((team) => <li key={team.id} className="team-chip" style={{ '--team-color': `var(--${teamColorToken(team, data.teams)})` }}><span aria-hidden="true">{team.emoji}</span> {team.name} <b>{counts.get(team.id)}</b></li>)}<li className="team-chip none">Uten lag <b>{withoutTeam}</b></li></ul> })()}
      <div className="member-list">{data.members.map((member) => <div className="admin-row" key={member.id}><strong>{member.display_name}</strong><select aria-label={`Lag for ${member.display_name}`} value={member.team_id ?? ''} disabled={working} onChange={(e) => perform(() => moveMember(member.id, e.target.value || null))}><option value="">Uten lag</option>{data.teams.map((team) => <option key={team.id} value={team.id}>{team.emoji} {team.name}</option>)}</select></div>)}</div></section>}

    {/* Køen er alltid montert (skjult), så et bytte av fane ikke avbryter Angre-fristen */}
    <section className="surface" hidden={tab !== 'inbox'}><div className="section-title"><div><span className="eyebrow">GODKJENNING</span><h2 className="h3">Svar fra lagene</h2></div><span className="pill">{pending.length} venter</span></div><ReviewQueue pending={pending} checkpoints={data.checkpoints} teams={data.teams} review={review} onError={setError} onFocus={setFocusedSubmission} /></section>
    {focusedSubmission?.url && <div className="modal-backdrop" onClick={() => setFocusedSubmission(null)}><div className="photo-modal" role="dialog" aria-modal="true" aria-label="Bildebevis i stort format" onClick={(e) => e.stopPropagation()}><button className="modal-close" aria-label="Lukk bilde" onClick={() => setFocusedSubmission(null)}>×</button><img src={focusedSubmission.url} alt="Innsendt bildebevis fra laget"/></div></div>}
  </div>
}
