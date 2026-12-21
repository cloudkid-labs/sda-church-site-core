import type { ChurchEvent, DepartmentHead, Page } from './types.js';
export { BLOCK_TYPES } from './types.js';
export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };
type Unstamped<T> = Omit<T, 'updatedBy' | 'updatedAt'>;
export const SLUG_RE: RegExp;
export const LIMITS: Readonly<Record<'events' | 'heads' | 'positions' | 'blocks' | 'listItems' | 'slots' | 'short' | 'medium' | 'long', number>>;
export function isIsoDate(value: unknown): value is string;
export function validateEvent(input: unknown, path?: string): Result<Unstamped<ChurchEvent>>;
export function validateEvents(input: unknown): Result<Unstamped<ChurchEvent>[]>;
export function validateHeads(input: unknown): Result<Unstamped<DepartmentHead>[]>;
export function createSiteCmsValidators(options?: { reservedSlugs?: Iterable<string>; allowDefaultLang?: boolean }): {
  isValidSlug(value: unknown): value is string;
  isSafeHref(value: unknown): value is string;
  validateEvent: typeof validateEvent;
  validateEvents: typeof validateEvents;
  validateHeads: typeof validateHeads;
  validatePage(value: unknown): Result<Omit<Unstamped<Page>, 'status'>>;
};
