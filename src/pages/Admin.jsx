import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ReviewQueue from '../components/ReviewQueue.jsx'
import Dialog from '../components/Dialog.jsx'
import SignedImage from '../components/SignedImage.jsx'
import { freshUrl } from '../lib/media.js'
import OverviewTab from '../components/admin/OverviewTab.jsx'
import ProgramTab from '../components/admin/ProgramTab.jsx'
import CheckpointsTab from '../components/admin/CheckpointsTab.jsx'
import TeamsTab from '../components/admin/TeamsTab.jsx'
import { useTrip } from '../context/TripContext.jsx'
import { validateChange } from '../lib/tripEdit.js'
import { loadPublished } from '../lib/api.js'
import { showShareLink } from '../lib/account.js'

const storage = (() => { try { return window.localStorage } catch { return null } })()

const tabs = [['overview', 'Oversikt'], ['program', 'Program'], ['checkpoints', 'Rebusposter'], ['teams', 'Lag'], ['inbox', 'Innsendinger']]
const isTab = (key) => tabs.some(([name]) => name === key)

export default function Admin() {
  const { data, slug, isOrganizer, leaderboard, updateTrip, write, destroy, review, moveMember, removeMember, resetDemo, demoMode, setError, path } = useTrip()
  const [params] = useSearchParams()
  const [tab, setTab] = useState(() => (isTab(params.get('fane')) ? params.get('fane') : 'overview'))
  useEffect(() => { // lenken fra I dag skal også virke når Admin allerede er åpen
    const wanted = params.get('fane')
    if (isTab(wanted)) setTab(wanted)
  }, [params])
  const [working, setWorking] = useState(false)
  const [focusedSubmission, setFocusedSubmission] = useState(null)
  const [errors, setErrors] = useState([]) // { field, message } fra validateChange
  const [saved, setSaved] = useState('')
  // Lenken til QR-koden (funn 4 fra Oslo-testen). /del finner bare publiserte turer: i live etter status, i demo i lagringen.
  const published = useMemo(() => (demoMode ? loadPublished(storage, slug) : null), [demoMode, slug])
  const shareLink = showShareLink({ demoMode, trip: data?.trip, published })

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
  const form = { errors, setErrors, saved, setSaved, checkChange, perform, working }

  function switchTab(key) { setTab(key); setErrors([]); setSaved('') }

  const pending = data.submissions.filter((submission) => submission.status === 'pending')

  return <div className="page-stack">
    <div className="page-heading">
      <span className="eyebrow">ARRANGØRPANELET</span>
      <h1>Administrasjon<span className="copper-dot">.</span></h1>
      <p>Styr program, lag og rebus fra ett sted.</p>
      {shareLink && <Link className="button outline small" to={`/del/${encodeURIComponent(slug)}`}>Del turen (QR-kode)</Link>}
    </div>
    <div className="admin-tabs">
      {tabs.map(([key, title]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => switchTab(key)}>
        {title}{key === 'inbox' && pending.length ? <b>{pending.length}</b> : null}
      </button>)}
    </div>

    {tab === 'overview' && <OverviewTab data={data} leaderboard={leaderboard} pendingCount={pending.length} working={working} perform={perform} updateTrip={updateTrip} demoMode={demoMode} resetDemo={resetDemo} />}
    {tab === 'program' && <ProgramTab data={data} write={write} destroy={destroy} form={form} />}
    {tab === 'checkpoints' && <CheckpointsTab data={data} write={write} destroy={destroy} form={form} />}
    {tab === 'teams' && <TeamsTab data={data} working={working} perform={perform} moveMember={moveMember} removeMember={removeMember} demoMode={demoMode} />}

    {/* Køen er alltid montert (skjult), så et bytte av fane ikke avbryter Angre-fristen */}
    <section className="surface" hidden={tab !== 'inbox'}>
      <div className="section-title">
        <div><span className="eyebrow">GODKJENNING</span><h2 className="h3">Svar fra lagene</h2></div>
        <span className="pill">{pending.length} venter</span>
      </div>
      <ReviewQueue pending={pending} checkpoints={data.checkpoints} teams={data.teams} review={review} onError={setError} onFocus={setFocusedSubmission} />
    </section>
    {focusedSubmission?.url && <Dialog className="photo-modal" aria-label="Bildebevis i stort format" onClose={() => setFocusedSubmission(null)}>
      <button className="modal-close" aria-label="Lukk bilde" onClick={() => setFocusedSubmission(null)}>×</button>
      <SignedImage src={freshUrl(data.submissions, focusedSubmission.id, focusedSubmission.url)} alt="Innsendt bildebevis fra laget" />
    </Dialog>}
  </div>
}
