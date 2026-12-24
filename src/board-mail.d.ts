export function canManageBoardMail(allowedSenders: unknown): boolean;
export function isBoardMailMutationOrigin(request: Request): boolean;
export function canPermanentlyDeleteBoardMail(record: { trashedAt?: string } | null, visible: boolean): boolean;
export function removeBoardMailTrashItem<T extends { id: string; source: string }>(items: T[], id: string, source: string): T[];
