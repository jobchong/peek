# Peek

Inspect an item without leaving the page. Peek adds a floating card to Chrome with measurements, prices and links to the sources. It works especially well on watch listings. You can also inspect other products, select a phrase for background information, or draw a box around an object.

<img src="docs/watch-card.png" width="368" alt="Peek card for a Tudor Black Bay 58, showing dimensions, specifications, a listing price in SGD and a dated auction result in USD">

## Install

1. Download **Peek-0.1.0.zip** from [Releases](https://github.com/jobchong/peek/releases/latest) and extract it to a folder you plan to keep.
2. In Chrome for desktop, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the extracted folder containing `manifest.json`. Pin Peek’s eye icon from the Extensions menu.

To update, replace the files in the same folder, click the reload icon on Peek’s extension card, then refresh any open websites. This is an unpacked extension. It has no updater.

## Inspect a page

Press **Option + Shift + P** on a Mac or **Alt + Shift + P** on Windows or Linux. Click a photo or a product title. If the shortcut is taken, open Peek from the toolbar and choose **Inspect or frame**. Chrome lets you reassign the shortcut at `chrome://extensions/shortcuts`.

| Action                           | How                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Preview several items            | Open the toolbar button once on the page, then hold Option or Alt and hover.                  |
| Pin a card                       | Click while holding Option or Alt. Drag the header to move it. Press Esc to go back or close. |
| Inspect selected text            | Select a short phrase and use the shortcut, or right-click and choose **Inspect with Peek**.  |
| Check prices                     | Click the price row. Open the source beside an individual record to see its context.          |
| Look up a watch or topic         | Choose **Look up**. Enter a reference for a single match, or type a name for suggestions.     |
| Inspect a picture or video frame | Drag a rectangle after using the shortcut, or click the crop icon. Pause video first.         |
| Show markers                     | Choose **Ambient** in the toolbar popup. Hover over an eye to preview. Click to pin.          |
| Enable a site on future visits   | Turn on **Always enable on this site** in the popup and grant Chrome access.                  |

Peek starts on demand. Opening the toolbar button or using the shortcut activates the current page. You can choose additional sites in the popup or enable all sites in Settings. Chrome restricts internal pages, the Web Store, some document viewers and protected video. Content inside embedded frames and closed web components can be inaccessible.

On news pages, Peek can pair a photo with a linked headline. Hover over the eye to see the headline and any summary, byline, timestamp or reading time available on the page. **Open article** follows the story link in a new tab. Previewing a story makes no request for the article.

## Try it on Chrono24

Open the [Tudor Black Bay 58 reference results](https://www.chrono24.sg/tudor/ref-m79030n0001.htm) and inspect a watch. The card shows the displayed asking price. When the heading and reference URL agree, Peek can also calculate the median and range of matching, same-currency offers loaded on that page. The sample requires three distinct listings, uses up to 120 cards and excludes separately quoted shipping. It can change with filters and availability.

On a listing, Peek uses **Reference number** in the watch data sheet. A Chrono24 listing code identifies a seller’s listing. The manufacturer reference identifies the watch model and sometimes its precise configuration. Peek checks the brand, retains dial and bracelet suffixes and leaves an unrecognised reference on the card. **Search filter** means the reference was inferred from a results page. **Possible match** means a name, partial code or image suggested a candidate. A matching reference does not authenticate an item.

## Find the manufacturer

**Official page** opens the manufacturer’s product page for the reference. Peek matches against a local snapshot of 3,341 product links from Jaeger-LeCoultre, Rolex, Tudor, Grand Seiko, Seiko and Tissot, plus manufacturer sources in the detailed catalog. Most indexed pages are links only. Discontinued references may have a dated catalogue or specialist source instead. The manufacturer may change or remove a page.

Try **Look up** with `Q1368430` for a [current Master Ultra Thin Moon](https://www.jaeger-lecoultre.com/sg-en/watches/master-ultra-thin/master-ultra-thin-moon-stainless-steel-q1368430) or `JLC 136 84 20` for the [earlier model](https://ishida-watch.com/blog/ishida-shinjuku/post-20191022/). Each opens one record offline. For a name like `JLC Master Ulrta Thin Moon full set`, suggestions tolerate spelling mistakes, reordered words and common seller phrases. A fuzzy match never assigns a watch or its prices automatically.

The card above uses the public details observed on [this Tudor listing](https://www.chrono24.sg/tudor/black-bay-fifty-eight--id49288902.htm) during a Chrome test on 31 December 2026. The isolated screenshot omits the seller’s photo and the surrounding website. The [auction example](https://thewatchinfo.com/lot/tudor-black-bay-fifty-eight-m79030n-0001-221041) is a different watch with the same reference. Listings may expire.

## Prices and comparisons

Peek includes **228 detailed watch references from 26 brands**. Each entry links to its sources. There are 63 dated public auction examples for 40 references and 182 retail price checks. Coverage varies by model. The bundled records are a snapshot. Each lot includes its date, currency, and fee treatment when available.

- **Listings for this reference** links to Chrono24 when the listing supplies a matching reference page. Selected models also link to [WatchCharts Marketplace](https://marketplace.watchcharts.com/listings/watch_model/6663). These links open in a new tab.
- **Check Dials** looks for matching offers and shows their last observation dates. A dealer may have changed or withdrawn an offer. If there are no offers, **Search Dials by name** lets you explore other references separately. The Dials currency preference applies only to Dials listings.
- **Save** keeps an item in this Chrome profile. Pinning that saved item again records a dated asking price when the currency is clear. Other exact matches for the same reference can add observations without replacing the bookmarked seller. Peek keeps up to 100 saved items and 30 observations per item. There is no background price crawler.
- **Compare** opens a side-by-side view for up to three saved items or catalog watches. You can start from an unsaved card.

Peek keeps retail prices, auction results, saved observations and current asks in separate groups by currency. A bare dollar sign stays ambiguous unless the page identifies the currency. Small samples, wear, taxes, fees and shipping can materially affect price comparisons.

![Comparison of a Black Bay 58, Submariner and Speedmaster, with measurements and links to the most recent auction examples on file](docs/compare.png)

## Pictures and local models

The extension can compare a crop locally against 75 front-facing watch designs. It compares small sets of visual features and offers candidates only when enough of them agree. A close, upright photo works best. Angled shots, glare, small objects and occlusion can yield no match. When a picture has useful page text, you can inspect that separately.

For other images, open **Settings → Vision**. [Chrome’s Prompt API](https://developer.chrome.com/docs/ai/prompt-api) requires a sufficiently recent browser, compatible hardware and a local model. Peek only starts a model download from Settings when you choose it. Alternatively, connect a local vision model in LM Studio on `127.0.0.1:1234`. You choose when to send a crop to that server. Image model responses are suggestions and cannot supply verified dimensions or prices.

## Privacy and sources

- **Page inspection** reads the targeted element, nearby text, visible specifications and product metadata locally. The extension skips form fields and marked private text. It has no analytics or account. Saved page links drop query strings and fragments. Titles, paths and other page details can still identify a private page, so choose what to save.
- **Image capture** uses Chrome’s temporary active-tab grant. The worker captures the visible tab, crops it in memory and returns the selected region, at most 768 pixels on its longest edge. The crop includes whatever is visible in the rectangle. Peek never stores screenshots. A remembered site may still need a toolbar click before Chrome permits capture.
- **Watch data** comes from linked manufacturer and specialist pages, public auction lots and [Dials](https://dials.co/). Reference matching, manufacturer links, auction observations and visual descriptors work offline. Opening a source visits that site. Dials checks start with the reference alone. A short reference may need a brand filter. Looking up offers uses the matched model, brand and currency. An online name search sends cleaned search terms and may retry with fewer words. Selecting a Dials result uses its model ID. Automatic Dials checks on pin are optional and off by default. See [Dials’ data terms](https://docs.dials.co/api/terms) and [model credits](src/visual/models.ts).
- **Topics** use the search phrase you submit to English Wikipedia. Selecting an article may fetch corresponding Wikidata entities. Wikipedia excerpts are attributed to contributors and linked under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) provides structured facts under CC0.
- **Storage and permissions** use Chrome local storage for preferences and saved items, and session storage for the incoming comparison. The service worker may briefly cache lookups in memory. Chrome’s scripting and context-menu permissions power inspection. The only fixed host permission is the Dials API. Additional site access and local server access require explicit grants.

The project is independent of the websites and brands it references. Source photographs, listings, articles and third-party data remain subject to their respective terms. The package contains no catalog photographs.

## Develop

Use Node.js 22.13+ and npm. The build has no runtime package dependencies.

```sh
git clone https://github.com/jobchong/peek.git
cd peek
npm ci
npm run build
```

Load the resulting `dist/` directory in Chrome. To run the checks or produce a release archive, use the following commands.

```sh
npx playwright install chromium
npm run check
npm run format:check
npm run package
```

The browser suite uses disposable profiles, a loopback fixture and a separate `build/test/` bundle with an open shadow root. It never edits your Chrome profile. The production build uses a closed shadow root. Packaging requires the `zip` command and writes `build/Peek-0.1.0.zip`.

`npm run update:manufacturers` refreshes [the product link index](src/catalog/products.json) from [the manufacturers’ public sitemaps](src/catalog/sitemaps.ts). Review the diff and run the tests after updating it. This separate online step leaves dated prices and measured specifications unchanged. Normal builds require no manufacturer requests.

`npm run verify:photos` is a separate online check against the credited Dials images. It decodes the source photos in memory and tests native, downscaled and zoomed variants. It does not measure accuracy on arbitrary seller photos.
