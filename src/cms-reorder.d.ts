/** A valid move returns a reordered copy. Invalid moves return the unchanged input. */
export function moveItem<T>(items: T[], index: number, direction: number): T[];
export function moveItem<T>(items: readonly T[], index: number, direction: number): readonly T[];
