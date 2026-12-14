import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import LocationPicker from './LocationPicker.jsx'
import ChangedChip from './ChangedChip.jsx'
import { addCheckpoint, addProgramItem, applyPostSuggestion, areaError, destinationLeakWarnings, draftErrors, leakLabel, MAX_PROGRAM_ITEMS, named, POST_FIELDS, removeElement, TRIP_TEXT_LIMITS, updateArea, updateElement, updateTheme, updateTripText } from '../lib/draftEdit.js'
import { APPLY_TEXTS, instructionError, MAX_INSTRUCTION, MIN_INSTRUCTION, regenerateFailureText } from '../lib/aiRegenerate.js'
import { regenerate } from '../lib/api.js'
import { distanceMeters } from '../lib/geo.js'
import { formatDate } from '../lib/core.js'
import { MAX_POSTS, pointsFromInput, THEME_ACCENTS, THEME_ICONS } from '../lib/validate.js'
import { ACCENT_COLORS, ICON_SYMBOLS, resolveTheme, themeVars } from '../lib/theme.js'

/*
 * Visningen av Utkast (Story 2.5), delt mellom demo og live. Siden som bruker den, eier utkastet og lagringen:
 * `update(fn)` får en funksjon fra det gjeldende utkastet til det neste. `held` er felt som ikke er lagret
 * (bare live, se draftSync.js), slått opp på elementets id (turens id for turens felt).
 */

const TABS = [['turen', 'Turen'], ['program', 'Program'], ['poster', 'Poster'], ['lag', 'Lag'], ['poeng', 'Poeng'], ['tema', 'Tema']]
const decimal = (text) => (String(text).trim() === '' ? NaN : Number(String(text).trim().replace(',', '.')))
const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b))

/** Tekstene for å legge til og fjerne i Program og Poster (funn 2 fra Oslo-testen). */
const ROWS = {
  program_items: { add: 'Legg til programpost', what: 'programposten', max: MAX_PROGRAM_ITEMS, limit: `Du kan ha høyst ${MAX_PROGRAM_ITEMS} programposter. Fjern en for å legge til en ny.` },
  checkpoints: { add: 'Legg til post', what: 'posten', max: MAX_POSTS, limit: `Du kan ha høyst ${MAX_POSTS} poster. Fjern en for å legge til en ny.` },
}

/** Tekstfelt med feil ved feltet (rød kant, aria-invalid, melding). */
function Field({ id, label, errors = [], children }) {
  const message = errors[0]?.message
  return (
    <div className="draft-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': message ? true : undefined, 'aria-describedby': message ? `${id}-error` : undefined })}
      {message && <p className="field-error" id={`${id}-error`}>{message}</p>}
    </div>
  )
}

/** Tallfelt som husker teksten mens man skriver, og melder tallet (NaN når teksten ikke er et tall). */
function NumField({ id, label, value, parse, onValue, errors, inputMode = 'decimal' }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '')
  useEffect(() => { if (!same(parse(text), value)) setText(Number.isFinite(value) ? String(value) : '') }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Field id={id} label={label} errors={errors}>
      {(aria) => <input {...aria} type="text" inputMode={inputMode} value={text} onChange={(e) => { setText(e.target.value); onValue(parse(e.target.value)) }} />}
    </Field>
  )
}

const yesNo = (value) => (value === true ? 'Ja' : value === false ? 'Nei' : 'Ikke valgt')
const shown = (value) => (value === undefined || value === null || value === '' || Number.isNaN(value) ? 'Mangler' : String(value))
const coordText = (lat, lng) => (Number.isFinite(lat) && Number.isFinite(lng) ? `${lat}, ${lng}` : 'Mangler')
/** Radene i forslaget: etikett, felt som avgjør «Endret», og verdien som tekst. */
const SUGGESTION_ROWS = [
  ['Tittel', ['title'], (p) => shown(p.title)],
  ['Beskrivelse', ['description'], (p) => shown(p.description)],
  ['Poeng', ['points'], (p) => shown(p.points)],
  ['Radius (meter)', ['radius_m'], (p) => shown(p.radius_m)],
  ['Krever at laget er på stedet', ['requires_location'], (p) => yesNo(p.requires_location)],
  ['Plassering (bredde, lengde)', ['latitude', 'longitude'], (p) => coordText(p.latitude, p.longitude)],
]

