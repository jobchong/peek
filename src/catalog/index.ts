import { casios, citizens, grandSeikos, orients, seikos } from './japan';
import { cartiers, hamiltons, longinesWatches, omegas, rolexes, tissots, tudors } from './swiss';
import { moonSwatches, pateks, pilots, reversos, royalOaks } from './collections';
import { nomosWatches } from './nomos';
import { classics } from './classics';
import { rolexVariants } from './rolex';
import { masterMoons } from './moon';
import { brandKey } from '../shared/utils';
import type { Watch } from './model';

export type { Watch };
export const watches: Watch[] = [
  ...tudors,
  ...rolexes,
  ...omegas,
  ...grandSeikos,
  ...seikos,
  ...casios,
  ...tissots,
  ...cartiers,
  ...orients,
  ...citizens,
  ...hamiltons,
  ...longinesWatches,
  ...nomosWatches,
  ...moonSwatches,
  ...pateks,
  ...pilots,
  ...reversos,
  ...masterMoons,
  ...royalOaks,
  ...classics,
];

export interface WatchMatch {
  kind: 'reference' | 'name' | 'ambiguous';
  matches: Watch[];
}

const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[‐‑‒–—−]/g, '-');
const compact = (text: string) => normalize(text).replace(/[^A-Z0-9]/g, '');
const brands = [...new Set(watches.map((watch) => watch.brand))];
export function titleBrand(title: string) {
  const name = compact(title);
  if (/^JLC\b/i.test(title)) return 'Jaeger-LeCoultre';
  return brands.find((brand) => name.startsWith(compact(brand)));
}
const refs = new Map<string, Watch>();
const partial = new Set<string>();
const models = new Map(watches.map((w) => [w.ref, w]));

// Only index known aliases. Never use a substring of a full reference as a match.
function alias(model: Watch, ...keys: string[]) {
  for (const key of keys) refs.set(compact(key), model);
}
// A code missing a strap or color suffix identifies a case family. It is a
// suggestion, so the overlay must not automatically fetch variant prices.
function familyCode(model: Watch, ...keys: string[]) {
  alias(model, ...keys);
  for (const key of keys) partial.add(compact(key));
}
for (const watch of watches) {
  const { ref, brand } = watch;
  alias(watch, ref);
  if (brand === 'Rolex') {
    alias(watch, 'M' + ref);
    const suffix = rolexVariants[ref];
    if (suffix) alias(watch, ref + suffix, 'M' + ref + suffix);
  }
  if (brand === 'Tudor') {
    const base = ref.split('-')[0];
    alias(watch, ref.slice(1));
    familyCode(watch, base, base.slice(1));
  }
  if (brand === 'Grand Seiko') alias(watch, ref + 'G');
  if (brand === 'Jaeger-LeCoultre') {
    const code = ref.replace(/^Q/, '');
    alias(watch, 'Q' + code, 'JLQ' + code);
    if (/^\d{7}$/.test(code)) alias(watch, code);
  }
  if (brand === 'Seiko') {
    if (ref.startsWith('SKX')) alias(watch, ref + 'K1', ref + 'K2', ref + 'J1');
    else alias(watch, ref.slice(0, -2));
  }
  if (brand === 'Cartier') alias(watch, 'CR' + ref);
  if (brand === 'Casio') familyCode(watch, ref.slice(0, ref.lastIndexOf('-')));
  if (brand === 'Orient') familyCode(watch, ref.slice(0, -3));
}
alias(models.get('RA-AA0001B39B')!, 'RA-AA0001B19B');
alias(models.get('RA-AA0002L39B')!, 'RA-AA0002L19A');
alias(models.get('RA-AA0003R39B')!, 'RA-AA0003R19A');
alias(models.get('RA-AA0004E39B')!, 'RA-AA0004E19A');
alias(models.get('RA-AC0M04Y30B')!, 'RA-AC0M04Y10B');
alias(models.get('RA-AC0M03S30B')!, 'RA-AC0M03S10B');
alias(models.get('F-91W-1')!, 'F91W-1DF');
alias(models.get('A168WA-1')!, 'A168W-1', 'A168WA-1W');
alias(models.get('A158WA-1')!, 'A158W-1');
alias(models.get('PAM01312')!, 'PAM1312');

