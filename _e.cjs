const fs = require('fs')
const rep = (p, a, b) => { let s = fs.readFileSync(p, 'utf8'); const n = s.split(a).length - 1; if (n !== 1) throw new Error(p + ' ' + n + 'x ' + a.slice(0, 60)); fs.writeFileSync(p, s.replace(a, () => b)) }
rep('src/lib/table/reactions.js', "const GIF_URL = /^https:\/\/media\d*\.giphy", "const GIF_URL = /^https:\/\/(media\d*|i)\.giphy")
rep('src/lib/cloudSync.js', "  'mtg_app_decks'\n]", "  'mtg_app_decks',\n  // Own stickers for reactions at the game table (lib/table/reactions.js)\n  'mtg_table_stickers'\n]")
const g = 'src/lib/table/game.js'
rep(g, "import { joinChannel, randomId } from './realtime'", "import { joinChannel, randomId } from './realtime'\nimport { sanitizeReaction, REACTION_MS, MIN_GAP_MS } from './reactions'")
rep(g, "  const recordRef = useRef(record)\n", "  const recordRef = useRef(record)\n  // Reactions on screen right now (lib/table/reactions.js) — not part of the game.\n  const [reactions, setReactions] = useState([])\n  const lastReaction = useRef({})\n")
rep(g, "        'sync-reply': ({ to, seats, startedAt, events }) => { if (to === me.playerId) merge(events || [], seats, startedAt) }\n", "        'sync-reply': ({ to, seats, startedAt, events }) => { if (to === me.playerId) merge(events || [], seats, startedAt) },\n        react: (raw) => showReaction(raw)\n")
rep(g, "  // `fields.by` may name another seat on the practice table", `  // A reaction pops up for a few seconds — one per sender at a time, not more often than every 2 s.
  const showReaction = useCallback((raw) => {
    const reaction = sanitizeReaction(raw, (recordRef.current?.seats || []).map(seat => seat.playerId))
    if (!reaction) return false
    const now = Date.now()
    if (now - (lastReaction.current[reaction.by] || 0) < MIN_GAP_MS) return false
    lastReaction.current[reaction.by] = now
    const item = { ...reaction, key: randomId(8) }
    setReactions(prev => [...prev.filter(r => r.by !== item.by), item])
    setTimeout(() => setReactions(prev => prev.filter(r => r.key !== item.key)), REACTION_MS)
    return true
  }, [])
  const showReactionRef = useRef(showReaction)
  showReactionRef.current = showReaction
  /** Sends a reaction { kind, id | url } to the table (and shows it here). */
  const sendReaction = useCallback((reaction) => {
    const message = { ...reaction, by: me.playerId }
    if (showReaction(message)) channelRef.current?.send('react', message)
  }, [me.playerId, showReaction])

  // \`fields.by\` may name another seat on the practice table`)
rep(g, "  return { record, state, online: practice ? (record?.seats || []) : online, status, dispatch, boards, publishBoard, practice }", "  return { record, state, online: practice ? (record?.seats || []) : online, status, dispatch, boards, publishBoard, practice, reactions, sendReaction }")
