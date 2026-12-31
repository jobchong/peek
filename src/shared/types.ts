import type { Quote, LiveWatch, WatchSearchResult } from '../market';
import type { Watch } from '../catalog';

export interface Source {
  label: string;
  url: string;
}

export interface PagePrice {
  amount: number;
  currency: string;
  raw: string;
}

export interface Item {
  id: string;
  title: string;
  category: string;
  ref?: string;
  brand?: string;
  confidence: 'reference' | 'name' | 'selected' | 'page' | 'visual' | 'topic' | 'suggestion';
  description?: string;
  specs: Record<string, string>;
  sources: Source[];
  price?: PagePrice;
  url?: string;
}

export interface Reading {
  asking?: import('../extract/chrono24').AskingSample;
  fromFilter?: boolean;
  needsVariant?: boolean;
  otherListings?: string;
  item: Item;
  choices: Watch[];
  isMedia: boolean;
  watchLike: boolean;
  quotes: Quote[];
}

export interface Saved {
  item: Item;
  savedAt: string;
  observations: Quote[];
}

export interface Settings {
  ambient: boolean;
  currency: string;
  autoMarket: boolean;
  vision: 'chrome' | 'studio' | 'off';
  studioModel: string;
  everywhere: boolean;
  sites: string[];
}
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Area extends Box {
  viewportWidth: number;
  viewportHeight: number;
}
export interface Topic {
  id: string;
  title: string;
  url: string;
  description: string;
  summary: string;
  wikidata?: string;
}
export interface Guess {
  title: string;
  description: string;
  query: string;
  alternatives: string[];
}
export type LibraryAction = 'save' | 'remove' | 'observe';
export type RequestMap = {
  settings: [null, Settings];
  library: [null, Saved[]];
  change: [{ action: LibraryAction; item: Item }, Saved[]];
  compare: [Item, void];
  open: ['settings' | 'library', void];
  offers: [
    { ref: string; brand?: string; currency: string } | { modelId: string; currency: string },
    LiveWatch,
  ];
  watches: [string, WatchSearchResult[]];
  topics: [string, Topic[]];
  facts: [string, Record<string, string>];
  capture: [Area, string];
  studio: [string, Guess];
};
export interface Client {
  send<K extends keyof RequestMap>(op: K, input: RequestMap[K][0]): Promise<RequestMap[K][1]>;
}
export type LocalCommand =
  | { action: 'inspect' }
  | { action: 'fromMenu'; selection?: string; srcUrl?: string; linkUrl?: string }
  | { action: 'refresh' }
  | { action: 'pause' }
  | { action: 'wake' };
export const httpOrigins = ['http://*/*', 'https://*/*'];
export const studioOrigin = 'http://127.0.0.1/*';
export const defaults: Settings = {
  ambient: false,
  autoMarket: false,
  currency: Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Singapore' ? 'SGD' : 'USD',
  vision: 'chrome',
  studioModel: '',
  everywhere: false,
  sites: [],
};
