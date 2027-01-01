// Tokens for "Spielmarke erschaffen": the usual ones with their pictures right away, all others by
// name — German or English, since Scryfall only knows the English one.

// [English, German, "power/toughness", colours, keywords] — which of several printings of a name is meant.
const COMMON = [
  ['Treasure', 'Schatz'], ['Clue', 'Hinweis'], ['Food', 'Nahrung'], ['Blood', 'Blut'], ['Map', 'Map'], ['Powerstone', 'Powerstone'],
  ['Soldier', 'Soldat', '1/1', 'W'], ['Zombie', 'Zombie', '2/2', 'B'], ['Spirit', 'Geist', '1/1', 'W', 'Flying'], ['Goblin', 'Goblin', '1/1', 'R'],
  ['Saproling', 'Saproling', '1/1', 'G'], ['Human', 'Mensch', '1/1', 'W'], ['Elf Warrior', 'Elf-Krieger', '1/1', 'G'], ['Thopter', 'Thopter', '1/1', '', 'Flying'],
  ['Servo', 'Servo', '1/1', ''], ['Insect', 'Insekt', '1/1', 'G'], ['Bird', 'Vogel', '1/1', 'W', 'Flying'], ['Cat', 'Katze', '2/2', 'G'],
  ['Wolf', 'Wolf', '2/2', 'G'], ['Beast', 'Bestie', '3/3', 'G'], ['Angel', 'Engel', '4/4', 'W', 'Flying'], ['Dragon', 'Drache', '5/5', 'R', 'Flying']
]
const GERMAN = {
  ...Object.fromEntries(COMMON.map(([english, german]) => [german.toLowerCase(), english])),
  landkarte: 'Map', kraftstein: 'Powerstone', affe: 'Ape', assassine: 'Assassin', avatar: 'Avatar', bär: 'Bear', dämon: 'Demon', dinosaurier: 'Dinosaur', echse: 'Lizard', eichhörnchen: 'Squirrel', eidechse: 'Lizard',
  einhorn: 'Unicorn', elefant: 'Elephant', elementarwesen: 'Elemental', fisch: 'Fish', fledermaus: 'Bat', frosch: 'Frog', greif: 'Griffin', hai: 'Shark',
  hase: 'Rabbit', hund: 'Dog', hydra: 'Hydra', illusion: 'Illusion', junk: 'Junk', kaninchen: 'Rabbit', kobold: 'Kobold', konstrukt: 'Construct', krabbe: 'Crab',
  krake: 'Kraken', krieger: 'Warrior', maus: 'Mouse', meervolk: 'Merfolk', minotaurus: 'Minotaur', myr: 'Myr', nashorn: 'Rhino', oger: 'Ogre', ork: 'Orc', oktopus: 'Octopus',
  pegasus: 'Pegasus', pest: 'Pest', pferd: 'Horse', phönix: 'Phoenix', pilz: 'Fungus', pilot: 'Pilot', pirat: 'Pirate', pflanze: 'Plant', ratte: 'Rat', riese: 'Giant',
  ritter: 'Knight', schaf: 'Sheep', schlange: 'Snake', schleim: 'Ooze', skelett: 'Skeleton', skorpion: 'Scorpion', spinne: 'Spider', tentakel: 'Tentacle', tintenfisch: 'Squid',
  teufel: 'Devil', baumhirte: 'Treefolk', troll: 'Troll', vampir: 'Vampire', wal: 'Whale', waschbär: 'Raccoon', wildschwein: 'Boar', schlamm: 'Ooze',
  wurm: 'Wurm', zentaur: 'Centaur', ziege: 'Goat', zwerg: 'Dwarf', golem: 'Golem', armee: 'Army', kleriker: 'Cleric', kröte: 'Frog'
}

const imageOf = (card) => card.image_uris?.normal || card.card_faces?.[0]?.image_uris?.normal || null
const token = (card, german) => ({
  id: card.id,
  name: card.name,
  label: german && german !== card.name ? german : card.name,
  image: imageOf(card),
  pt: card.power != null ? `${card.power}/${card.toughness}` : null,
  typeLine: card.type_line,
  colors: card.colors || card.card_faces?.[0]?.colors || [],
  text: card.oracle_text || ''
})

async function ask(query) {
  const response = await fetch(`https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}&unique=cards&order=name`)
  if (response.status === 404) return []
  if (!response.ok) throw new Error('Scryfall antwortet gerade nicht. Bitte gleich noch einmal versuchen.')
  return ((await response.json()).data || []).filter(imageOf)
}

let common = null
/** The usual tokens, in the order above. One request per visit. */
export function commonTokens() {
  common ??= ask(`t:token (${COMMON.map(([name]) => `!"${name}"`).join(' or ')})`)
    .then(cards => COMMON.map(([name, german, pt, colors = '', keywords = '']) => {
      const same = cards.filter(card => card.name === name && (!pt || (`${card.power}/${card.toughness}` === pt && (card.colors || []).join('') === colors && (card.keywords || []).join() === keywords)))
      const plain = same.sort((a, b) => (a.oracle_text || '').length - (b.oracle_text || '').length)[0]
      return plain && token(plain, german)
    }).filter(Boolean))
    .catch(error => { common = null; throw error })
  return common
}

/** The English name for a German one ("Soldat" → "Soldier"), or nothing. */
export const germanToken = (name) => GERMAN[String(name).trim().toLowerCase()]

/** Every token with this name; "schatz", "schat" and "treasure" find the same. */
export async function searchTokens(term) {
  const clean = term.replace(/["\\]/g, '').trim().toLowerCase()
  const german = GERMAN[clean] ? clean : clean.length > 2 && Object.keys(GERMAN).find(name => name.startsWith(clean))
  const wanted = (german && GERMAN[german]) || clean
  let cards = await ask(`t:token name:"${wanted}"`)
  if (!cards.length && wanted !== clean) cards = await ask(`t:token name:"${clean}"`)
  // Exact names first, double-faced tokens ("A // B") last.
  const rank = (card) => (card.name.toLowerCase() === wanted.toLowerCase() ? 0 : card.name.includes(' // ') ? 2 : 1)
  return cards.sort((a, b) => rank(a) - rank(b)).slice(0, 40).map(card => token(card))
}