// A selected model already has a structured identity. Only merge it with
// a catalog entry when the entire reference is a known alias for that brand.
export function catalogReference(ref: string): Watch | undefined {
  const value = normalize(ref).trim();
  if (value.length > 75 || !/^[A-Z\d][A-Z\d ./_-]*[A-Z\d]$/.test(value)) return;
  const key = compact(value);
  return partial.has(key) ? undefined : refs.get(key);
}
export function catalogWatch(brand?: string, ref?: string): Watch | undefined {
  if (!brand || !ref) return;
  const watch = catalogReference(ref);
  if (!watch) return;
  if (brandKey(watch.brand) === brandKey(brand)) return watch;
}

const longestKey = Math.max(...[...refs.keys()].map((ref) => ref.length));
const accessoryPart =
  /\b(?:STRAPS?|BRACELETS?|BANDS?|BUCKLES?|SPRING BARS?|CLASPS?|LINKS?|END ?LINKS?|BEZELS?|INSERTS?|CROWNS?|HANDS|WATCH ?BANDS?|WATCH ?STRAPS?|CASES?|CASE ?BACKS?|SCREEN PROTECTORS?|DIALS?|PARTS?|BOX(?:ES)?|TOOLS?|KITS?)\b/;
function isAccessory(text: string) {
  if (
    /\b(?:REPLICA|FAKE|KNOCKOFF|DUPE|HOMAGE TO|ALTERNATIVE TO|SCREEN PROTECTORS?|SPRING BARS?|T852\d*)\b/.test(
      text,
    )
  )
    return true;
  if (!accessoryPart.test(text)) return false;
  if (/^FOR |\b(?:REPLACEMENT|AFTERMARKET|SPARE|COMPATIBLE|DESIGNED FOR|SUITABLE FOR)\b/.test(text))
    return true;
  if (
    /\b(?:STRAPS?|BRACELETS?|BANDS?|CLASPS?|LINKS?|BOX|DIALS?|PARTS?|PROTECTORS?|INSERTS?|BEZELS?|CROWNS?|CASES?|CASE ?BACKS?|KITS?) (?:ONLY|FOR|TO FIT|FITS?)\b/.test(
      text,
    )
  )
    return true;
  // A strap is also mentioned in many legitimate watch descriptions.
  if (/\b(?:WITH|ON|WRISTWATCH|DIAL|MOVEMENT|CASE|CHRONOGRAPH)\b/.test(text)) return false;
  if (/\b(?:WATCH ?(?:BANDS?|STRAPS?)|BEZEL INSERTS?|END ?LINKS?|LINKS?|BUCKLES?|CLASPS?)\b/.test(text))
    return true;
  return (
    /\b(?:STRAPS?|BANDS?)\b|\b[A-Z0-9]*\d{3}[A-Z0-9]* BRACELETS?$/.test(text) && !/\bWATCH\b/.test(text)
  );
}

const makerContext: Record<string, RegExp> = {
  Rolex: /\b(?:ROLEX|SUBMARINER|DAYTONA|DATEJUST|EXPLORER|OYSTER|AIR KING)\b/,
  Tudor: /\bTUDOR\b/,
  Sinn: /\bSINN\b/,
  'Jaeger-LeCoultre': /\b(?:JLC|JAEGER LECOULTRE|JAEGERLECOULTRE|REVERSO)\b/,
};
const numericContext = /\b(?:WATCH|WRISTWATCH|REF|REFERENCE)\b/;
const otherBrand =
  /\b(?:APPLE|SAMSUNG|SEIKO|CASIO|TISSOT|CARTIER|OMEGA|ORIENT|GARMIN|FITBIT|NOMOS|HAMILTON|LONGINES|CITIZEN|ROLEX|TUDOR|SINN|JLC|JAEGER|MIDO|BREITLING|HUBLOT|PANERAI|ORIS|ZENITH|HEUER)\b/;
const nomosContext = /\b(?:NOMOS|TANGENTE|CLUB CAMPUS|ORION 38)\b/;
// Don't mistake the last three digits of $1,389 for a NOMOS reference. A
// currency followed by its own amount can also immediately follow a watch ID.
const money = /(?:[$£€¥₹₩]|\b(?:USD|CAD|CHF|EUR|SGD|AUD|GBP|HKD|CNY|INR|JPY))\s*(?:\d{1,3}[., ]\s*)?$/;
const priceSuffix = /^(?:[.,]\d|\s*(?:USD|CAD|CHF|EUR|SGD|AUD|GBP|HKD|CNY|INR|JPY)\b(?!\s*\d))/;

