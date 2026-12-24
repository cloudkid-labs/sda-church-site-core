/**
 * Board mail mutation is independent of CMS administration. Call only after
 * validating the session and resolving the record using the site's existing
 * mailbox visibility rules (including protected identities).
 */
export function canManageBoardMail(allowedSenders) {
  return Array.isArray(allowedSenders) && allowedSenders.some(
    (sender) => typeof sender === 'string' && sender.trim().length > 0,
  );
}

/** Mutations use the authenticated same-origin browser session. */
export function isBoardMailMutationOrigin(request) {
  return request.headers.get('origin') === new URL(request.url).origin;
}

/** Delete only records already in Trash; leave intact mail untouched. */
export function canPermanentlyDeleteBoardMail(record, visible) {
  return visible === true && typeof record?.trashedAt === 'string' && record.trashedAt.length > 0;
}

/** Remove the changed record from the correct source without disturbing other rows. */
export function removeBoardMailTrashItem(items, id, source) {
  return items.filter((item) => item.id !== id || item.source !== source);
}
