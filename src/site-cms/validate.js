import { isCmsSlug, isSafeCmsHref } from "../cms.js";
import {
  BLOCK_TYPES,
  WEEKDAYS_AF
} from "./types.js";
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const SLOT_RE = /^([01]\d|2[0-3]):[0-5]\d – ([01]\d|2[0-3]):[0-5]\d$/;
const LIMITS = {
  events: 40,
  heads: 60,
  positions: 6,
  blocks: 30,
  listItems: 12,
  slots: 12,
  short: 80,
  medium: 160,
  long: 2e3
};
function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
class Checker {
  errors = [];
  str(value, path, max, required = true) {
    if (typeof value !== "string") {
      this.errors.push(path);
      return "";
    }
    const v = value.trim();
    if (required && !v || v.length > max) this.errors.push(path);
    return v;
  }
  l10n(value, path, max, required = true) {
    const o = value && typeof value === "object" ? value : {};
    if (!value || typeof value !== "object") this.errors.push(path);
    return { af: this.str(o.af, `${path}.af`, max, required), en: this.str(o.en, `${path}.en`, max, required) };
  }
  list(value, path, max, each, min = 0) {
    if (!Array.isArray(value) || value.length > max || value.length < min) {
      this.errors.push(path);
      return [];
    }
    return value.map((v, i) => each(v, `${path}.${i}`));
  }
}
function obj(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function validateEvent(input, path = "event") {
  const c = new Checker();
  const o = obj(input);
  const id = typeof o.id === "string" && ID_RE.test(o.id) ? o.id : (c.errors.push(`${path}.id`), "");
  const kind = o.kind === "weekly" || o.kind === "once" ? o.kind : (c.errors.push(`${path}.kind`), "weekly");
  const event = {
    id,
    kind,
    start: typeof o.start === "string" && TIME_RE.test(o.start) ? o.start : (c.errors.push(`${path}.start`), ""),
    end: typeof o.end === "string" && TIME_RE.test(o.end) ? o.end : (c.errors.push(`${path}.end`), ""),
    name: c.l10n(o.name, `${path}.name`, LIMITS.short),
    where: c.l10n(o.where, `${path}.where`, LIMITS.medium, false),
    order: 0,
    status: o.status === "live" ? "live" : o.status === "draft" ? "draft" : (c.errors.push(`${path}.status`), "draft")
  };
  if (event.start && event.end && event.end <= event.start) c.errors.push(`${path}.end`);
  if (kind === "weekly") {
    if (WEEKDAYS_AF.includes(o.day)) event.day = o.day;
    else c.errors.push(`${path}.day`);
  } else if (isIsoDate(o.date)) {
    event.date = o.date;
  } else {
    c.errors.push(`${path}.date`);
  }
  if (o.link !== void 0 && o.link !== null) {
    const link = obj(o.link);
    const pageSlug = typeof link.pageSlug === "string" && SLUG_RE.test(link.pageSlug) ? link.pageSlug : (c.errors.push(`${path}.link.pageSlug`), "");
    event.link = { pageSlug, label: c.l10n(link.label, `${path}.link.label`, 40) };
  }
  return c.errors.length ? { ok: false, errors: c.errors } : { ok: true, value: event };
}
function validateEvents(input) {
  if (!Array.isArray(input) || input.length > LIMITS.events) return { ok: false, errors: ["items"] };
  const out = [];
  const errors = [];
  const ids = new Set();
  input.forEach((item, i) => {
    const r = validateEvent(item, `items.${i}`);
    if (!r.ok) errors.push(...r.errors);
    else if (ids.has(r.value.id)) errors.push(`items.${i}.id`);
    else {
      ids.add(r.value.id);
      out.push({ ...r.value, order: i });
    }
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: out };
}
const PHOTO_SRC_RE = /^\/(?:images\/hod\/[A-Za-z0-9._-]+\.jpe?g|media\/heads\/[a-z0-9-]+\.jpg)$/;
function validateHeads(input) {
  if (!Array.isArray(input) || input.length > LIMITS.heads) return { ok: false, errors: ["items"] };
  const c = new Checker();
  const ids = new Set();
  const out = input.map((item, i) => {
    const p = `items.${i}`;
    const o = obj(item);
    const id = typeof o.id === "string" && ID_RE.test(o.id) && !ids.has(o.id) ? o.id : (c.errors.push(`${p}.id`), "");
    ids.add(id);
    const head = {
      id,
      name: c.str(o.name, `${p}.name`, LIMITS.short),
      positions: c.list(o.positions, `${p}.positions`, LIMITS.positions, (v, q) => c.l10n(v, q, LIMITS.short), 1),
      visible: o.visible === true,
      order: i
    };
    if (o.photo !== void 0 && o.photo !== null) {
      const photo = obj(o.photo);
      const src = typeof photo.src === "string" && PHOTO_SRC_RE.test(photo.src) ? photo.src : (c.errors.push(`${p}.photo.src`), "");
      head.photo = { src, alt: c.str(photo.alt, `${p}.photo.alt`, 120, false) || head.name };
    }
    return head;
  });
  return c.errors.length ? { ok: false, errors: c.errors } : { ok: true, value: out };
}
function validateBlock(input, path, c, isSafeHref) {
  const o = obj(input);
  const S = LIMITS.short;
  const M = LIMITS.medium;
  const L = LIMITS.long;
  switch (o.type) {
    case "infoCard":
      return {
        type: "infoCard",
        label: c.l10n(o.label, `${path}.label`, S),
        big: c.l10n(o.big, `${path}.big`, S),
        where: c.l10n(o.where, `${path}.where`, M, false),
        note: c.l10n(o.note, `${path}.note`, M, false)
      };
    case "cardGrid":
      return {
        type: "cardGrid",
        heading: c.l10n(o.heading, `${path}.heading`, S, false),
        intro: c.l10n(o.intro, `${path}.intro`, M, false),
        cards: c.list(o.cards, `${path}.cards`, LIMITS.listItems, (v, q) => {
          const card = obj(v);
          return {
            label: c.l10n(card.label, `${q}.label`, S, false),
            title: c.l10n(card.title, `${q}.title`, S),
            text: c.l10n(card.text, `${q}.text`, M, false)
          };
        }, 1)
      };
    case "timeSlots":
      return {
        type: "timeSlots",
        day: c.l10n(o.day, `${path}.day`, S),
        title: c.l10n(o.title, `${path}.title`, S),
        slots: c.list(o.slots, `${path}.slots`, LIMITS.slots, (v, q) => {
          if (typeof v !== "string" || !SLOT_RE.test(v.trim())) c.errors.push(q);
          return typeof v === "string" ? v.trim() : "";
        }, 1)
      };
    case "text":
      return {
        type: "text",
        heading: c.l10n(o.heading, `${path}.heading`, S, false),
        body: c.l10n(o.body, `${path}.body`, L)
      };
    case "faq":
      return {
        type: "faq",
        items: c.list(o.items, `${path}.items`, LIMITS.listItems, (v, q) => {
          const item = obj(v);
          return { q: c.l10n(item.q, `${q}.q`, M), a: c.l10n(item.a, `${q}.a`, L) };
        }, 1)
      };
    case "image": {
      const src = typeof o.src === "string" && /^\/media\/pages\/[a-z0-9-]+\.jpg$/.test(o.src) ? o.src : (c.errors.push(`${path}.src`), "");
      return { type: "image", src, alt: c.l10n(o.alt, `${path}.alt`, M), caption: c.l10n(o.caption, `${path}.caption`, M, false) };
    }
    case "contactForm":
      if (o.topic !== "connect" && o.topic !== "bible-study") c.errors.push(`${path}.topic`);
      return { type: "contactForm", topic: o.topic === "bible-study" ? "bible-study" : "connect" };
    case "callout": {
      const block = {
        type: "callout",
        heading: c.l10n(o.heading, `${path}.heading`, S),
        text: c.l10n(o.text, `${path}.text`, M, false)
      };
      if (o.button !== void 0 && o.button !== null) {
        const button = obj(o.button);
        if (!isSafeHref(button.href)) c.errors.push(`${path}.button.href`);
        block.button = { label: c.l10n(button.label, `${path}.button.label`, 40), href: String(button.href ?? "") };
      }
      return block;
    }
    default:
      c.errors.push(`${path}.type`);
      return null;
  }
}
function validateSitePage(input, isValidSlug, isSafeHref, allowDefaultLang) {
  const c = new Checker();
  const o = obj(input);
  const slug = isValidSlug(o.slug) ? o.slug : (c.errors.push("slug"), "");
  const blocks = [];
  if (!Array.isArray(o.blocks) || o.blocks.length > LIMITS.blocks) c.errors.push("blocks");
  else {
    o.blocks.forEach((b, i) => {
      const block = validateBlock(b, `blocks.${i}`, c, isSafeHref);
      if (block) blocks.push(block);
    });
  }
  const defaultLang = allowDefaultLang && (o.defaultLang === "af" || o.defaultLang === "en") ? o.defaultLang : void 0;
  if (allowDefaultLang && o.defaultLang !== void 0 && !defaultLang) c.errors.push("defaultLang");
  const page = {
    slug,
    title: c.l10n(o.title, "title", LIMITS.short),
    eyebrow: c.l10n(o.eyebrow, "eyebrow", LIMITS.short, false),
    intro: c.l10n(o.intro, "intro", 400, false),
    blocks,
    ...defaultLang ? { defaultLang } : {},
    ...o.showInEvents === true ? { showInEvents: true } : {}
  };
  return c.errors.length ? { ok: false, errors: c.errors } : { ok: true, value: page };
}
function createSiteCmsValidators({ reservedSlugs = [], allowDefaultLang = false } = {}) {
  const reserved = new Set(reservedSlugs);
  const isValidSlug = (value) => isCmsSlug(value) && !reserved.has(value);
  return {
    isValidSlug,
    isSafeHref: isSafeCmsHref,
    validateEvent,
    validateEvents,
    validateHeads,
    validatePage(input) {
      return validateSitePage(input, isValidSlug, isSafeCmsHref, allowDefaultLang);
    }
  };
}
export {
  BLOCK_TYPES,
  LIMITS,
  SLUG_RE,
  createSiteCmsValidators,
  isIsoDate,
  validateEvent,
  validateEvents,
  validateHeads
};
