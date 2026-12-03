// Sanntid i live-modus. Supabase bekrefter med en systemmelding når kanalen lytter på databaseendringer,
// både første gang og etter at forbindelsen er koblet opp igjen. Endringer fra før det kommer aldri som
// hendelser, så appen henter turen på nytt da (målt mot tripbuilder-ai 3. desember 2026).

/** Sann når systemmeldingen sier at abonnementet på databaseendringer er klart. */
export function isChangesReady(payload) {
  return payload?.extension === 'postgres_changes' && payload?.status === 'ok'
}