// An unavailable variant with an explicit reference must not inherit data from
// a vaguely similar model name, e.g. a different bracelet, crystal or movement.
function unsupportedReference(text: string): boolean {
  if (nomosContext.test(text) && /\b\d{3}\b(?! (?:M|BAR|ATM|FT)\b)/.test(text)) return true;
  if (makerContext.Sinn.test(text) && /\b556 \d{3}\b/.test(text)) return true;
  if (/\b(?:CAW\d{3}[A-Z]|Q?\d{7})\b/.test(text)) return true;
  if (/\b155[01]0ST\b/.test(text)) return /\b155[01]0ST (?:OO|OR|BC)\b/.test(text);
  if (/\b(?:IW\d{6}|SO33[A-Z]\d{3}|RA [A-Z0-9]{7,10})\b/.test(text)) return true;
  if (/\b(?:H\d{8}|NJ\d{4} ?[A-Z0-9]{3}|L\d ?\d{3} ?\d ?\d{2} ?\d)\b/.test(text)) return true;
  return (
    /\b(?:M?\d{5,6}[A-Z]{0,3}|M?\d{4}[A-Z][A-Z0-9]{3,}|(?:SPB|SRP[A-Z]|S[BL][A-Z]{2}|SSK|SSC|SKX|SLA|SARB)\d{3}\w*|(?:CR)?W[A-Z]{3}\d{4})\b/.test(
      text,
    ) || /\b(?:T\d{3} ?\d{3} ?\d{2} ?\d{3} ?\d{2}|\d{3}(?: ?\d{2}){4} ?\d{3})\b/.test(text)
  );
}

// A bounded window permits dotted Omega numbers, Tissot SKUs and split refs
// such as 'SPB 143 J1' while rejecting numbers embedded in unrelated SKUs.
function byReference(raw: string, text: string): WatchMatch | null {
  let complete = false;
  const parts = [...raw.matchAll(/[A-Z0-9]+/g)];
  const found = new Set<Watch>();
  const bareRefs = parts.every((p) => refs.has(p[0]) || /^(?:VS|VERSUS|OR|AND)$/.test(p[0]));
  for (let i = 0; i < parts.length; i++) {
    const start = parts[i].index;
    let key = '';
    let candidate: Watch | undefined;
    for (let j = i; j < Math.min(i + 9, parts.length); j++) {
      const { 0: part, index } = parts[j];
      if (j > i && !/^[ ._/-]+$/.test(raw.slice(parts[j - 1].index + parts[j - 1][0].length, index)))
        break;
      key += part;
      if (key.length > longestKey) break;
      const watch = refs.get(key);
      if (!watch) continue;
      const after = raw.slice(index + part.length, index + part.length + 24);
      if (/^\d+$/.test(key) && key.length <= 7) {
        if (money.test(raw.slice(Math.max(start - 10, 0), start)) || priceSuffix.test(after)) continue;
        // Only reassemble short numeric references in a documented format.
        // Common prices, counts or ID fragments can look like e.g. 124 060.
        if (i !== j) {
          const written = raw.slice(start, index + part.length);
          if (written !== watch.ref && !/^(?:\d{3}[ .]\d{2}[ .]\d{2}|556 010)$/.test(written)) continue;
        }
        // NOMOS uses three digits. Bare numbers this short also occur on
        // almost every shopping page, so always require the maker or line.
        if (key.length <= 4) {
          if (!nomosContext.test(text) || /\b(?:ISBN|TEXTBOOK|COURSE|BOOK)\b/.test(text)) continue;
        } else {
          const context = makerContext[watch.brand]?.test(text) || raw.trim() === watch.ref;
          if (!bareRefs && !context && (otherBrand.test(text) || !numericContext.test(text))) continue;
        }
      }
      if (
        watch.brand === 'Rolex' &&
        /^M?\d+$/.test(key) &&
        /^[ ._-]+(?:LV|LN|LB|BLRO|BLNR|VTNR|GRNR)\b/.test(after)
      )
        continue;
      if (watch.brand === 'Tudor' && !key.endsWith('0001') && /^[ ._-]+0\d{3}\b/.test(after)) continue;
      if (watch.brand === 'Jaeger-LeCoultre' && /^[-._/][A-Z0-9]/.test(after)) continue;
      if (watch.brand === 'Casio' && key !== compact(watch.ref) && /^[-._]\d/.test(after)) continue;
      if (watch.brand === 'Seiko' && /^[ ._-]+[KJP]\d\b/.test(after)) continue;
      candidate = watch;
      if (!partial.has(key)) complete = true;
    }
    if (candidate) found.add(candidate);
  }
  if (!found.size) return null;
  return { kind: found.size > 1 ? 'ambiguous' : complete ? 'reference' : 'name', matches: [...found] };
}

