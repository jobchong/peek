import { round, source, type Watch } from './model';

const brand = 'Jaeger-LeCoultre';
const base = 'https://www.jaeger-lecoultre.com/sg-en/watches/master-ultra-thin/master-ultra-thin-moon-';

// The product page describes both case and movement thickness. Use the case
// measurement. Successive models with the same dial can have different cases.
function moon(
  ref: string,
  material: string,
  dial: string,
  diameter: number,
  thickness: number,
  strap = 'Black',
): Watch {
  const gold = ref.startsWith('Q1362') || ref.startsWith('Q1242');
  const diamonds = material.includes('diamonds') || ref === 'Q1242502';
  return {
    brand,
    ref,
    name: 'Master Ultra Thin Moon · ' + dial + (gold ? ' · Pink gold' : ''),
    specs: {
      ...round({
        diameter,
        thickness,
        movement: '925',
        water: '5 bar',
        reserve: 70,
        lugs: diameter === 39 ? 21 : 17,
      }),
      'Case material': gold ? '18K pink gold' : 'Stainless steel',
      Dial: dial,
      'Original strap': strap + ' alligator',
      ...(diamonds && { Diamonds: diameter === 39 ? '60 · 0.85 ct' : '56 · 0.79 ct' }),
    },
    sources: [source(brand, base + material + ref.toLowerCase())],
  };
}

function earlierMoon(gold: boolean): Watch {
  return {
    brand,
    ref: gold ? 'Q1362520' : 'Q1368420',
    name: 'Master Ultra Thin Moon · ' + (gold ? 'Ivory · Pink gold' : 'Silver'),
    specs: {
      ...round({
        diameter: 39,
        thickness: 9.9,
        movement: gold ? '925' : '925/1',
        water: '5 bar',
        reserve: 38,
      }),
      'Case material': gold ? '18K pink gold' : 'Stainless steel',
      Dial: gold ? 'Ivory' : 'Silver',
    },
    sources: [
      source(
        'Jaeger-LeCoultre · 2016–17 catalogue, p. 74',
        'https://mediastorage.jaeger-lecoultre.com/eCatalogues/Catalogue_Jaeger-LeCoultre_2016-2017_edition_EN.pdf#page=39',
      ),
      source('Ishida Shinjuku', 'https://ishida-watch.com/blog/ishida-shinjuku/post-20191022/'),
      gold
        ? source(
            'PrestigeTime',
            'https://www.prestigetime.com/preowned/Jaeger-LeCoultre-Master-Ultra-Thin-Moon-39mm-1362520-51214',
          )
        : source(
            'The Watch Agency',
            'https://www.thewatchagency.com/jaeger-lecoultre/master-ultra-thin/1368420/21086',
          ),
    ],
  };
}

export const masterMoons: Watch[] = [
  moon('Q1368430', 'stainless-steel-', 'Silver', 39, 9.3),
  moon('Q1368480', 'stainless-steel-', 'Blue', 39, 9.3),
  moon('Q1368471', 'stainless-steel-', 'Black', 39, 9.3),
  moon('Q1368460', 'steel-', 'Copper', 39, 9.3, 'Brown'),
  earlierMoon(false),
  moon('Q1248421', 'steel-', 'Silver', 36, 9.344),
  moon('Q1248420', 'stainless-steel-', 'Silver', 36, 9.4, 'Blue'),
  moon('Q124842J', 'steel-', 'Silver', 36, 9.344, 'Blue'),
  moon('Q1362580', 'pink-gold-', 'Blue', 39, 9.3, 'Blue'),
  moon('Q1362512', 'pink-gold-', 'Eggshell beige', 39, 9.284),
  moon('Q1362510', 'pink-gold-', 'Eggshell beige', 39, 9.3, 'Brown'),
  moon('Q1362503', 'pink-gold-diamonds-', 'Eggshell beige', 39, 9.3),
  moon('Q1362502', 'pink-gold-diamonds-', 'Eggshell beige', 39, 9.3, 'Brown'),
  earlierMoon(true),
  moon('Q1242521', '', 'Silver', 36, 9.34),
  moon('Q1242502', 'pink-gold-', 'Silver', 36, 9.4),
  moon('Q1242501', 'pink-gold-diamonds-', 'Silver', 36, 9.4, 'Carmine red'),
];
