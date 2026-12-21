export type BlockType = 'infoCard' | 'cardGrid' | 'timeSlots' | 'text' | 'faq' | 'image' | 'contactForm' | 'callout';
export type BlockRef = { n: number; type: BlockType };
export type AuditChange =
  | { op: 'added' | 'removed' | 'published' | 'unpublished' | 'shown' | 'hidden'; label: string; block?: BlockRef }
  | { op: 'edited'; label: string; fields: string[]; from?: string; block?: BlockRef }
  | { op: 'moved'; label: string; from: number; to: number; block?: BlockRef };
export type Move = Extract<AuditChange, { op: 'moved' }>;
export type AuditOrder = { kind: 'list' | 'blocks'; before: string[]; after: string[]; names: Record<string, string> };

type BilingualText = { af: string; en: string };
type EventLabel = { id: string; name: BilingualText };
type HeadLabel = { id: string; name: string };
type Event = EventLabel & { status: 'draft' | 'live' };
type Head = HeadLabel & { visible: boolean };
type PageBlocks = { blocks: readonly { type: BlockType }[] };
type Page = PageBlocks & { title: BilingualText };

export function changedFields(before: object, after: object, skip?: ReadonlySet<string>): string[];
export function diffEvents<T extends Event, U extends Event>(before: readonly T[], after: readonly U[]): AuditChange[];
export function diffHeads<T extends Head, U extends Head>(before: readonly T[], after: readonly U[]): AuditChange[];
export function eventsOrder<T extends EventLabel, U extends EventLabel>(before: readonly T[], after: readonly U[]): AuditOrder;
export function headsOrder<T extends HeadLabel, U extends HeadLabel>(before: readonly T[], after: readonly U[]): AuditOrder;
export function pageOrder<T extends PageBlocks, U extends PageBlocks>(before: T, after: U): AuditOrder;
export function movesBetween(order: AuditOrder): Move[];
export function diffPage<T extends Page, U extends Page>(before: T | null, after: U): AuditChange[];
export function isMoveOnly(changes: readonly AuditChange[]): boolean;

export type MergeableEntry = {
  at: string;
  by: string;
  action: string;
  target: string;
  detail?: string;
  changes?: AuditChange[];
  order?: AuditOrder;
};
export const MOVE_MERGE_WINDOW_MS: 3600000;
/** Coalesce adjacent compatible move-only display entries without touching the log. */
export function mergeMoves<T extends MergeableEntry>(entries: readonly T[]): T[];
