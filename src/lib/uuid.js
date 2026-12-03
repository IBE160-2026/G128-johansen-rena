// crypto.randomUUID finnes bare i en sikker kontekst (https eller localhost). Når en telefon åpner appen fra PC-en over
// lokalnettet (http://192.168…), mangler den, og innsending, bilder og nye programposter i demo krasjet.
// crypto.getRandomValues finnes også over http, så UUID-en lages av den i stedet.

/** UUID versjon 4 (RFC 9562) av 16 tilfeldige byte. */
export function uuidFromBytes(bytes) {
  if (!bytes || bytes.length !== 16) throw new Error('Trenger 16 byte.')
  const b = Uint8Array.from(bytes)
  b[6] = (b[6] & 0x0f) | 0x40 // versjon 4
  b[8] = (b[8] & 0x3f) | 0x80 // variant 10xx
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Legger til `randomUUID` på crypto-objektet hvis den mangler. Gir true når reserven ble lagt til. */
export function installRandomUUID(cryptoObject) {
  if (!cryptoObject || typeof cryptoObject.randomUUID === 'function') return false
  if (typeof cryptoObject.getRandomValues !== 'function') return false
  cryptoObject.randomUUID = () => uuidFromBytes(cryptoObject.getRandomValues(new Uint8Array(16)))
  return true
}