/**
 * Et KI-forslag til én post (Story 6.1), ved siden av posten fra 1024 px og under den på mobil. Endrede felt er merket
 * «Endret» (sammenlignet med posten slik den var da forslaget ble bedt om), og flyttingen vises i meter. «Bruk» er
 * deaktivert, med en forklaring, når forslaget ikke kan brukes (`applyPostSuggestion`).
 */
function PostSuggestion({ post, base, check, onUse, onKeep }) {
  const moved = [base.latitude, base.longitude, post.latitude, post.longitude].every(Number.isFinite)
    ? Math.round(distanceMeters(base.latitude, base.longitude, post.latitude, post.longitude)) : 0
  const reasonId = `${base.id}-suggestion-reason`
  return (
    <section className="draft-suggestion" aria-labelledby={`${base.id}-suggestion-title`}>
      <h3 className="h3" id={`${base.id}-suggestion-title`}>Forslag fra KI-en</h3>
      <dl className="suggestion-fields">
        {SUGGESTION_ROWS.map(([label, fields, value]) => (
          <div key={label} className="suggestion-row">
            <dt>{label}{fields.some((f) => !Object.is(post[f], base[f])) && <ChangedChip />}</dt>
            <dd>{value(post)}</dd>
          </div>
        ))}
      </dl>
      {moved >= 1 && <p className="suggestion-moved">Flyttet {moved} m</p>}
      {!check.ok && (
        <div id={reasonId}>
          <p className="field-error">{APPLY_TEXTS[check.code]}</p>
          {check.code === 'INVALID' && check.issues?.length > 0 && <ul className="draft-leftover">{check.issues.map((issue, i) => <li key={i} className="field-error">{issue.message}</li>)}</ul>}
        </div>
      )}
      <div className="draft-card-actions">
        <button type="button" className="button gold small" disabled={!check.ok} aria-describedby={check.ok ? undefined : reasonId} onClick={onUse}>Bruk</button>
        <button type="button" className="button outline small" onClick={onKeep}>Behold gammel</button>
      </div>
    </section>
  )
}

function AreaFields({ area, onArea, onProblem, general }) {
  const [texts, setTexts] = useState({ lat: String(area.center.lat), lng: String(area.center.lng), radius: String(area.radius_m) })
  const [error, setError] = useState('')
  function change(key, value) {
    const next = { ...texts, [key]: value }
    setTexts(next)
    const candidate = { center: { lat: decimal(next.lat), lng: decimal(next.lng) }, radius_m: decimal(next.radius) }
    const problem = areaError(candidate)
    setError(problem ?? '')
    onProblem(Boolean(problem))
    if (!problem) onArea(candidate)
  }
  useEffect(() => () => onProblem(false), []) // eslint-disable-line react-hooks/exhaustive-deps -- feltene fylles på nytt neste gang
  const msg = error || general.find((g) => g.path.startsWith('trip.area'))?.message
  return (
    <fieldset className="surface draft-area">
      <legend>Turens område</legend>
      <div className="draft-fields">
        {[['lat', 'Bredde (midtpunkt)'], ['lng', 'Lengde (midtpunkt)'], ['radius', 'Radius (meter)']].map(([key, label]) => (
          <Field key={key} id={`area-${key}`} label={label} errors={msg ? [{ message: msg }] : []}>
            {(aria) => <input {...aria} type="text" inputMode="decimal" value={texts[key]} onChange={(e) => change(key, e.target.value)} />}
          </Field>
        ))}
      </div>
      {msg && <p className="muted">Ugyldig område lagres ikke. Det forrige området beholdes.</p>}
    </fieldset>
  )
}

/**
 * @param {{
 *   draft: object, update: (fn: (draft: object) => object) => void, held?: Record<string, Array<{ field: string, message: string }>>,
 *   intro: string, participantCount?: number, saveStatus: string, publishAllowed: boolean, onPublish: () => void,
 *   publishNote?: string, publishError?: string, saveError?: import('react').ReactNode, readOnly?: boolean,
 * }} props
 */
