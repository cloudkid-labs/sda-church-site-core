import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCmsEditor, fill } from "./adapter.js";
import { WEEKDAYS_AF } from "./types.js";
import {
  Alert,
  ArrowDown,
  ArrowUp,
  buttonAdd,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  Field,
  formatWhen,
  IconButton,
  inputClass,
  labelClass,
  newId,
  StatusBadge,
  TextInput
} from "./ui.js";
const WEEKDAY_EN = {
  Sondag: "Sunday",
  Maandag: "Monday",
  Dinsdag: "Tuesday",
  Woensdag: "Wednesday",
  Donderdag: "Thursday",
  Vrydag: "Friday",
  Sabbat: "Sabbath"
};
const BLANK = {
  kind: "weekly",
  day: "Dinsdag",
  date: "",
  start: "19:00",
  end: "20:00",
  nameAf: "",
  nameEn: "",
  whereAf: "",
  whereEn: "",
  link: "",
  labelAf: "Sien meer",
  labelEn: "See more",
  status: "draft"
};
function toDraft(e) {
  return {
    id: e.id,
    kind: e.kind,
    day: e.day ?? "Dinsdag",
    date: e.date ?? "",
    start: e.start,
    end: e.end,
    nameAf: e.name.af,
    nameEn: e.name.en,
    whereAf: e.where.af,
    whereEn: e.where.en,
    link: e.link?.pageSlug ?? "",
    labelAf: e.link?.label.af ?? "Sien meer",
    labelEn: e.link?.label.en ?? "See more",
    status: e.status
  };
}
function fromDraft(d, linkSlug, status) {
  return {
    id: d.id,
    kind: d.kind,
    ...d.kind === "weekly" ? { day: d.day } : { date: d.date },
    start: d.start,
    end: d.end,
    name: { af: d.nameAf.trim(), en: d.nameEn.trim() },
    where: { af: d.whereAf.trim(), en: d.whereEn.trim() },
    ...linkSlug ? { link: { pageSlug: linkSlug, label: { af: d.labelAf.trim(), en: d.labelEn.trim() } } } : {},
    order: 0,
    status
  };
}
const strip = (items) => items.map(({ updatedBy: _b, updatedAt: _a, ...rest }) => rest);
function pageFromEvent(d, slug, eventLabel, timeRange, contactHref) {
  const label = d.kind === "weekly" ? { af: `Elke ${d.day}`, en: `Every ${WEEKDAY_EN[d.day]}` } : { af: eventLabel({ kind: "once", date: d.date }, "af"), en: eventLabel({ kind: "once", date: d.date }, "en") };
  return {
    slug,
    title: { af: d.nameAf.trim() || d.nameEn.trim(), en: d.nameEn.trim() || d.nameAf.trim() },
    eyebrow: { af: "Hierdie week", en: "This week" },
    intro: { af: "", en: "" },
    blocks: [
      {
        type: "infoCard",
        label,
        big: { af: timeRange(d.start, d.end), en: timeRange(d.start, d.end) },
        where: { af: d.whereAf.trim(), en: d.whereEn.trim() },
        note: { af: "", en: "" }
      },
      {
        type: "callout",
        heading: { af: "Nog \u2019n vraag?", en: "Any questions?" },
        text: { af: "", en: "" },
        button: { label: { af: "Kontak ons", en: "Contact us" }, href: contactHref }
      }
    ]
  };
}
function CmsEvents({ onOpenPage }) {
  const { lang, copy: t, cmsApi, slugify, staticPages, eventLabel, WeekCard, timeRange, contactHref } = useCmsEditor();
  const [items, setItems] = useState([]);
  const [rev, setRev] = useState(0);
  const [pages, setPages] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [ev, pg] = await Promise.all([
      cmsApi("GET", "/api/cms/events"),
      cmsApi("GET", "/api/cms/pages")
    ]);
    if (!ev.ok) {
      setLoadState(ev.status === 503 ? "not-configured" : "error");
      return;
    }
    setItems(ev.data.items);
    setRev(ev.data.rev);
    if (pg.ok) setPages(pg.data.items);
    setLoadState("ready");
    const first = ev.data.items[0];
    if (first) {
      setSelected(first.id);
      setDraft(toDraft(first));
      setNote(first.status === "live" ? t.published : t.draft);
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, []);
  const selectedIndex = items.findIndex((e) => e.id === selected);
  const selectedItem = selectedIndex >= 0 ? items[selectedIndex] : null;
  function select(item) {
    setSelected(item.id);
    setDraft(toDraft(item));
    setIsNew(false);
    setConfirming(false);
    setError("");
    setFieldErrors(new Set());
    setNote(item.status === "live" ? t.published : t.draft);
  }
  function addNew() {
    setSelected(null);
    setDraft({ id: newId("geleentheid"), ...BLANK });
    setIsNew(true);
    setConfirming(false);
    setError("");
    setFieldErrors(new Set());
    setNote(t.notSaved);
  }
  function edit(key, value) {
    setDraft((d) => d ? { ...d, [key]: value } : d);
    setNote(t.unsaved);
  }
  async function save(next, focusIndex) {
    setBusy(true);
    setError("");
    setFieldErrors(new Set());
    const res = await cmsApi("PUT", "/api/cms/events", { rev, items: next });
    setBusy(false);
    if (res.ok) {
      setItems(res.data.items);
      setRev(res.data.rev);
      return res.data.items;
    }
    if (res.status === 409) setError(t.errConflict);
    else if (res.status === 400) {
      setError(t.errInvalid);
      if (focusIndex !== null) {
        const prefix = `items.${focusIndex}.`;
        setFieldErrors(new Set(res.errors.filter((e) => e.startsWith(prefix)).map((e) => e.slice(prefix.length))));
      }
    } else setError(t.errSave);
    return null;
  }
  async function createLinkedPage(d) {
    const base = slugify(d.nameEn || d.nameAf) || "bladsy";
    for (let n = 1; n <= 5; n++) {
      const slug = n === 1 ? base : `${base}-${n}`;
      const res = await cmsApi("PUT", "/api/cms/pages", { rev: 0, page: pageFromEvent(d, slug, eventLabel, timeRange, contactHref) });
      if (res.ok) {
        setPages((p) => [...p, { slug, title: res.data.page.title, status: "draft" }]);
        return slug;
      }
      if (res.status !== 409 && !(res.status === 400 && res.errors.includes("slug"))) break;
    }
    setError(t.errSave);
    return null;
  }
  async function commit(status) {
    if (!draft) return;
    let linkSlug = draft.link && draft.link !== "new" ? draft.link : null;
    let finalStatus = status;
    let openPage = null;
    if (draft.link === "new") {
      setBusy(true);
      linkSlug = await createLinkedPage(draft);
      setBusy(false);
      if (!linkSlug) return;
      openPage = linkSlug;
      finalStatus = "draft";
    }
    const item = fromDraft(draft, linkSlug, finalStatus);
    const list = strip(items);
    const index = isNew ? list.length : selectedIndex;
    if (isNew) list.push(item);
    else list[index] = item;
    const saved = await save(list, index);
    if (!saved) return;
    const savedItem = saved.find((e) => e.id === item.id);
    if (savedItem) {
      setSelected(savedItem.id);
      setDraft(toDraft(savedItem));
      setIsNew(false);
    }
    setNote(finalStatus === "live" ? t.publishedNow : t.draftSaved);
    if (openPage) onOpenPage?.(openPage);
  }
  async function move(index, dir) {
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const list = strip(items);
    [list[index], list[j]] = [list[j], list[index]];
    await save(list, null);
  }
  async function remove() {
    if (selectedIndex < 0) return;
    const list = strip(items).filter((_, i) => i !== selectedIndex);
    const saved = await save(list, null);
    setConfirming(false);
    if (!saved) return;
    const next = saved[Math.min(selectedIndex, saved.length - 1)];
    if (next) select(next);
    else {
      setSelected(null);
      setDraft(null);
    }
    setNote(t.removed);
  }
  const linkOptions = useMemo(() => {
    const cms = pages.map((p) => ({
      value: p.slug,
      label: `${p.title.af} \xB7 ${p.title.en}${p.status === "draft" ? ` (${t.draft.toLowerCase()})` : ""}`,
      draft: p.status === "draft"
    }));
    const statics = staticPages.map(({ slug, label }) => ({ value: slug, label, draft: false }));
    return [...statics, ...cms];
  }, [pages, staticPages, t]);
  const linkedDraftPage = draft ? linkOptions.find((o) => o.value === draft.link)?.draft === true : false;
  if (loadState === "loading") return jsx("div", { "aria-hidden": "true", className: "h-64 rounded-card border border-subtle bg-cream-card" });
  if (loadState !== "ready") return jsx(Alert, { children: loadState === "not-configured" ? t.errNotConfigured : t.errLoad });
  const bad = (field) => fieldErrors.has(field);
  const preview = draft ? {
    ...fromDraft(draft, draft.link && draft.link !== "new" ? draft.link : draft.link === "new" ? "nuwe-bladsy" : null, draft.status),
    name: { af: draft.nameAf || "Naam", en: draft.nameEn || "Name" }
  } : null;
  return jsxs("div", { className: "grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]", children: [
    jsxs("section", { "aria-labelledby": "ev-h", className: "min-w-0", children: [
      jsxs("div", { className: "mb-2 flex flex-wrap items-center justify-between gap-3", children: [
        jsx("h2", { id: "ev-h", className: "font-serif text-[26px] font-medium", children: t.evHeading }),
        jsx("button", { type: "button", onClick: addNew, className: buttonAdd, children: t.evAdd })
      ] }),
      jsx("p", { className: "mb-4 text-[14px] text-slate-muted", children: t.evHelp }),
      jsx("ol", { className: "grid grid-cols-[minmax(0,1fr)] gap-2.5", children: items.map((e, i) => jsxs(
        "li",
        {
          className: `flex min-w-0 items-center gap-3 rounded-card border bg-cream-card p-3 sm:px-4 ${e.id === selected ? "border-navy shadow-[inset_3px_0_0_var(--color-navy)]" : "border-subtle hover:border-ink/30"}`,
          children: [
            jsxs(
              "button",
              {
                type: "button",
                onClick: () => select(e),
                "aria-label": fill(t.evEditAria, { name: e.name[lang] || t.evNewName }),
                "aria-current": e.id === selected ? "true" : void 0,
                className: "min-h-11 min-w-0 flex-1 text-left",
                children: [
                  jsx("span", { className: "block text-[11px] font-bold uppercase tracking-[.08em] text-orange", children: eventLabel(e, lang) }),
                  jsxs("span", { className: "block truncate font-serif text-[17px] text-ink", children: [
                    e.name.af || t.evNewName,
                    " ",
                    jsxs("span", { className: "text-slate-muted", children: [
                      "\xB7 ",
                      e.name.en
                    ] })
                  ] }),
                  jsxs("span", { className: "block text-[12.5px] font-bold text-slate", children: [
                    timeRange(e.start, e.end),
                    e.link ? ` \xB7 ${t.evLinksToPage}` : ""
                  ] })
                ]
              }
            ),
            jsx(StatusBadge, { live: e.status === "live", liveLabel: t.live, draftLabel: t.draft }),
            jsxs("span", { className: "flex flex-none flex-col gap-1 sm:flex-row", children: [
              jsx(IconButton, { label: fill(t.moveUp, { name: e.name[lang] }), disabled: busy || i === 0, onClick: () => move(i, -1), children: jsx(ArrowUp, {}) }),
              jsx(IconButton, { label: fill(t.moveDown, { name: e.name[lang] }), disabled: busy || i === items.length - 1, onClick: () => move(i, 1), children: jsx(ArrowDown, {}) })
            ] })
          ]
        },
        e.id
      )) }),
      jsx("p", { className: "mt-4 text-[13px] text-slate-muted", children: t.evBloodNote })
    ] }),
    draft && jsxs("section", { "aria-labelledby": "ed-h", className: cardClass, children: [
      jsxs("div", { className: "mb-5 flex flex-wrap items-baseline justify-between gap-2", children: [
        jsx("h2", { id: "ed-h", className: "font-serif text-[24px] font-medium", children: isNew ? t.evNew : t.evEdit }),
        jsx("span", { className: "text-[12px] text-slate-muted", "aria-live": "polite", children: note })
      ] }),
      error && jsx("div", { className: "mb-4", children: jsx(Alert, { children: error }) }),
      jsxs("div", { className: "grid gap-5", children: [
        jsxs("div", { children: [
          jsx("span", { className: labelClass, id: "ev-type", children: t.evType }),
          jsx("div", { role: "group", "aria-labelledby": "ev-type", className: "inline-flex overflow-hidden rounded-pill border border-strong", children: ["weekly", "once"].map((kind) => jsx(
            "button",
            {
              type: "button",
              "aria-pressed": draft.kind === kind,
              onClick: () => edit("kind", kind),
              className: `min-h-11 px-4 text-[13px] font-bold ${draft.kind === kind ? "bg-navy text-white" : "text-navy"}`,
              children: kind === "weekly" ? t.evWeekly : t.evOnce
            },
            kind
          )) })
        ] }),
        jsxs("div", { className: "grid gap-4 sm:grid-cols-3", children: [
          draft.kind === "weekly" ? jsx(Field, { id: "ev-day", label: t.evDay, children: jsx("select", { id: "ev-day", className: inputClass, value: draft.day, onChange: (e) => edit("day", e.target.value), "aria-invalid": bad("day") || void 0, children: WEEKDAYS_AF.map((d) => jsx("option", { value: d, children: lang === "af" ? `${d} \xB7 ${WEEKDAY_EN[d]}` : `${WEEKDAY_EN[d]} \xB7 ${d}` }, d)) }) }) : jsx(Field, { id: "ev-date", label: t.evDate, children: jsx("input", { id: "ev-date", type: "date", className: inputClass, value: draft.date, onChange: (e) => edit("date", e.target.value), "aria-invalid": bad("date") || void 0 }) }),
          jsx(Field, { id: "ev-start", label: t.evStart, children: jsx("input", { id: "ev-start", type: "time", className: inputClass, value: draft.start, onChange: (e) => edit("start", e.target.value), "aria-invalid": bad("start") || void 0 }) }),
          jsx(Field, { id: "ev-end", label: t.evEnd, children: jsx("input", { id: "ev-end", type: "time", className: inputClass, value: draft.end, onChange: (e) => edit("end", e.target.value), "aria-invalid": bad("end") || void 0 }) })
        ] }),
        jsxs("div", { className: "grid gap-4 sm:grid-cols-2", children: [
          jsx(Field, { id: "ev-naf", label: `${t.evName} \xB7 ${t.afrikaans}`, children: jsx(TextInput, { id: "ev-naf", value: draft.nameAf, maxLength: 80, placeholder: "bv. Biduur", onChange: (e) => edit("nameAf", e.target.value), invalid: bad("name.af") }) }),
          jsx(Field, { id: "ev-nen", label: `${t.evName} \xB7 ${t.english}`, children: jsx(TextInput, { id: "ev-nen", value: draft.nameEn, maxLength: 80, placeholder: "e.g. Prayer Meeting", onChange: (e) => edit("nameEn", e.target.value), invalid: bad("name.en") }) }),
          jsx(Field, { id: "ev-waf", label: `${t.evWhere} \xB7 ${t.afrikaans}`, children: jsx(TextInput, { id: "ev-waf", value: draft.whereAf, maxLength: 160, placeholder: "By die kerk", onChange: (e) => edit("whereAf", e.target.value), invalid: bad("where.af") }) }),
          jsx(Field, { id: "ev-wen", label: `${t.evWhere} \xB7 ${t.english}`, children: jsx(TextInput, { id: "ev-wen", value: draft.whereEn, maxLength: 160, placeholder: "At the church", onChange: (e) => edit("whereEn", e.target.value), invalid: bad("where.en") }) })
        ] }),
        jsxs("div", { className: "grid gap-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]", children: [
          jsx(Field, { id: "ev-link", label: jsxs(Fragment, { children: [
            t.evLink,
            " ",
            jsx("span", { className: "font-normal text-slate-muted", children: t.optional })
          ] }), children: jsxs("select", { id: "ev-link", className: inputClass, value: draft.link, onChange: (e) => edit("link", e.target.value), "aria-invalid": bad("link.pageSlug") || void 0, children: [
            jsx("option", { value: "", children: t.evNoLink }),
            linkOptions.map((o) => jsx("option", { value: o.value, children: o.label }, o.value)),
            jsx("option", { value: "new", children: t.evNewPage })
          ] }) }),
          draft.link && jsxs(Fragment, { children: [
            jsx(Field, { id: "ev-laf", label: `${t.evLinkLabel} \xB7 AF`, children: jsx(TextInput, { id: "ev-laf", value: draft.labelAf, maxLength: 40, onChange: (e) => edit("labelAf", e.target.value), invalid: bad("link.label.af") }) }),
            jsx(Field, { id: "ev-len", label: `${t.evLinkLabel} \xB7 EN`, children: jsx(TextInput, { id: "ev-len", value: draft.labelEn, maxLength: 40, onChange: (e) => edit("labelEn", e.target.value), invalid: bad("link.label.en") }) })
          ] })
        ] }),
        draft.link === "new" && jsx("p", { className: "rounded-[10px] bg-tan px-3.5 py-2.5 text-[13px] text-slate", children: t.evNewPageNote }),
        linkedDraftPage && jsx("p", { className: "rounded-[10px] bg-tan px-3.5 py-2.5 text-[13px] text-slate", children: t.evDraftPageNote }),
        preview && jsxs("div", { children: [
          jsx("span", { className: labelClass, children: t.evPreview }),
          jsx("div", { className: "max-w-[300px]", inert: true, children: jsx("div", { className: "grid", children: jsx(WeekCard, { event: preview, lang: "af" }) }) })
        ] }),
        selectedItem && !isNew && jsx("p", { className: "text-[12.5px] text-slate-muted", children: fill(t.lastChange, { by: selectedItem.updatedBy, at: formatWhen(selectedItem.updatedAt, lang) }) }),
        jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-5", children: [
          !isNew && (confirming ? jsxs("span", { className: "flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink", children: [
            t.evConfirmDelete,
            jsx("button", { type: "button", className: buttonDanger, onClick: remove, disabled: busy, children: t.evYesDelete }),
            jsx("button", { type: "button", className: buttonSecondary, onClick: () => setConfirming(false), children: t.cancel })
          ] }) : jsx("button", { type: "button", className: buttonDanger, onClick: () => setConfirming(true), children: t.evDelete })),
          jsxs("span", { className: "ml-auto flex flex-wrap gap-2", children: [
            jsx("button", { type: "button", className: buttonSecondary, disabled: busy, onClick: () => commit("draft"), children: busy ? t.saving : t.saveDraft }),
            jsx("button", { type: "button", className: buttonPrimary, disabled: busy || linkedDraftPage, onClick: () => commit("live"), children: t.publish })
          ] })
        ] })
      ] })
    ] })
  ] });
}
export {
  CmsEvents
};
