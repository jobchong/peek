import { round, source, type Watch, type Details } from './model';

function nomos(ref: string, name: string, page: string, details: Details): Watch {
  return {
    brand: 'NOMOS Glashütte',
    ref,
    name,
    specs: round(details),
    sources: [source('NOMOS Glashütte', 'https://nomos-glashuette.com/en-us/' + page + '-' + ref)],
  };
}
// These are current-production specifications. Older examples of the same
// numeric references may use the Alpha movement.
const tangente35 = {
  diameter: 35,
  thickness: 6.2,
  length: 45,
  lugs: 18,
  movement: 'DUW 4001',
  water: '5 atm',
  reserve: 53,
};
const tangente38 = { ...tangente35, diameter: 37.5, thickness: 6.8, length: 47.7, lugs: 19 };
const campus38 = {
  ...tangente35,
  diameter: 38.5,
  thickness: 8.5,
  length: 48.9,
  lugs: 20,
  water: '10 atm',
};
export const nomosWatches: Watch[] = [
  nomos('101', 'Tangente 35 · Steel back', 'tangente/tangente', tangente35),
  nomos('139', 'Tangente 35 · Sapphire back', 'tangente/tangente', { ...tangente35, thickness: 6.6 }),
  nomos('164', 'Tangente 38 · Sapphire back', 'tangente/tangente-38', tangente38),
  nomos('165', 'Tangente 38 · Steel back', 'tangente/tangente-38', { ...tangente38, thickness: 6.7 }),
  {
    brand: 'NOMOS Glashütte',
    ref: '389',
    name: 'Orion 38 Midnight Blue',
    specs: round({
      diameter: 38,
      thickness: 8.9,
      length: 48,
      movement: 'Alpha',
      water: 30,
      reserve: 43,
      lugs: 19,
    }),
    sources: [
      source(
        'Jewels by Love',
        'https://www.jewelsbylove.com/orion-38-midnight-blue-domed-sapphire-crystal-glass-back.html',
      ),
    ],
  },
  nomos('708', 'Club Campus 36', 'club/club-campus', {
    ...campus38,
    diameter: 36,
    thickness: 8.2,
    length: 44.3,
    lugs: 18,
  }),
  nomos('735', 'Club Campus 38', 'club/club-campus-38', campus38),
  nomos('736', 'Club Campus 38 Night', 'club/club-campus-38-night', { ...campus38, length: 46.7 }),
  nomos('745', 'Club Sport neomatik · Petrol', 'club/club-sport-neomatik-petrol', {
    diameter: 37,
    thickness: 8.3,
    length: 47.7,
    lugs: 18,
    movement: 'DUW 3001',
    water: '20 atm',
    reserve: 43,
  }),
];
