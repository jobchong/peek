import { blocked, ignored, imageUrl, PRIVATE, read, webUrl } from './dom';
import { addFact, type Facts } from './facts';
import type { Evidence } from './index';
import { chooseListing } from './schema';

const STORY =
  'article, [role="article"], [itemtype*="/NewsArticle"], .story-wrapper, .story-card, [data-testid="story-wrapper"]';
const TITLE = '[itemprop~="headline"],[data-testid="headline"],.headline,.indicate-hover';
export const HEADLINE = 'h2,h3,h4,h5,[role="heading"],' + TITLE;
const SUMMARY =
  '[itemprop~="description"], [data-testid="summary"], .summary-class, .summary, .dek, .standfirst';
const AUTHOR = '[rel="author"],[itemprop~="author"],[data-testid="byline"],.byline';

function destination(link: Element | null) {
  if (link && !blocked(link)) return address(link);
}

function address(link: Element) {
  const url = webUrl(link.getAttribute('href'), link.ownerDocument);
  if (!url) return;
  const parsed = new URL(url);
  if (/\.(?:avif|webp|png|jpe?g|gif|svg)$/i.test(parsed.pathname)) return;
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    if (/^(?:utm_|smid$|smtyp$)/i.test(key)) parsed.searchParams.delete(key);
  }
  return parsed.href;
}

export interface Story {
  url: string;
  title: string;
  headline: Element;
  scope: Element;
}

// An image and headline can use separate links or share one stretched link.
// A linked heading alone is also common on storefronts, so require a story
// wrapper or an editorial field and check product evidence before using it.
export function linkedStory(target: Element, priceSelector: string): Story | undefined {
  const link = target.closest('a[href]');
  const wrapper = target.closest(STORY);
  const scope = wrapper || link;
  if (!scope || scope.querySelector('h1,' + priceSelector)) return;
  if (!wrapper && !scope.querySelector([TITLE, SUMMARY, AUTHOR, 'time'].join(','))) return;
  const url = destination(link);
  if (link && !url) return;
  const headings = scope.querySelectorAll(HEADLINE);
  if (headings.length > 12) return;
  let story: Story | undefined;
  for (const headline of headings) {
    if (headline.closest(STORY) !== wrapper || blocked(headline)) continue;
    const headingLink = headline.closest('a[href]') || headline.querySelector('a[href]');
    const href = destination(headingLink);
    if (headingLink && !href) continue;
    if (url && href && url !== href) continue;
    const address = href || url;
    if (!address || (!headingLink && (headings.length > 1 || !scope.querySelector(SUMMARY + ',time,p'))))
      continue;
    const title = read(headline, 150);
    if (!title) continue;
    if (story && story.url !== address) return;
    story ??= { url: address, title, headline, scope };
  }
  return story;
}

// News sites often hide a photo's link from screen readers because the headline
// beside it is the same link. Undo only that attribute, and only while a
// headline people can see leads to the same article. Everything shown on the
// card then comes from the headline's side, never from the hidden link.
export function hiddenPhotoStory(
  target: Element,
  priceSelector: string,
  excluded: string,
): Story | undefined {
  const link = target.closest<HTMLAnchorElement>('a[aria-hidden="true"][href]');
  if (!link || withheld(link) || withheld(target)) return;
  if (link.parentElement && blocked(link.parentElement)) return;
  // The photo can carry the same attribute as its link, but nothing between may.
  for (
    let node = target.parentElement;
    node && target !== link && node !== link;
    node = node.parentElement
  )
    if (ignored(node)) return;
  const url = address(link);
  if (!url) return;
  const root = link.getRootNode() as Document | ShadowRoot;
  for (const other of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    if (other === link || other.pathname !== link.pathname || destination(other) !== url) continue;
    if (other.closest(excluded)) continue;
    const story = linkedStory(other, priceSelector);
    if (story?.url === url && shown(story.headline)) return story;
  }
}

// Hidden or private for any reason other than aria-hidden.
function withheld(el: Element) {
  const style = (el as HTMLElement).style;
  return (
    el.matches(PRIVATE + ',[hidden],[inert]') ||
    style?.display === 'none' ||
    style?.visibility === 'hidden'
  );
}

function shown(el: Element) {
  return el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
}

export function storyEvidence(story: Story, target: Element): Evidence | undefined {
  const { headline, title, url } = story;
  const image = imageUrl(target);
  const listing = chooseListing(target.ownerDocument, {
    title,
    text: title,
    image,
    url,
    primary: false,
  });
  if (listing && listing.kind !== 'article') return;

  // A lead story may share a wrapper with several related links. In that
  // case only take details from the link containing the matching headline.
  let scope = story.scope;
  const links = scope.querySelectorAll('a[href]');
  if (links.length > 16 || [...links].some((a) => !a.closest(AUTHOR) && destination(a) !== url)) {
    scope = headline.closest('a[href]') || headline;
  }
  const local = (selector: string, limit: number) => {
    const node = scope.querySelector(selector);
    return node && !blocked(node) ? read(node, limit) : '';
  };
  const facts: Facts = {};
  addFact(facts, 'Author', local(AUTHOR, 120).replace(/^by\s+/i, ''));
  addFact(facts, 'Published', local('time,[itemprop~="datePublished"]', 60));
  const duration = read(scope, 650).match(/\b\d{1,3}\s+min(?:ute)?s?\s+read\b/i);
  if (duration) addFact(facts, 'Read time', duration[0].toLowerCase(), true);
  let description = local(SUMMARY, 320) || listing?.description;
  if (!description) {
    for (const p of [...scope.querySelectorAll('p')].slice(0, 8)) {
      if (p.contains(headline) || p.closest(AUTHOR + ',figure') || blocked(p)) continue;
      const text = read(p, 320);
      if (text.length < 24 || /^by\s/i.test(text) || text === title) continue;
      description = text;
      break;
    }
  }
  return {
    target,
    title,
    text: title,
    kind: 'article',
    url,
    facts: { ...listing?.facts, ...facts },
    description,
    image,
  };
}
