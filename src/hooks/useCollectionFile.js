import { useState } from 'react'
import { loadCollection, parseCollectionCsv, saveCollection } from '../lib/collection'
import { formatCards, formatNumber } from '../lib/format'

/**
 * Reading a ManaBox CSV from anywhere on the site (choose or drop). The file replaces the whole
 * collection — so when it holds fewer cards than the current one (a single binder exported by
 * mistake), it is put on hold first: `held` = { cards, before } until confirm() or cancel().
 */
export function useCollectionFile(onSaved) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [held, setHeld] = useState(null)

  const save = (parsed) => {
    try {
      saveCollection(parsed)
    } catch {
      setError('Der Browserspeicher ist voll – die Sammlung wurde nicht gespeichert.')
      return
    }
    setHeld(null)
    onSaved(parsed)
  }
  const read = async (file) => {
    setError('')
    setHeld(null)
    if (!file) return
    if (!/\.csv$/i.test(file.name)) {
      setError(`„${file.name}“ ist keine CSV-Datei. In ManaBox: Sammlung, Exportieren, CSV.`)
      return
    }
    setBusy(true)
    try {
      const parsed = await parseCollectionCsv(file)
      const before = loadCollection()?.totalCards || 0
      if (parsed.totalCards < before) setHeld({ parsed, cards: parsed.totalCards, before })
      else save(parsed)
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    error,
    held: held && { cards: formatCards(held.cards), before: formatNumber(held.before) },
    read,
    confirm: () => save(held.parsed),
    cancel: () => setHeld(null)
  }
}
