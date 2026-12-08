// The four clubs of the Floodlight League. Every name, crest colour and kit here is made up for this game.
export const CLUBS = [
  {
    id: 'gulls', name: 'Harbour Gulls', short: 'GUL', city: 'Port Wren',
    shirt: '#f3efe4', trim: '#1d2b53', shorts: '#1d2b53', socks: '#f3efe4', number: '#1d2b53',
    keeper: '#3fb27f', crowd: ['#f3efe4', '#1d2b53', '#9fb8e8'],
    players: ['Okafor', 'Brannigan', 'Sølvi', 'Mendes', 'Tavake', 'Quill', 'Ardent', 'Hollis', 'Zuberi', 'Marlow', 'Pike'],
  },
  {
    id: 'foxes', name: 'Ember Foxes', short: 'FOX', city: 'Cinder Vale',
    shirt: '#e8622c', trim: '#1b1b1b', shorts: '#1b1b1b', socks: '#e8622c', number: '#fff4e6',
    keeper: '#d8d23a', crowd: ['#e8622c', '#1b1b1b', '#ffb47a'],
    players: ['Vasko', 'Renfrew', 'Iyer', 'Castellan', 'Dunmore', 'Ocampo', 'Frey', 'Lindqvist', 'Abara', 'Kestrel', 'Moss'],
  },
  {
    id: 'owls', name: 'Pinewood Owls', short: 'OWL', city: 'Larchmere',
    shirt: '#2f7d4a', trim: '#f2e9c9', shorts: '#f2e9c9', socks: '#2f7d4a', number: '#f2e9c9',
    keeper: '#c0392b', crowd: ['#2f7d4a', '#f2e9c9', '#7cc495'],
    players: ['Achterberg', 'Nwosu', 'Pell', 'Haldane', 'Rook', 'Sato', 'Varga', 'Ellery', 'Thorne', 'Bexley', 'Ruiz'],
  },
  {
    id: 'herons', name: 'Saltmarsh Herons', short: 'HER', city: 'Brinemouth',
    shirt: '#6b4fc0', trim: '#f2d24b', shorts: '#f2d24b', socks: '#6b4fc0', number: '#f2d24b',
    keeper: '#ff8fb1', crowd: ['#6b4fc0', '#f2d24b', '#b8a8ec'],
    players: ['Calloway', 'Dussault', 'Fenwick', 'Gallo', 'Ingram', 'Juhl', 'Kamara', 'Leclair', 'Murrow', 'Nakai', 'Orsini'],
  },
];

/** Shirt numbers by formation slot: keeper, back four, midfield four, front two. */
export const SLOT_NUMBERS = [1, 2, 5, 4, 3, 7, 8, 6, 11, 9, 10];

export function clubById(id) {
  return CLUBS.find((c) => c.id === id) ?? CLUBS[0];
}
