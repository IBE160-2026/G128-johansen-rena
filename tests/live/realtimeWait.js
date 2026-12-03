// Hjelpere for sanntid i live-testene (SM-5). Tiden måles fra rett før endringen sendes til hendelsen kommer,
// ikke fra før kanalen er koblet til. Tilkoblingen kan ta flere sekunder når mange testfiler kjører samtidig,
// og den hører ikke med i kravet («innen 5 s etter godkjenning»).

const READY_TIMEOUT_MS = 15000

/**
 * Kobler til kanalen og venter til serveren lytter på databaseendringene. `SUBSCRIBED` alene er ikke nok:
 * serveren bekrefter med en systemmelding når abonnementet på Postgres er klart, og en feil der (for eksempel
 * en tabell som ikke er i publikasjonen) kommer også som systemmelding.
 */
export function ready(channel, timeoutMs = READY_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`kanalen ble ikke klar innen ${timeoutMs} ms`)), timeoutMs)
    const fail = (error) => { clearTimeout(timer); reject(error) }
    channel.on('system', {}, (payload) => {
      if (payload?.extension !== 'postgres_changes') return
      if (payload.status === 'ok') { clearTimeout(timer); resolve() } else fail(new Error(`sanntid avviste abonnementet: ${payload.message ?? payload.status}`))
    })
    channel.subscribe((status, error) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') fail(error ?? new Error(status))
    })
  })
}

/**
 * Lytter etter den første hendelsen `match` godtar. Registreres før `ready`. Kall `start()` rett før endringen
 * sendes, og `within(limit)` etterpå: den gir millisekunder fra `start()` til hendelsen, eller avviser når
 * `limit` er gått uten hendelse.
 */
export function listen(channel, { table, filter, event = '*' }, match, now = Date.now) {
  let startedAt = null
  let arrivedAt = null
  let notify = null
  channel.on('postgres_changes', { event, schema: 'public', table, filter }, (payload) => {
    if (arrivedAt !== null || !match(payload)) return
    arrivedAt = now()
    notify?.()
  })
  return {
    start() { startedAt = now() },
    within(limit, timers = { setTimeout, clearTimeout }) {
      if (startedAt === null) return Promise.reject(new Error('start() må kalles før endringen sendes'))
      return new Promise((resolve, reject) => {
        const late = () => new Error(`ingen hendelse fra ${table} innen ${limit} ms etter at endringen ble sendt`)
        const done = () => {
          timers.clearTimeout(timer)
          const ms = arrivedAt - startedAt
          if (ms <= limit) resolve(ms)
          else reject(late())
        }
        const timer = timers.setTimeout(() => { notify = null; reject(late()) }, Math.max(0, limit - (now() - startedAt)))
        if (arrivedAt !== null) done()
        else notify = done
      })
    },
  }
}
