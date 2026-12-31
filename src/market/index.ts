export interface Quote {
  /** Exact watch reference in the caller's notation. */
  ref: string;
  amount: number;
  currency: string;
  /** Sale day, last observation of an ask or retail price, or valuation date (YYYY-MM-DD). */
  date: string;
  type: 'sale' | 'ask' | 'estimate' | 'retail';
  url: string;
  source: string;
  note?: string;
}

export {
  liveModel,
  liveWatch,
  liveCurrencies,
  searchWatches,
  type LiveWatch,
  type WatchSearchResult,
} from './dials';
export { marketGuide, offlineQuotes, watchChartsListings } from './observations';