type Filter = (watch: Watch) => boolean;
const references = (...ids: string[]) => ids.map((id) => models.get(id)!);
function byName(text: string): Watch[] {
  const has = (pattern: RegExp) => pattern.test(text);
  const matches = new Set<Watch>();
  const add = (list: Watch[], ...rules: [RegExp, Filter][]) => {
    for (const [pattern, filter] of rules) {
      if (has(pattern)) list = list.filter(filter);
    }
    for (const watch of list) matches.add(watch);
  };
  const starts =
    (prefix: string): Filter =>
    (w) =>
      w.name.startsWith(prefix);
  const named =
    (pattern: RegExp): Filter =>
    (w) =>
      pattern.test(w.name);
  const size =
    (n: number): Filter =>
    (w) =>
      w.specs.Diameter === n + ' mm';

  if (has(/\b(?:BLACK BAY (?:58|FIFTY ?EIGHT)|BB ?58)\b/)) {
    if (has(/\bGMT\b/)) add(references('M7939G1A0NRU-0001'));
    else if (has(/\b(?:18K|18 KT|YELLOW GOLD)\b/)) add(references('M79018V-0001'));
    else if (!has(/\b(?:925|SILVER|BRONZE)\b/)) {
      add(
        tudors.filter(starts('Black Bay 58 ·')),
        [/\b(?:NAVY|BLUE)\b/, named(/Blue/)],
        [/\b(?:BURGUNDY|RED)\b/, named(/Burgundy/)],
        [/\b(?:BLACK DIAL|BLACK BEZEL|58 BLACK(?! BAY)|GILT)\b/, named(/· Black/)],
        [/\b(?:METAS|MASTER CHRONOMETER|MT5400 U)\b/, (w) => w.specs.Movement === 'MT5400-U'],
        [/\b(?:MT5402|GILT|ORIGINAL)\b/, (w) => w.specs.Movement === 'MT5402'],
      );
    }
  }
  if (has(/\b(?:BLACK BAY (?:54|FIFTY FOUR)|BB ?54)\b/) && !has(/\b(?:BLUE|LAGOON)\b/))
    add(references('M79000N-0001'));
  if (has(/\bBLACK BAY PRO\b/) && !has(/\b(?:WHITE|OPALINE)\b/)) add(references('M79470-0001'));
  if (has(/\bTUDOR RANGER 39/)) add(references('M79950-0001'));
  if (has(/\bPELAGOS\b/) && !has(/\b(?:FXD|LHD|ULTRA)\b/)) {
    add(
      tudors.filter(starts('Pelagos')),
      [/\b39(?:MM)?\b/, size(39)],
      [/\b42(?:MM)?\b/, size(42)],
      [/\bBLUE\b/, named(/Blue/)],
    );
  }

  if (has(/\bSUBMARINER\b/) && has(/\b(?:ROLEX|SUBMARINER (?:DATE|NO DATE))\b/)) {
    const noDate = has(/\b(?:NO DATE|NON DATE|WITHOUT DATE|NODATE)\b/);
    add(
      rolexes.filter(starts('Submariner')),
      [/\b40(?:MM)?\b/, size(40)],
      [/\b41(?:MM)?\b/, size(41)],
      [/\bDATE\b|\bNODATE\b/, named(noDate ? /No Date/ : /^Submariner Date/)],
      [/\bGREEN\b/, named(/Green|Hulk/)],
      [/\bHULK\b/, named(/Hulk/)],
      [/\bSTARBUCKS\b/, named(/Green/)],
      [/\bBLACK\b/, (w) => !w.name.includes('Green') && !w.name.includes('Hulk')],
    );
  }
  if (
    has(/\bROLEX\b/) &&
    has(/\bDAYTONA\b/) &&
    !has(/\b(?:GOLD|PLATINUM|TWO TONE|OYSTERFLEX|METEORITE)\b/)
  ) {
    add(
      rolexes.filter(starts('Cosmograph Daytona')),
      [/\b4130\b/, (w) => w.specs.Movement === '4130'],
      [/\b4131\b/, (w) => w.specs.Movement === '4131'],
    );
  }
  if (has(/\bROLEX EXPLORER\b/)) {
    if (has(/\bEXPLORER (?:II|2)\b/)) add(references('226570'));
    else
      add(
        references('124270', '224270', '214270', '114270'),
        [/\b36(?:MM)?\b/, size(36)],
        [/\b39(?:MM)?\b/, size(39)],
        [/\b40(?:MM)?\b/, size(40)],
        [/\b3130\b/, (w) => w.ref === '114270'],
        [/\b3230\b/, (w) => w.ref !== '114270'],
      );
  }
  if (has(/\bROLEX\b/) && has(/\b(?:GMT MASTER (?:II|2)|PEPSI|BATMAN|BATGIRL|SPRITE|BRUCE WAYNE)\b/)) {
    add(
      rolexes.filter(starts('GMT-Master')),
      [/\b(?:BATMAN|BATGIRL|BLNR)\b/, (w) => w.ref.endsWith('BLNR')],
      [/\b(?:PEPSI|BLRO)\b/, (w) => w.ref.endsWith('BLRO')],
      [/\b(?:SPRITE|VTNR)\b/, (w) => w.ref.endsWith('VTNR')],
      [/\b(?:BRUCE WAYNE|GRNR)\b/, (w) => w.ref.endsWith('GRNR')],
    );
  }

  if (
    has(
      /\b(?:OMEGA SPEEDMASTER|SPEEDMASTER (?:PROFESSIONAL|MOONWATCH)|OMEGA MOONWATCH|MOONWATCH (?:PROFESSIONAL|HESALITE|SAPPHIRE))\b/,
    ) &&
    !has(
      /\b(?:RACING|REDUCED|DARK SIDE|SUPER RACING|SPEEDMASTER 38|SPEEDMASTER 57|MOONSWATCH|SWATCH|ED WHITE|CALIBRE 321)\b/,
    )
  ) {
    add(
      omegas.filter(starts('Speedmaster')),
      [/\b3861\b/, (w) => w.specs.Movement === '3861'],
      [/\b1861\b/, (w) => w.specs.Movement === '1861'],
      [/\bWHITE\b/, named(/White/)],
      [/\bHESALITE\b/, named(/Hesalite|1861/)],
      [/\bSAPPHIRE\b/, (w) => w.specs.Crystal === 'Sapphire'],
      [/\bBLACK\b/, (w) => !w.name.includes('White')],
    );
  }
  if (
    has(/\bSEAMASTER (?:DIVER )?300 ?M\b/) ||
    (has(/\b(?:OMEGA|SEAMASTER)\b/) && has(/\b(?:NO TIME TO DIE|NTTD|007)\b/))
  ) {
    if (has(/\b(?:007|NTTD|NO TIME TO DIE)\b/)) add(references('210.90.42.20.01.001'));
    else
      add(
        omegas.filter(starts('Seamaster Diver')),
        [/\bBLACK\b/, named(/Black/)],
        [/\bBLUE\b/, named(/Blue/)],
        [/\bGREEN\b/, named(/Green/)],
        [/\bWHITE\b/, named(/White/)],
      );
  }

  if (
    has(/\b(?:OMEGA|SEAMASTER)\b/) &&
    has(/\bAQUA TERRA\b/) &&
    !has(/\b(?:WORLD ?TIMER|SHADES|GMT)\b/)
  ) {
    add(
      omegas.filter(starts('Seamaster Aqua Terra')),
      [/\b38(?:MM)?\b/, size(38)],
      [/\b41(?:MM)?\b/, size(41)],
      [/\bBLACK\b/, named(/Black/)],
      [/\bBLUE\b/, named(/Blue/)],
    );
  }

  if (has(/\b(?:GRAND SEIKO|GS)\b/)) {
    if (has(/\bSNOWFLAKE\b/)) add(references(has(/\b(?:QUARTZ|9F62|37MM)\b/) ? 'SBGX355' : 'SBGA211'));
    if (has(/\b(?:SHUNBUN|CHERRY BLOSSOM)\b/)) add(references('SBGA413'));
    if (has(/\bTAISETSU\b/)) add(references('SBGA415'));
    if (has(/\bSKY ?FLAKE\b/)) add(references('SBGA407'));
    if (has(/\bOMIWATARI\b/)) add(references('SBGY007'));
    if (has(/\bWHITE BIRCH\b/))
      add(
        references('SLGH005', 'SLGA009'),
        [/\b(?:HI ?BEAT|9SA5)\b/, named(/Hi-Beat/)],
        [/\b(?:SPRING DRIVE|9RA2)\b/, named(/Spring Drive/)],
      );
  }
  if (has(/\bSEIKO\b/) && has(/\bALPINIST\b/)) {
    add(references('SPB155J1', 'SPB121J1'), [/\b(?:BABY|38MM)\b/, named(/Baby/)]);
  }
  if (has(/\bSEIKO 5 SPORTS GMT\b/))
    add(
      seikos.filter(starts('5 Sports GMT')),
      [/\bBLUE\b/, named(/Blue/)],
      [/\bBLACK\b/, named(/Black/)],
      [/\bORANGE\b/, named(/Orange/)],
    );
  if (has(/\b(?:ORIENT )?KAMASU\b/) && !has(/\bKAMASU (?:II|2)\b/))
    add(
      orients.filter(starts('Kamasu')),
      [/\bRED\b/, named(/Red/)],
      [/\bBLUE\b/, named(/Blue/)],
      [/\bBLACK\b/, named(/Black/)],
      [/\bGREEN\b/, named(/Green/)],
    );
  if (
    has(/\b(?:TISSOT PRX|PRX (?:QUARTZ|POWERMATIC))\b/) &&
    !has(/\b(?:CHRONO|CHRONOGRAPH|DIGITAL)\b/)
  ) {
    add(
      tissots.filter(starts('PRX')),
      [/\b35(?:MM)?\b/, size(35)],
      [/\b40(?:MM)?\b(?! 5 *MM)/, size(40)],
      [/\b(?:POWER ?MATIC|AUTOMATIC)\b/, named(/Powermatic/)],
      [/\bQUARTZ\b/, named(/Quartz/)],
      [/\bGREEN\b/, named(/Green/)],
      [/\bBLACK\b/, named(/Black/)],
      [/\bBLUE\b/, named(/Blue/)],
      [/\bICE BLUE\b/, named(/Ice Blue/)],
      [/\bCARBON\b/, named(/Carbon/)],
    );
  }
  if (has(/\b(?:SANTOS DE CARTIER|CARTIER SANTOS)\b/) && !has(/\b(?:DUMONT|GALBEE|100|BLUE|GOLD)\b/)) {
    add(
      cartiers.filter(starts('Santos')),
      [/\b(?:MEDIUM|35 1)\b/, named(/Medium/)],
      [/\b(?:LARGE|39 8)\b/, named(/Large/)],
      [/\bGREEN\b/, named(/Green/)],
      [/\b(?:WHITE|SILVER|SILVERED)\b/, named(/Silver/)],
    );
  }
  if (has(/\bCARTIER\b/) && has(/\bTANK MUST\b/) && !has(/\b(?:SOLAR|SOLARBEAT|LEATHER|GOLD)\b/)) {
    const xl = has(/\b(?:XL|EXTRA LARGE)\b/);
    add(
      cartiers.filter(starts('Tank Must')),
      [/\bSMALL\b/, named(/Small/)],
      [/\b(?:LARGE|XL)\b/, named(xl ? /XL/ : /Large/)],
    );
  }
  if (has(/\b(?:CASIO AE ?1200|CASIO ROYALE)\b/))
    add(
      casios.filter(starts('World Time')),
      [/\b(?:STEEL|SILVER)\b/, named(/Steel/)],
      [/\bRESIN\b/, named(/Resin/)],
    );
  if (has(/\b(?:CASIO DURO|CASIO MARLIN)\b/) && has(/\bBLACK\b/)) add(references('MDV-106-1AV'));
  if (has(/\b(?:HAMILTON|KHAKI FIELD)\b/) && has(/\bMURPH\b/)) {
    add(
      hamiltons.filter(starts('Khaki Field Murph')),
      [/\b38(?:MM)?\b/, size(38)],
      [/\b42(?:MM)?\b/, size(42)],
      [/\bWHITE\b/, named(/White/)],
      [/\bBLACK\b/, (w) => !w.name.includes('White')],
      [/\bBRACELET\b/, named(/Bracelet/)],
      [/\bLEATHER\b/, (w) => !w.name.includes('Bracelet')],
    );
  }
  if (has(/\bHAMILTON KHAKI FIELD\b/) && !has(/\b(?:MURPH|BRONZE|TITANIUM|KHAKI FIELD KING)\b/)) {
    if (has(/\bMECHANICAL\b/))
      add(
        hamiltons.filter(starts('Khaki Field Mechanical')),
        [/\bWHITE\b/, named(/White/)],
        [/\bBLACK\b/, named(/Black/)],
      );
    else if (has(/\bAUTO(?:MATIC)?\b/))
      add(
        hamiltons.filter(starts('Khaki Field Auto')),
        [/\bLEATHER\b/, named(/Leather/)],
        [/\bBRACELET\b/, named(/Bracelet/)],
      );
  }
  if (has(/\bCITIZEN TSUYOSA\b/) && !has(/\b(?:SMALL SECONDS|CHRONOGRAPH)\b/)) {
    add(
      citizens,
      [/\b37(?:MM)?\b/, size(37)],
      [/\b40(?:MM)?\b/, size(40)],
      [/\bYELLOW\b/, named(/Yellow/)],
      [/\bGREEN\b/, named(/Green/)],
      [/\bPINK\b/, named(/Pink/)],
      [/\bICE BLUE\b/, named(/Ice Blue/)],
    );
  }
  if (has(/\b(?:LONGINES )?SPIRIT ZULU TIME\b/) && !has(/\b(?:TITANIUM|GOLD|1925)\b/)) {
    add(
      longinesWatches.filter(starts('Spirit Zulu')),
      [/\b39(?:MM)?\b/, size(39)],
      [/\b42(?:MM)?\b/, size(42)],
      [/\bBLUE\b/, named(/Blue/)],
      [/\bBLACK\b/, named(/Black/)],
      [/\b(?:ANTHRACITE|GREEN)\b/, named(/Anthracite/)],
    );
  }
  if (has(/\bNOMOS\b/) && has(/\bTANGENTE\b/) && !has(/\b(?:NEOMATIK|DATE|SPORT|33|41)\b/)) {
    add(
      nomosWatches.filter(starts('Tangente')),
      [/\b35(?:MM)?\b/, size(35)],
      [/\b38(?:MM)?\b/, size(37.5)],
      [/\b(?:SAPPHIRE|GLASS) BACK\b/, named(/Sapphire/)],
      [/\bSTEEL BACK\b/, named(/Steel/)],
    );
  }
  if (
    has(/\b(?:PATEK|PATEK PHILIPPE) (?:NAUTILUS|AQUANAUT)\b/) &&
    !has(/\b(?:CHRONOGRAPH|TRAVEL TIME|ANNUAL CALENDAR|PERPETUAL|TIFFANY)\b/)
  ) {
    add(
      pateks.filter(starts(has(/\bNAUTILUS\b/) ? 'Nautilus' : 'Aquanaut')),
      [/\b(?:STEEL|STAINLESS STEEL)\b/, named(/Steel/)],
      [/\bWHITE GOLD\b/, named(/White gold/)],
      [/\bMOON ?PHASES?\b/, named(/Moon phases/)],
    );
  }
  if (
    has(/\bREVERSO TRIBUTE\b/) &&
    has(/\bSMALL SECONDS\b/) &&
    !has(/\b(?:DUOFACE|GOLD|RED|BURGUNDY)\b/)
  ) {
    add(
      reversos.filter(starts('Reverso Tribute')),
      [/\bBLUE\b/, named(/Blue/)],
      [/\bGREEN\b/, named(/Green/)],
    );
  }
  if (has(/\bSINN (?:SERIES )?556 I\b/) && !has(/\b(?:RS|MOP|B|BLUE|MOTHER OF PEARL)\b/))
    add(references('556.010'));
  if (has(/\bNOMOS\b/) && has(/\bORION 38 MIDNIGHT BLUE\b/) && !has(/\bSTEEL BACK\b/))
    add(references('389'));
  if (
    has(/\b(?:TAG )?HEUER MONACO\b/) &&
    has(/\bCALIB(?:RE|ER) 11\b/) &&
    has(/\b(?:MCQUEEN|BLUE)\b/) &&
    !has(/\bGULF\b/)
  )
    add(references('CAW211P.FC6356'));
  if (has(/\bIWC\b/) && has(/\bMARK (?:XX|20)\b/) && !has(/\b(?:SILVER|WHITE|TITANIUM)\b/)) {
    add(
      pilots,
      [/\bBLACK\b/, named(/Black/)],
      [/\bBLUE\b/, named(/Blue/)],
      [/\bGREEN\b/, named(/Green/)],
      [/\bLEATHER\b/, named(/leather/)],
      [/\bBRACELET\b/, named(/bracelet/)],
    );
  }
  if (
    has(/\b(?:AUDEMARS PIGUET|AP) ROYAL OAK\b|\b155[01]0ST\b/) &&
    (!has(/\b15500ST\b/) || has(/\bBLUE\b/)) &&
    !has(/\b(?:OFFSHORE|CHRONOGRAPH|TOURBILLON|PERPETUAL|GOLD|FROSTED|37MM)\b/)
  ) {
    add(
      royalOaks,
      [/\b(?:JUMBO|39MM)\b/, size(39)],
      [/\b15510ST\b/, (w) => w.ref.startsWith('15510ST')],
      [/\b15500ST\b/, (w) => w.ref.startsWith('15500ST')],
      [/\b41MM\b/, size(41)],
      [/\bBLACK\b/, named(/Black/)],
      [/\bBLUE\b/, named(/Blue/)],
      [/\b(?:GREEN|KHAKI)\b/, named(/Khaki/)],
      [/\bSILVER\b/, named(/Silver/)],
      [/\bGR[AE]Y\b/, named(/Grey/)],
    );
  }
  if (
    has(/\b(?:MOON ?SWATCH|OMEGA X SWATCH|SWATCH)\b/) &&
    !has(/\b(?:MOONPHASE|MOONSHINE|SNOOPY|LAVA|POLAR|DESERT|SUPER BLUE|1965)\b/)
  ) {
    const missions = moonSwatches.filter((w) => text.includes(w.name.split(' · ')[1].toUpperCase()));
    if (missions.length) add(missions);
  }
  return [...matches];
}