export default function DraftEditor({ draft, update, held = {}, intro, participantCount, saveStatus, saveError, publishAllowed, onPublish, publishNote, publishError, readOnly = false }) {
  const [tab, setTab] = useState('turen')
  const [selected, setSelected] = useState(null)
  const [areaPending, setAreaPending] = useState(false)
  const [focusId, setFocusId] = useState(null) // feltet som skal få fokus etter neste tegning

  const edit = (section, id, patch) => update((d) => updateElement(d, section, id, patch))

  // KI-forslag per post (Story 6.1): instruksjonen og forslaget, slått opp på postens id. Ingenting lagres før «Bruk».
  const [instructions, setInstructions] = useState({})
  const [suggestions, setSuggestions] = useState({})
  const requests = useRef(new Map()) // id → AbortController for forslaget som lages
  const stopRequests = () => { for (const controller of requests.current.values()) controller.abort(); requests.current.clear() }
  useEffect(() => stopRequests, [])
  useEffect(() => { // et skrivebeskyttet utkast har ingen forslag
    if (!readOnly) return
    stopRequests()
    setSuggestions({})
  }, [readOnly])

  /** Ber om et nytt forslag for posten. Én forespørsel om gangen per post. Kopien `base` avgjør om posten er endret imens. */
  async function requestSuggestion(cp) {
    const instruction = instructions[cp.id] ?? ''
    if (readOnly || instructionError(instruction) || requests.current.has(cp.id)) return
    const base = Object.fromEntries(['id', ...POST_FIELDS].map((field) => [field, cp[field]]))
    const controller = new AbortController()
    requests.current.set(cp.id, controller)
    setSuggestions((all) => ({ ...all, [cp.id]: { state: 'loading' } }))
    let result
    try {
      result = await regenerate({ kind: 'post', id: cp.id, instruction, draft, signal: controller.signal })
    } catch (error) {
      if (error?.name === 'AbortError' || controller.signal.aborted) return
      console.warn('Forslaget feilet', error)
      result = { ok: false, error: { code: 'AI_FAILED' } }
    } finally {
      if (requests.current.get(cp.id) === controller) requests.current.delete(cp.id)
    }
    if (controller.signal.aborted) return
    setSuggestions((all) => ({ ...all, [cp.id]: result.ok ? { state: 'ready', post: result.post, base } : { state: 'error', message: regenerateFailureText(result.error?.code) } }))
  }
  function dropSuggestion(id) {
    requests.current.get(id)?.abort()
    requests.current.delete(id)
    setSuggestions(({ [id]: _dropped, ...rest }) => rest)
  }
  /** «Bruk»: bare posten med samme id endres, og bare når forslaget fortsatt kan brukes (applyPostSuggestion). */
  function applySuggestion(id, post, base) {
    update((d) => applyPostSuggestion(d, id, post, base).draft)
    dropSuggestion(id)
    setFocusId(`${id}-instruction`)
  }
  function keepOld(id) {
    dropSuggestion(id)
    setFocusId(`${id}-instruction`)
  }

  useEffect(() => {
    if (!focusId) return
    document.getElementById(focusId)?.focus()
    setFocusId(null)
  }, [focusId, draft])

  /** Ny programpost eller post nederst. Fokus går til tittelfeltet, og en ny post vises på kartet. */
  function addRow(section) {
    const id = crypto.randomUUID()
    update((d) => (section === 'checkpoints' ? addCheckpoint(d, id) : addProgramItem(d, id)))
    if (section === 'checkpoints') setSelected(id)
    setFocusId(`${id}-title`)
  }
  /** Fjerner etter bekreftelse. Fokus går til «Legg til»-knappen i samme fane. */
  function removeRow(section, el) {
    const sure = window.confirm(`Fjerne ${ROWS[section].what} ${named(el.title)}? Du kan ikke angre.`)
    if (!sure) return
    update((d) => removeElement(d, section, el.id))
    setFocusId(`add-${section}`)
  }
  const removeButton = (section, el) => !readOnly && (
    <button type="button" className="button danger-button small" aria-label={`Fjern ${ROWS[section].what} ${named(el.title)}`} onClick={() => removeRow(section, el)}>Fjern</button>
  )
  const addButton = (section, count) => {
    if (readOnly) return null
    const full = count >= ROWS[section].max
    return (
      <div className="draft-add">
        <button type="button" id={`add-${section}`} className="button outline" disabled={full} aria-describedby={full ? `add-${section}-limit` : undefined} onClick={() => addRow(section)}>{ROWS[section].add}</button>
        {full && <p className="muted" id={`add-${section}-limit`}>{ROWS[section].limit}</p>}
      </div>
    )
  }

  const { trip } = draft
  const items = draft.program_items
  const checkpoints = draft.checkpoints
  const teams = draft.teams
  const errors = draftErrors(draft)
  // Varsel, ikke feil: synlige tekster som nevner den hemmelige destinasjonen. Teller ikke og sperrer ikke Publiser.
  const leaks = destinationLeakWarnings(draft)
  const heldCount = Object.values(held).reduce((n, list) => n + list.length, 0)
  // Felt som ikke er lagret, vises først, så «Ikke lagret» alltid synes ved feltet
  const errorsFor = (id, ...fields) => [...(held[id] ?? []), ...(errors.byId[id] ?? [])].filter((e) => fields.includes(e.field))
  // Feil på felt som ikke har et eget inputfelt vises likevel, så tallet «N ting må rettes» alltid har noe å peke på
  const leftover = (id, shown) => {
    const rest = (errors.byId[id] ?? []).filter((e) => !shown.includes(e.field))
    return rest.length ? <ul className="draft-leftover">{rest.map((e, i) => <li key={i} className="field-error">{e.message}</li>)}</ul> : null
  }
  const period = `${formatDate(trip.start_date, { day: 'numeric', month: 'long' })} – ${formatDate(trip.end_date, { day: 'numeric', month: 'long', year: 'numeric' })}`
  const selectedPost = checkpoints.find((cp) => cp.id === selected) ?? checkpoints[0] ?? null

  const text = (section, el, field, label, extra = {}) => (
    <Field id={`${el.id}-${field}`} label={label} errors={errorsFor(el.id, field)}>
      {(aria) => extra.multiline
        ? <textarea {...aria} rows={2} value={el[field] ?? ''} onChange={(e) => edit(section, el.id, { [field]: e.target.value })} />
        : <input {...aria} type={extra.type ?? 'text'} value={el[field] ?? ''} onChange={(e) => edit(section, el.id, { [field]: e.target.value })} />}
    </Field>
  )
  const pointsField = (cp) => (
    <NumField id={`${cp.id}-points`} label="Poeng (1 til 500)" value={cp.points} parse={pointsFromInput} inputMode="numeric"
      onValue={(v) => edit('checkpoints', cp.id, { points: v })} errors={errorsFor(cp.id, 'points')} />
  )

  const tripErrors = (field) => [...(held[trip.id] ?? []).filter((e) => e.field === field), ...errors.general.filter((g) => g.path === `trip.${field}`)]
  const tripText = (field, label, multiline) => (
    <Field id={`trip-${field}`} label={label} errors={tripErrors(field)}>
      {(aria) => {
        const props = { ...aria, maxLength: TRIP_TEXT_LIMITS[field], value: trip[field] ?? '', onChange: (e) => update((d) => updateTripText(d, { [field]: e.target.value })) }
        return multiline ? <textarea {...props} rows={3} /> : <input {...props} type="text" />
      }}
    </Field>
  )
  const tripPanel = (
    <div className="surface draft-card">
      {tripText('name', 'Navn på turen')}
      {tripText('description', 'Beskrivelse', true)}
      {tripText('announcement', 'Velkomstbeskjed til deltakerne', true)}
    </div>
  )

  const programList = (
    <ul className="draft-list">
      {items.map((item) => ( // stabil rekkefølge (som utkastet), så et kort ikke hopper mens datoen eller klokkeslettet endres
        <li key={item.id} className="surface draft-card">
          {text('program_items', item, 'title', 'Tittel')}
          {text('program_items', item, 'description', 'Beskrivelse', { multiline: true })}
          <div className="draft-fields">
            {text('program_items', item, 'event_date', 'Dato', { type: 'date' })}
            {text('program_items', item, 'start_time', 'Klokkeslett', { type: 'time' })}
          </div>
          {leftover(item.id, ['title', 'description', 'event_date', 'start_time'])}
          {removeButton('program_items', item)}
        </li>
      ))}
    </ul>
  )
  const programPanel = (
    <>
      {programList}
      {addButton('program_items', items.length)}
    </>
  )

  /** Feltet for instruksjonen og «Nytt forslag» i postkortet (Story 6.1). */
  const regenerateFields = (cp, suggestion) => {
    const id = `${cp.id}-instruction`
    const value = instructions[cp.id] ?? ''
    const problem = instructionError(value)
    const loading = suggestion?.state === 'loading'
    return (
      <div className="draft-regenerate">
        <Field id={id} label="Be KI-en om et nytt forslag til posten" errors={problem && value.trim() ? [{ message: problem }] : []}>
          {(aria) => <input {...aria} type="text" value={value} aria-describedby={[aria['aria-describedby'], `${id}-help`].filter(Boolean).join(' ')}
            onChange={(e) => setInstructions((all) => ({ ...all, [cp.id]: e.target.value }))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); requestSuggestion(cp) } }} />}
        </Field>
        <p className="field-help" id={`${id}-help`}>For eksempel «gjør posten vanskeligere» eller «flytt den nærmere elven». {MIN_INSTRUCTION} til {MAX_INSTRUCTION} tegn. Ingenting endres før du trykker «Bruk».</p>
        <div className="draft-card-actions">
          <button type="button" className="button outline small" disabled={Boolean(problem) || loading} onClick={() => requestSuggestion(cp)}>Nytt forslag</button>
          <p className="field-help" role="status">{loading ? 'Lager et forslag …' : suggestion?.state === 'ready' ? 'Forslaget er klart.' : ''}</p>
        </div>
        {suggestion?.state === 'error' && <p className="field-error" role="alert">{suggestion.message}</p>}
      </div>
    )
  }
  const postIds = new Set(checkpoints.map((cp) => cp.id))
  const orphans = Object.entries(suggestions).filter(([id, sg]) => sg.state === 'ready' && !postIds.has(id))

  const postPanel = (
    <>
      {/* Funn 1 fra Oslo-testen: KI-en kjenner ikke stedet godt nok, så plasseringene må sjekkes */}
      {!readOnly && <p className="notice draft-note">Plasseringene er forslag og kan være unøyaktige. Sjekk hver post med «Vis på kartet», og trykk i kartet for å flytte den før du publiserer.</p>}
      <AreaFields area={trip.area} onProblem={setAreaPending} general={errors.general} onArea={(area) => update((d) => updateArea(d, area))} />
      {!readOnly && orphans.map(([id, suggestion]) => (
        <div key={id} className="surface draft-orphan" role="status">
          <p className="field-error">Forslaget til posten {named(suggestion.base.title)} kan ikke brukes. {APPLY_TEXTS.GONE}</p>
          <button type="button" className="button outline small" onClick={() => dropSuggestion(id)}>Lukk</button>
        </div>
      ))}
      <ul className="draft-list">
        {checkpoints.map((cp) => {
          const suggestion = readOnly ? null : suggestions[cp.id]
          const ready = suggestion?.state === 'ready'
          return (
            <li key={cp.id} className={`surface draft-card draft-post${ready ? ' has-suggestion' : ''}${selectedPost?.id === cp.id ? ' selected' : ''}`} onFocusCapture={() => setSelected(cp.id)}>
              <div className="draft-post-current">
                <h2 className="h3">{cp.position ? `${cp.position}. ` : ''}{cp.title || 'Post uten tittel'}</h2>
                {text('checkpoints', cp, 'title', 'Tittel')}
                {text('checkpoints', cp, 'description', 'Beskrivelse', { multiline: true })}
                <div className="draft-fields">
                  {pointsField(cp)}
                  <NumField id={`${cp.id}-radius_m`} label="Radius (meter)" value={cp.radius_m} parse={decimal} onValue={(v) => edit('checkpoints', cp.id, { radius_m: v })} errors={errorsFor(cp.id, 'radius_m')} />
                </div>
                <label className="form-check">
                  <input type="checkbox" checked={cp.requires_location === true} onChange={(e) => edit('checkpoints', cp.id, { requires_location: e.target.checked })} />
                  Krever at laget er på stedet
                </label>
                <div className="draft-fields">
                  <NumField id={`${cp.id}-latitude`} label="Bredde" value={cp.latitude} parse={decimal} onValue={(v) => edit('checkpoints', cp.id, { latitude: v })} errors={errorsFor(cp.id, 'latitude', 'position')} />
                  <NumField id={`${cp.id}-longitude`} label="Lengde" value={cp.longitude} parse={decimal} onValue={(v) => edit('checkpoints', cp.id, { longitude: v })} errors={errorsFor(cp.id, 'longitude')} />
                </div>
                {leftover(cp.id, ['title', 'description', 'points', 'radius_m', 'latitude', 'longitude', 'position'])}
                {!readOnly && regenerateFields(cp, suggestion)}
                <div className="draft-card-actions">
                  <button type="button" className="button outline small" onClick={() => setSelected(cp.id)}>Vis på kartet</button>
                  {removeButton('checkpoints', cp)}
                </div>
              </div>
              {ready && <PostSuggestion post={suggestion.post} base={suggestion.base} check={applyPostSuggestion(draft, cp.id, suggestion.post, suggestion.base)}
                onUse={() => applySuggestion(cp.id, suggestion.post, suggestion.base)} onKeep={() => keepOld(cp.id)} />}
            </li>
          )
        })}
      </ul>
      {addButton('checkpoints', checkpoints.length)}
    </>
  )

  const teamPanel = (
    <ul className="draft-list">
      {teams.map((team) => (
        <li key={team.id} className="surface draft-card">
          <div className="draft-fields">
            {text('teams', team, 'emoji', 'Emoji')}
            {text('teams', team, 'name', 'Lagnavn')}
          </div>
          {leftover(team.id, ['emoji', 'name'])}
        </li>
      ))}
    </ul>
  )

  const pointsPanel = (
    <ul className="draft-list surface">
      {checkpoints.map((cp) => (
        <li key={cp.id} className="draft-points-row"><span className="draft-points-title">{cp.position ? `${cp.position}. ` : ''}{cp.title || 'Post uten tittel'}</span>{pointsField(cp)}</li>
      ))}
    </ul>
  )

  const current = resolveTheme(trip.theme)
  const rawTheme = trip.theme !== null && typeof trip.theme === 'object' ? trip.theme : {}
  const themeValid = THEME_ACCENTS.includes(rawTheme.accent) && THEME_ICONS.includes(rawTheme.icon)
  const themeMissing = trip.theme === undefined
  // et halvt tema beholder den gyldige delen; resten fylles med standardtemaet
  const base = { accent: THEME_ACCENTS.includes(rawTheme.accent) ? rawTheme.accent : current.accent, icon: THEME_ICONS.includes(rawTheme.icon) ? rawTheme.icon : current.icon }
  const pick = (patch) => update((d) => updateTheme(d, { ...base, ...patch }))
  const themePanel = (
    <>
      <div className="theme-preview" style={themeVars(current)} aria-label="Forhåndsvisning av toppen på deltakersiden">
        <span className="topbar-symbol" aria-hidden="true">{ICON_SYMBOLS[current.icon].char}</span>
        <div><span className="eyebrow">{trip.destination_revealed === false ? 'Hemmelig destinasjon' : (trip.destination ?? 'Destinasjon')}</span><strong>{trip.name || 'Uten navn'}</strong></div>
      </div>
      {themeMissing && <p className="muted">Utkastet har ikke valgt tema ennå, så standardtemaet brukes.</p>}
      {!themeValid && !themeMissing && <p className="field-error">Temaet i utkastet er ugyldig. Velg en aksentfarge og et symbol.</p>}
      <fieldset className="surface theme-group">
        <legend>Aksentfarge</legend>
        <div className="theme-options">
          {THEME_ACCENTS.map((key) => {
            const on = (themeValid || themeMissing) && current.accent === key
            return (
              <button key={key} type="button" className={`theme-option${on ? ' selected' : ''}`} aria-pressed={on} onClick={() => pick({ accent: key })}>
                <span className="theme-swatch" style={{ background: ACCENT_COLORS[key].primary }} aria-hidden="true" />
                <span>{ACCENT_COLORS[key].label}</span>
                {on && <span className="theme-chosen">Valgt</span>}
              </button>
            )
          })}
        </div>
      </fieldset>
      <fieldset className="surface theme-group">
        <legend>Symbol</legend>
        <div className="theme-options">
          {THEME_ICONS.map((key) => {
            const on = (themeValid || themeMissing) && current.icon === key
            return (
              <button key={key} type="button" className={`theme-option${on ? ' selected' : ''}`} aria-pressed={on} onClick={() => pick({ icon: key })}>
                <span className="theme-char" aria-hidden="true">{ICON_SYMBOLS[key].char}</span>
                <span>{ICON_SYMBOLS[key].label}</span>
                {on && <span className="theme-chosen">Valgt</span>}
              </button>
            )
          })}
        </div>
      </fieldset>
    </>
  )

  const panels = { turen: tripPanel, program: programPanel, poster: postPanel, lag: teamPanel, poeng: pointsPanel, tema: themePanel }
  const hasMap = tab === 'poster' && selectedPost

  return (
    <main className="start draft-view">
      <div className="start-panel draft-panel">
        <span className="eyebrow">UTKAST</span>
        <h1>{trip.name || 'Uten navn'}</h1>
        <p className="muted">{intro}</p>
        <dl className="request-summary surface">
          <dt>Periode</dt><dd>{period}</dd>
          {participantCount > 0 && <><dt>Deltakere</dt><dd>{participantCount}</dd></>}
          <dt>Lag</dt><dd>{teams.length}</dd>
          <dt>Poster</dt><dd>{checkpoints.length}</dd>
        </dl>

        <div className="draft-status surface">
          {errors.count > 0
            ? <p className="field-error draft-count">{errors.count} ting må rettes før publisering</p>
            : areaPending
              ? <p className="field-error draft-count">Rett området før publisering</p>
              : heldCount > 0
                ? <p className="field-error draft-count">Rett feltene som ikke er lagret</p>
                : <p className="draft-count draft-ok">{publishAllowed ? 'Utkastet er klart for publisering' : 'Utkastet har ingen feil'}</p>}
          {leaks.length > 0 && <ul className="draft-general draft-warning" role="status">{leaks.map((l) => <li key={l.path}>{leakLabel(l.path, draft)}: {l.message}</li>)}</ul>}
          {errors.general.length > 0 && <ul className="draft-general">{errors.general.map((g, i) => <li key={`${g.path}-${i}`} className="field-error">{g.message}</li>)}</ul>}
          <div className="draft-actions">
            <button type="button" className="button gold" disabled={!publishAllowed || areaPending} onClick={onPublish}>Publiser</button>
            <p className="save-status" role="status">{saveStatus}</p>
          </div>
          {saveError}
          {publishNote && <p className="muted">{publishNote}</p>}
          {publishError && <p className="field-error" role="alert">{publishError}</p>}
        </div>

        <div role="tablist" aria-label="Utkast" className="draft-tabs">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" id={`tab-${key}`} aria-selected={tab === key} aria-controls={`panel-${key}`} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
        <div className={`draft-grid${hasMap ? ' has-map' : ''}`}>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="draft-content">
            {readOnly ? <fieldset disabled style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>{panels[tab]}</fieldset> : panels[tab]}
          </div>
          {hasMap && (
            <div className="draft-map surface">
              <h2 className="h3">{selectedPost.title || 'Post uten tittel'}</h2>
              <LocationPicker key={`${selectedPost.id}-${trip.area.center.lat}-${trip.area.center.lng}-${trip.area.radius_m}`} lat={selectedPost.latitude} lng={selectedPost.longitude} radius={selectedPost.radius_m} area={trip.area}
                onPick={({ lat, lng }) => edit('checkpoints', selectedPost.id, { latitude: lat, longitude: lng })} />
            </div>
          )}
        </div>
        <Link className="text-link" to="/mine-turer">Til Mine turer</Link>
      </div>
    </main>
  )
}
