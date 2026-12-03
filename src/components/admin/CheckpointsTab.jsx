import { useEffect, useState } from 'react'
import LocationPicker from '../LocationPicker.jsx'
import { hasSubmissions } from '../../lib/scoring.js'
import { buildCheckpointRecord } from '../../lib/tripEdit.js'
import { Field, FormErrors, SavedStatus, SAVED_TEXT } from './fields.jsx'
import { TEXT_LIMITS } from '../../lib/validate.js'

const EMPTY_TASK = { title: '', description: '', points: '10', latitude: '', longitude: '', radius_m: '50', requires_location: false }
const asNumber = (text) => (text.trim() === '' ? NaN : Number(text))

export default function CheckpointsTab({ data, write, destroy, form }) {
  const { errors, setErrors, saved, setSaved, checkChange, perform, working } = form
  const [open, setOpen] = useState(false) // skjemaet er skjult til arrangøren ber om det
  const [editing, setEditing] = useState(null)
  const [values, setValues] = useState(EMPTY_TASK)
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value })

  useEffect(() => { // posten som redigeres kan slettes (av meg eller en annen enhet)
    if (editing && !data.checkpoints.some((item) => item.id === editing)) { setEditing(null); setOpen(false) }
  }, [data.checkpoints, editing])

  function create() { setErrors([]); setSaved(''); setEditing(null); setValues(EMPTY_TASK); setOpen(true) }
  function close() { setErrors([]); setEditing(null); setValues(EMPTY_TASK); setOpen(false) }
  function edit(task) {
    setErrors([]); setSaved('')
    setEditing(task.id)
    setOpen(true)
    setValues({
      title: task.title, description: task.description ?? '', points: String(task.points),
      latitude: String(task.latitude), longitude: String(task.longitude), radius_m: String(task.radius_m ?? 50),
      requires_location: task.requires_location === true,
    })
  }
  async function toggle(task, status) {
    const record = { status }
    if (!checkChange('checkpoints', record, task.id)) return
    await write('checkpoints', record, task.id)
    setSaved(SAVED_TEXT)
  }
  async function save(e) {
    e.preventDefault()
    await perform(async () => {
      const record = buildCheckpointRecord(values, data.checkpoints, editing)
      if (!checkChange('checkpoints', record, editing)) return
      await write('checkpoints', record, editing)
      close()
      setSaved(SAVED_TEXT)
    })
  }

  return <div className={open ? 'split-admin' : 'page-stack'}>
    {!open && <SavedStatus saved={saved} />}
    {open && <section className="surface">
      <span className="eyebrow">{editing ? 'REDIGER' : 'NY POST'}</span>
      <h2 className="h3">{editing ? 'Rediger rebuspost' : 'Legg til rebuspost'}</h2>
      <form className="form-stack" onSubmit={save} noValidate>
        <FormErrors errors={errors} />
        <SavedStatus saved={saved} />
        <Field id="task-title" label="Navn / sted" errors={errors} field="title" required maxLength={TEXT_LIMITS.checkpoints.title} value={values.title} onChange={set('title')} />
        <Field id="task-description" label="Oppgave" errors={errors} field="description" as="textarea" required rows="3" maxLength={TEXT_LIMITS.checkpoints.description} value={values.description} onChange={set('description')} />
        <Field id="task-points" label="Poeng" errors={errors} field="points" type="number" min="1" max="500" step="1" required value={values.points} onChange={set('points')} />
        <div className="form-columns">
          <div><Field id="task-lat" label="Breddegrad" errors={errors} field="latitude" type="number" step="any" min="-90" max="90" required value={values.latitude} onChange={set('latitude')} /></div>
          <div><Field id="task-lng" label="Lengdegrad" errors={errors} field="longitude" type="number" step="any" min="-180" max="180" required value={values.longitude} onChange={set('longitude')} /></div>
        </div>
        <Field id="task-radius" label="Radius (meter)" errors={errors} field="radius_m" type="number" min="1" step="1" required value={values.radius_m} onChange={set('radius_m')} />
        <label className="form-check" htmlFor="task-requires">
          <input id="task-requires" type="checkbox" checked={values.requires_location} onChange={(e) => setValues({ ...values, requires_location: e.target.checked })} />Krever at laget er på stedet
        </label>
        <LocationPicker lat={asNumber(values.latitude)} lng={asNumber(values.longitude)} radius={Number(values.radius_m)} area={data.trip.area}
          onPick={(p) => setValues((f) => ({ ...f, latitude: String(p.lat), longitude: String(p.lng) }))} />
        <button className="button primary" disabled={working}>{editing ? 'Lagre endringer' : 'Legg til post'}</button>
        <button className="button ghost" type="button" onClick={() => { setSaved(''); close() }}>Avbryt</button>
      </form>
    </section>}
    <section className="surface">
      <div className="admin-actions"><button type="button" className="button primary" onClick={create}>+ Post</button></div>
      <h2 className="h3">Rebuspostene</h2>
      {data.checkpoints.map((task) => {
        const off = task.status === 'deactivated'
        const used = hasSubmissions(task.id, data.submissions)
        return <div className="admin-row" key={task.id}>
          <div>
            <small>{task.points} poeng{off && <span className="status deactivated"> · ⊘ Deaktivert</span>}</small>
            <strong>{task.title}</strong>
            {used && <small>Har innsendinger: kan bare deaktiveres.</small>}
          </div>
          <div className="row-buttons">
            <button onClick={() => edit(task)}>Rediger</button>
            {off
              ? <button disabled={working} onClick={() => perform(() => toggle(task, 'active'))}>Aktiver igjen</button>
              : <button disabled={working} onClick={() => { if (window.confirm('Deaktivere posten? Lag som har levert beholder poengene, men nye svar tas ikke imot.')) perform(() => toggle(task, 'deactivated')) }}>Deaktiver</button>}
            {!used && <button className="delete" disabled={working} onClick={() => { if (window.confirm('Slette posten?')) perform(() => destroy('checkpoints', task.id)) }}>Slett</button>}
          </div>
        </div>
      })}
    </section>
  </div>
}