export function matchWatch(text: string, listed?: { brand?: string; ref: string }): WatchMatch | null {
  const raw = normalize(text.slice(0, 4096));
  const words = raw.replace(/[^A-Z0-9]+/g, ' ').trim();
  if (!words || isAccessory(words)) return null;
  // A labelled watch reference outranks every clue in the seller's title.
  // Keep an unrecognised reference available for an exact online lookup.
  if (listed) {
    const watch = listed.brand ? catalogWatch(listed.brand, listed.ref) : catalogReference(listed.ref);
    if (watch && !listed.brand && !compact(raw).includes(compact(watch.brand))) return null;
    return watch ? { kind: 'reference', matches: [watch] } : null;
  }
  // Some product pages repeat a base model in the title but include a more
  // specific dial or bracelet SKU elsewhere. Do not match the shorter code
  // when its explicit variant would inherit a different configuration's sale.
  for (const [, base, suffix] of raw.matchAll(
    /\bM?(\d{5,6}(?: ?[A-Z]{1,4})?)(?: *[-._/] *| *(?=0))(\d{4})\b/g,
  )) {
    const ref = compact(base);
    if (models.get(ref)?.brand === 'Rolex' && rolexVariants[ref] !== suffix) return null;
  }
  const result = byReference(raw, words);
  if (result) return result;
  const name = raw
    .replace(/(?:[$£€¥₹₩]|\b(?:USD|CAD|CHF|EUR|SGD|AUD|GBP|HKD|CNY|INR|JPY))\s*\d[.,\d]*/g, ' ')
    .replace(/\b\d[.,\d]*\s*(?:USD|CAD|CHF|EUR|SGD|AUD|GBP|HKD|CNY|INR|JPY)\b/g, ' ');
  const clues = name.replace(/[^A-Z0-9]+/g, ' ').trim();
  if (unsupportedReference(clues)) return null;
  let candidates = byName(clues);
  if (!candidates.length) return null;
  // A single advertised case size can rule out an apparent name match.
  // Lug spans and strap widths are not diameters.
  if (!/\b(?:LUG|LUGS|LENGTH|WIDTH|STRAP|BAND)\b/.test(clues)) {
    const sizes = new Set(
      [...name.matchAll(/\b([3-5]\d(?:[.,]\d{1,2})?)\s*MM\b/g)].map((m) =>
        Number(m[1].replace(',', '.')),
      ),
    );
    if (sizes.size === 1) {
      const [size] = sizes;
      candidates = candidates.filter(
        (w) => !w.specs.Diameter || Math.abs(parseFloat(w.specs.Diameter) - size) <= 0.5,
      );
    }
  }
  return candidates.length
    ? { kind: candidates.length === 1 ? 'name' : 'ambiguous', matches: candidates }
    : null;
}
