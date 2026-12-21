/**
 * What one save changed, item by item, for the members' Recent changes list
 * (C-70). Stored with the audit line so a removed item keeps its name, and
 * rendered per language by the client — the server stores keys, not prose.
 */

/** A page block, by 1-based position and type; the label is then empty. */

/** Stamps and list position are bookkeeping, not content. */
const BOOKKEEPING = new Set(['id', 'order', 'updatedBy', 'updatedAt', 'status', 'visible']);

function canonical(value) {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  );
}

/** Top-level keys whose content differs, in a stable order. */
export function changedFields(before, after, skip = BOOKKEEPING) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter((k) => !skip.has(k))
    .filter((k) => canonical((before)[k]) !== canonical((after)[k]))
    .sort();
}

/** Longest common subsequence of two key lists, as the set of matched keys. */
function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array (b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = new Set ();
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.add(a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/**
 * Added, removed, edited (with field names), moved (only the items that
 * actually moved — the rest of the list shifting around them is not a move)
 * and on/off switches such as draft ↔ live.
 */
function diffList (before, after, label, flag) {
  const prev = new Map(before.map((item) => [item.id, item]));
  const next = new Map(after.map((item) => [item.id, item]));
  const changes = [];

  for (const item of after) {
    const old = prev.get(item.id);
    if (!old) {
      changes.push({ op: 'added', label: label(item) });
      if (flag.isOn(item) && flag.on === 'published') changes.push({ op: 'published', label: label(item) });
      if (!flag.isOn(item) && flag.on === 'shown') changes.push({ op: 'hidden', label: label(item) });
      continue;
    }
    const fields = changedFields(old, item);
    if (fields.length) {
      const was = label(old);
      changes.push({ op: 'edited', label: label(item), fields, ...(was !== label(item) ? { from: was } : {}) });
    }
    if (flag.isOn(old) !== flag.isOn(item)) changes.push({ op: flag.isOn(item) ? flag.on : flag.off, label: label(item) });
  }
  for (const item of before) if (!next.has(item.id)) changes.push({ op: 'removed', label: label(item) });

  const keptBefore = before.filter((i) => next.has(i.id)).map((i) => i.id);
  const keptAfter = after.filter((i) => prev.has(i.id)).map((i) => i.id);
  const stayed = lcs(keptBefore, keptAfter);
  for (const id of keptAfter) {
    if (stayed.has(id)) continue;
    changes.push({
      op: 'moved',
      label: label(next.get(id)),
      from: before.findIndex((i) => i.id === id) + 1,
      to: after.findIndex((i) => i.id === id) + 1,
    });
  }
  return changes;
}

const eventLabel = (e) => e.name?.af || e.name?.en || e.id;
const headLabel = (h) => h.name || h.id;

export function diffEvents(before, after) {
  return diffList(before, after, eventLabel, { on: 'published', off: 'unpublished', isOn: (e) => e.status === 'live' });
}

export function diffHeads(before, after) {
  return diffList(before, after, headLabel, { on: 'shown', off: 'hidden', isOn: (h) => h.visible });
}

// ---- Order around a move-only save ---------------------------------------------

/**
 * The list's order before and after a save that only moved things, stored
 * with its audit line so back-to-back moves can be shown as one (auditMerge):
 * a swap is ambiguous — either item "moved" — so chaining the named moves is
 * not enough; the orders are. Keys are item ids, or for page blocks (which
 * have no id) a short hash of the block's content; `names` labels each key
 * (an item's name, a block's type).
 */

/** Only a save whose every change is a move carries its order. */
export const isMoveOnly = (changes) => changes.length > 0 && changes.every((c) => c.op === 'moved');

function listOrder (before, after, label) {
  const names = {};
  for (const item of [...before, ...after]) names[item.id] = label(item);
  return { kind: 'list', before: before.map((i) => i.id), after: after.map((i) => i.id), names };
}

export const eventsOrder = (before, after) =>
  listOrder(before, after, eventLabel);
export const headsOrder = (before, after) =>
  listOrder(before, after, headLabel);

/** FNV-1a, 32-bit, as hex: enough to tell a page's blocks apart. */
function shortHash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

function blockKeys(blocks, names) {
  const seen = new Map ();
  return blocks.map((b) => {
    const content = canonical(b);
    const n = (seen.get(content) ?? 0) + 1;
    seen.set(content, n);
    const key = shortHash(`${n}:${content}`);
    names[key] = b.type;
    return key;
  });
}

export function pageOrder(before, after) {
  const names = {};
  return { kind: 'blocks', before: blockKeys(before.blocks, names), after: blockKeys(after.blocks, names), names };
}

/**
 * The moves between two orders, as the diff names them: only what left the
 * longest unchanged run moved, with 1-based positions.
 */
export function movesBetween(o) {
  const next = new Set(o.after);
  const prev = new Set(o.before);
  const keptBefore = o.before.filter((k) => next.has(k));
  const keptAfter = o.after.filter((k) => prev.has(k));
  const stayed = lcs(keptBefore, keptAfter);
  const out = [];
  for (const k of keptAfter) {
    if (stayed.has(k)) continue;
    const from = o.before.indexOf(k) + 1;
    const to = o.after.indexOf(k) + 1;
    out.push(
      o.kind === 'blocks'
        ? { op: 'moved', label: '', from, to, block: { n: to, type: o.names[k] } }
        : { op: 'moved', label: o.names[k] ?? k, from, to },
    );
  }
  return out;
}

/**
 * Page fields, then blocks. Blocks carry no id, so the longest run of
 * unchanged blocks is matched by content first. Of the rest, an identical
 * block elsewhere is a move, a block of the same type is an edit, and what
 * is left was added or removed.
 */
export function diffPage(before, after) {
  if (!before) return [];
  const changes = [];
  const fields = changedFields(before, after, new Set([...BOOKKEEPING, 'blocks']));
  if (fields.length) {
    // A retitled page reads "old → new"; otherwise it is just "Page".
    const title = (p) => p.title.af || p.title.en;
    const renamed = fields.includes('title') && title(before) !== title(after);
    changes.push({ op: 'edited', label: renamed ? title(after) : '', fields, ...(renamed ? { from: title(before) } : {}) });
  }

  // Identical blocks can repeat; make each occurrence a distinct key.
  const keyed = (blocks) => {
    const seen = new Map ();
    return blocks.map((b, i) => {
      const content = canonical(b);
      const n = (seen.get(content) ?? 0) + 1;
      seen.set(content, n);
      return { b, i, content, key: `${n}:${content}` };
    });
  };
  const A = keyed(before.blocks);
  const Z = keyed(after.blocks);
  const same = lcs(A.map((x) => x.key), Z.map((x) => x.key));
  const leftA = A.filter((x) => !same.has(x.key));
  const leftZ = Z.filter((x) => !same.has(x.key));
  const ref = (b, i) => ({ n: i + 1, type: b.type });

  const take = (match) => {
    const k = leftA.findIndex(match);
    return k < 0 ? null : leftA.splice(k, 1)[0];
  };
  const moved = new Map ();
  for (const z of leftZ) {
    const a = take((x) => x.content === z.content);
    if (a) moved.set(z.i, a);
  }
  for (const z of leftZ) {
    const from = moved.get(z.i);
    if (from) {
      changes.push({ op: 'moved', label: '', from: from.i + 1, to: z.i + 1, block: ref(z.b, z.i) });
      continue;
    }
    const a = take((x) => x.b.type === z.b.type);
    if (a) changes.push({ op: 'edited', label: '', fields: changedFields(a.b, z.b, new Set(['type'])), block: ref(z.b, z.i) });
    else changes.push({ op: 'added', label: '', block: ref(z.b, z.i) });
  }
  for (const a of leftA) changes.push({ op: 'removed', label: '', block: ref(a.b, a.i) });
  return changes;
}

/** Adjacent saves further apart than this stay separate entries. */
export const MOVE_MERGE_WINDOW_MS = 60 * 60 * 1000;

const sameList = (a, b) => a.length === b.length && a.every((k, i) => k === b[i]);

const mergeable = (e) =>
  !e.detail && Boolean(e.order) && isMoveOnly(e.changes ?? []);

/**
 * Back-to-back saves that only moved things, by the same person, on the same
 * list or page, within the window, read as one entry (C-70) — moving a card
 * up three places in three saves is one change, not three. Two saves join
 * only when one picks up exactly where the other left off (its order before
 * is the other's order after), and the entry then shows the moves from the
 * first order to the last, as one save would have. Moves that cancel out
 * leave no entry, as a save that changed nothing writes none.
 *
 * `entries` is newest first, as the API returns them; a merged entry keeps
 * the newest time. Lines without an order (older ones, anything but a pure
 * move) are shown as stored. Display only: the audit log is untouched.
 */
export function mergeMoves (entries) {
  const out = [];
  // newest: the run's newest entry; before: the order before its oldest save.
  let run =
    null;
  const flush = () => {
    if (!run) return;
    if (run.size === 1) out.push(run.newest);
    else {
      const { kind, after } = run.newest.order;
      const order = { kind, before: run.before, after, names: run.names };
      const changes = movesBetween(order);
      if (changes.length) out.push({ ...run.newest, changes, order });
    }
    run = null;
  };
  for (const e of entries) {
    if (!mergeable(e)) {
      flush();
      out.push(e);
      continue;
    }
    const at = Date.parse(e.at);
    const gap = run ? run.oldestAt - at : NaN;
    const joins =
      run !== null &&
      run.newest.by === e.by &&
      run.newest.action === e.action &&
      run.newest.target === e.target &&
      run.newest.order.kind === e.order.kind &&
      gap >= 0 &&
      gap <= MOVE_MERGE_WINDOW_MS &&
      sameList(e.order.after, run.before);
    if (joins) {
      run .before = e.order.before;
      run .names = { ...e.order.names, ...run .names };
      run .oldestAt = at;
      run .size++;
    } else {
      flush();
      run = { newest: e, before: e.order.before, names: e.order.names, oldestAt: at, size: 1 };
    }
  }
  flush();
  return out;
}
