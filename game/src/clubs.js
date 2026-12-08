// Every team in the game: three leagues of six clubs and eight national sides. Every league, club,
// nation, kit and player name here is made up for this game. A club's squad is 11 starters and a
// bench of 5; names not written out are built from syllables, seeded by the club's id.
import { makeRng } from './rng.js';

const FIRST = ['Al', 'Bran', 'Cor', 'Dal', 'Ed', 'Fen', 'Gar', 'Hal', 'Ib', 'Jor', 'Kel', 'Lun', 'Mor', 'Nes', 'Or', 'Pel', 'Quin', 'Ros', 'Sel', 'Tam', 'Ul', 'Var', 'Wex', 'Yan', 'Zol'];
const MIDDLE = ['a', 'e', 'i', 'o', 'u', 'ar', 'en', 'il', 'or', 'um'];
const LAST = ['by', 'dell', 'fort', 'gan', 'holm', 'kin', 'ley', 'mar', 'nov', 'rick', 'son', 'ston', 'tey', 'vic', 'well', 'zek'];

function squad(id, written = []) {
  const rng = makeRng([...id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261));
  const names = [...written];
  while (names.length < 16) {
    const name = rng.pick(FIRST) + (rng() < 0.5 ? rng.pick(MIDDLE) : '') + rng.pick(LAST);
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** A team from its colours: shorts, socks, numbers and the colours its crowd wears follow from them. */
function team(id, name, short, city, shirt, trim, keeper, rating, written) {
  const light = Number.parseInt(shirt.slice(1, 3), 16) + Number.parseInt(shirt.slice(3, 5), 16) + Number.parseInt(shirt.slice(5, 7), 16) > 480;
  return {
    id, name, short, city, shirt, trim, shorts: trim, socks: shirt, number: light ? trim : '#fff4e6', keeper,
    crowd: [shirt, trim, shirt], rating, players: squad(id, written),
  };
}

export const LEAGUES = [
  {
    id: 'floodlight', name: 'Floodlight League', clubs: [
      team('gulls', 'Harbour Gulls', 'GUL', 'Port Wren', '#f3efe4', '#1d2b53', '#3fb27f', 82, ['Okafor', 'Brannigan', 'Sølvi', 'Mendes', 'Tavake', 'Quill', 'Ardent', 'Hollis', 'Zuberi', 'Marlow', 'Pike', 'Fairley', 'Osei', 'Brandt', 'Lowe', 'Tiago']),
      team('foxes', 'Ember Foxes', 'FOX', 'Cinder Vale', '#e8622c', '#1b1b1b', '#d8d23a', 80, ['Vasko', 'Renfrew', 'Iyer', 'Castellan', 'Dunmore', 'Ocampo', 'Frey', 'Lindqvist', 'Abara', 'Kestrel', 'Moss', 'Halloran', 'Petrov', 'Adeyemi', 'Cruz', 'Wynn']),
      team('owls', 'Pinewood Owls', 'OWL', 'Larchmere', '#2f7d4a', '#f2e9c9', '#c0392b', 76, ['Achterberg', 'Nwosu', 'Pell', 'Haldane', 'Rook', 'Sato', 'Varga', 'Ellery', 'Thorne', 'Bexley', 'Ruiz']),
      team('herons', 'Saltmarsh Herons', 'HER', 'Brinemouth', '#6b4fc0', '#f2d24b', '#ff8fb1', 74, ['Calloway', 'Dussault', 'Fenwick', 'Gallo', 'Ingram', 'Juhl', 'Kamara', 'Leclair', 'Murrow', 'Nakai', 'Orsini']),
      team('badgers', 'Ironbridge Badgers', 'BAD', 'Ironbridge', '#1b1b1b', '#f3efe4', '#ffd23f', 71),
      team('stags', 'Copperhill Stags', 'STA', 'Copperhill', '#8a3b12', '#ffcf5a', '#7fe7ff', 68),
    ],
  },
  {
    id: 'coast', name: 'Coastline Division', clubs: [
      team('otters', 'Tidewater Otters', 'OTT', 'Tidewater', '#3a7bd5', '#f3efe4', '#ffd23f', 79),
      team('crabs', 'Lanternport Crabs', 'CRB', 'Lanternport', '#c8202f', '#ffe14a', '#5be37d', 77),
      team('pelicans', 'Shellbank Pelicans', 'PEL', 'Shellbank', '#fff4e6', '#3a7bd5', '#ff5f52', 73),
      team('narwhals', 'Northreef Narwhals', 'NAR', 'Northreef', '#0f1a3a', '#7fe7ff', '#ffcf5a', 72),
      team('puffins', 'Galeshore Puffins', 'PUF', 'Galeshore', '#ff8a1f', '#10131c', '#7fe7ff', 69),
      team('eels', 'Brackwater Eels', 'EEL', 'Brackwater', '#3fb27f', '#10131c', '#ff8fb1', 66),
    ],
  },
  {
    id: 'ridgeway', name: 'Ridgeway League', clubs: [
      team('rams', 'Granite Peak Rams', 'RAM', 'Granite Peak', '#9aa2ad', '#c8202f', '#ffd23f', 78),
      team('anvils', 'Cinderforge Anvils', 'ANV', 'Cinderforge', '#3b4258', '#ff8a1f', '#5be37d', 75),
      team('lynx', 'Frostmoor Lynx', 'LYN', 'Frostmoor', '#9fd8ff', '#1d2b53', '#ff5f52', 74),
      team('hawks', 'Thornbury Hawks', 'HAW', 'Thornbury', '#ffe14a', '#2a0f2f', '#3fb27f', 70),
      team('moles', 'Quarrytown Moles', 'MOL', 'Quarrytown', '#5c3a21', '#f2e9c9', '#7fe7ff', 67),
      team('boars', 'Ashgrove Boars', 'BOA', 'Ashgrove', '#b03070', '#f3efe4', '#ffd23f', 65),
    ],
  },
];

/** National sides of the game's own invented countries. */
export const NATIONS = [
  team('valdoria', 'Valdoria', 'VAL', 'Valdoria', '#1d2b53', '#ffe14a', '#ff5f52', 84),
  team('kestrovia', 'Kestrovia', 'KES', 'Kestrovia', '#c8202f', '#f3efe4', '#3fb27f', 82),
  team('marrow', 'Isles of Marrow', 'MAR', 'Marrow', '#3fb27f', '#ffe14a', '#6b4fc0', 78),
  team('sunhaven', 'Sunhaven', 'SUN', 'Sunhaven', '#ffcf5a', '#3a7bd5', '#c8202f', 77),
  team('nordvale', 'Nordvale', 'NOR', 'Nordvale', '#f3efe4', '#c8202f', '#1b1b1b', 76),
  team('azuria', 'Azuria', 'AZU', 'Azuria', '#3a7bd5', '#f3efe4', '#ff8a1f', 75),
  team('tamberlo', 'Tamberlo', 'TAM', 'Tamberlo', '#ff8a1f', '#1d2b53', '#7fe7ff', 72),
  team('orrinsk', 'Orrinsk', 'ORR', 'Orrinsk', '#2a0f2f', '#ffcf5a', '#5be37d', 70),
];

// the original four keep the mixed crowds they were drawn with
LEAGUES[0].clubs[0].crowd = ['#f3efe4', '#1d2b53', '#9fb8e8'];
LEAGUES[0].clubs[1].crowd = ['#e8622c', '#1b1b1b', '#ffb47a'];
LEAGUES[0].clubs[2].crowd = ['#2f7d4a', '#f2e9c9', '#7cc495'];
LEAGUES[0].clubs[3].crowd = ['#6b4fc0', '#f2d24b', '#b8a8ec'];

/** Every club in league order; the first two are the Gulls and the Foxes. */
export const CLUBS = LEAGUES.flatMap((l) => l.clubs);

/** Shirt numbers by formation slot: keeper, back four, midfield four, front two; then the bench. */
export const SLOT_NUMBERS = [1, 2, 5, 4, 3, 7, 8, 6, 11, 9, 10];
export const BENCH_NUMBERS = [12, 14, 15, 16, 17];

export function clubById(id) {
  return CLUBS.find((c) => c.id === id) ?? NATIONS.find((c) => c.id === id) ?? CLUBS[0];
}

export function leagueOf(club) {
  return LEAGUES.find((l) => l.clubs.includes(club)) ?? null;
}
