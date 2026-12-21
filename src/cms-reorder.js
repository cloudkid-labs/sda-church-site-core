/** Return a reordered copy, or the input list if the move is out of bounds. */
export function moveItem(items, index, direction) {
  const to = index + direction;
  if (!Number.isSafeInteger(index) || !Number.isSafeInteger(direction) || !direction ||
      index < 0 || index >= items.length || to < 0 || to >= items.length) return items;
  const result = items.slice();
  const [item] = result.splice(index, 1);
  result.splice(to, 0, item);
  return result;
}
