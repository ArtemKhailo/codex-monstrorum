// The API has no data about where monsters live, so this table is hand-made.
// Realms are chosen by latitude only: it is a game, not a climate model.

export const REALMS = {
  arctic: {
    name: 'Arctic realm',
    fromLatitude: 60,
    blurb: 'Frozen tundra and glaciers, where only the hardiest creatures survive.',
    monsters: ['adult-white-dragon', 'frost-giant', 'yeti', 'winter-wolf', 'polar-bear', 'remorhaz', 'mammoth'],
  },
  temperate: {
    name: 'Temperate realm',
    fromLatitude: 35,
    blurb: 'Forests, hills and old roads — the classic adventuring country.',
    monsters: ['owlbear', 'adult-green-dragon', 'werewolf', 'dryad', 'brown-bear', 'dire-wolf', 'ettercap', 'green-hag'],
  },
  desert: {
    name: 'Desert realm',
    fromLatitude: 23.5,
    blurb: 'Sand seas and ruined tombs under a merciless sun.',
    monsters: ['adult-blue-dragon', 'mummy', 'giant-scorpion', 'lamia', 'gynosphinx', 'jackalwere', 'giant-vulture'],
  },
  tropics: {
    name: 'Tropical realm',
    fromLatitude: 0,
    blurb: 'Jungles, swamps and warm coasts teeming with life.',
    monsters: ['adult-black-dragon', 'giant-crocodile', 'giant-ape', 'couatl', 'giant-constrictor-snake', 'lizardfolk', 'tyrannosaurus-rex'],
  },
};

export const REALM_IDS = Object.keys(REALMS); // from the coldest to the hottest

export function realmFromLatitude(latitude) {
  const distanceFromEquator = Math.abs(latitude);
  return REALM_IDS.find((id) => distanceFromEquator >= REALMS[id].fromLatitude);
}

/** n different random items from a list */
export function pickRandom(list, n) {
  return [...list]
    .map((item) => ({ item, key: Math.random() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, n)
    .map(({ item }) => item);
}
