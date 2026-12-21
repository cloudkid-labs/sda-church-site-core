import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCmsEditor, fill } from "./adapter.js";
import { BLOCK_TYPES } from "./types.js";
import { PageEventLinks } from "./PageEventLinks.js";
import {
  Alert,
  ArrowDown,
  ArrowUp,
  buttonAdd,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  Cross,
  formatWhen,
  IconButton,
  inputClass,
  labelClass,
  StatusBadge
} from "./ui.js";
const PREVIEW_STORAGE_PREFIX = "cms-preview:";
function loadDetail(res) {
  const parts = [];
  if (res.status === 0) parts.push("network");
  if (Array.isArray(res.errors) && res.errors.length) parts.push(res.errors.join(", "));
  if (res.outcome && res.outcome !== "error") parts.push(res.outcome);
  return parts.join(" \xB7 ");
}
const L = (af = "", en = "") => ({ af, en });
function newBlock(type) {
  switch (type) {
    case "infoCard":
      return { type, label: L(), big: L(), where: L(), note: L() };
    case "cardGrid":
      return { type, heading: L(), intro: L(), cards: [{ label: L(), title: L(), text: L() }] };
    case "timeSlots":
      return { type, day: L(), title: L(), slots: [] };
    case "text":
      return { type, heading: L(), body: L() };
    case "faq":
      return { type, items: [{ q: L(), a: L() }] };
    case "image":
      return { type, src: "", alt: L(), caption: L() };
    case "contactForm":
      return { type, topic: "connect" };
    case "callout":
      return { type, heading: L("Nog \u2019n vraag?", "Any questions?"), text: L(), button: { label: L("Kontak ons", "Contact us"), href: "/connect/" } };
  }
}
function newPage() {
  return { slug: "", title: L(), eyebrow: L(), intro: L(), blocks: [newBlock("text"), newBlock("callout")] };
}
function contentOf(page) {
  const { status: _s, updatedBy: _b, updatedAt: _a, ...rest } = page;
  return rest;
}
function summaryOf(block) {
  const texts = [];
  const walk = (v) => {
    if (v && typeof v === "object") {
      if ("af" in v && typeof v.af === "string") texts.push(v.af);
      else Object.values(v).forEach(walk);
    }
  };
  walk(block);
  if (block.type === "image" && block.src) texts.unshift(block.src.split("/").pop() ?? "");
  if (block.type === "timeSlots") texts.push(block.slots.join(", "));
  return texts.find((s) => s.trim()) ?? "";
}
function Pair({
  id,
  label,
  value,
  onChange,
  multiline,
  invalid
}) {
  const { copy: t } = useCmsEditor();
  const input = (l) => {
    const props = {
      id: `${id}-${l}`,
      value: value[l],
      className: multiline ? `${inputClass} min-h-[96px] py-2.5` : inputClass,
      "aria-invalid": invalid?.(l) || void 0,
      onChange: (e) => onChange({ ...value, [l]: e.target.value })
    };
    return multiline ? jsx("textarea", { rows: 3, ...props }) : jsx("input", { type: "text", ...props });
  };
  return jsx("div", { className: "grid gap-3 sm:grid-cols-2", children: ["af", "en"].map((l) => jsxs("div", { className: "min-w-0", children: [
    jsxs("label", { className: labelClass, htmlFor: `${id}-${l}`, children: [
      label,
      " \xB7 ",
      l === "af" ? t.afrikaans : t.english
    ] }),
    input(l)
  ] }, l)) });
}
function ListEditor({
  items,
  onChange,
  make,
  render
}) {
  const { copy: t } = useCmsEditor();
  return jsxs("div", { className: "grid gap-3", children: [
    items.map((item, i) => jsxs("div", { className: "grid min-w-0 gap-3 rounded-xl border border-subtle bg-cream p-3", children: [
      render(item, (v) => onChange(items.map((x, j) => j === i ? v : x)), i),
      items.length > 1 && jsx("button", { type: "button", className: "min-h-11 justify-self-start text-[13px] font-bold text-[#9a4f0f] underline", onClick: () => onChange(items.filter((_, j) => j !== i)), children: t.pgRemoveItem })
    ] }, i)),
    items.length < 12 && jsx("button", { type: "button", className: "min-h-11 justify-self-start text-[13.5px] font-bold text-navy underline", onClick: () => onChange([...items, make()]), children: t.pgAddItem })
  ] });
}
function BlockFields({ block, id, onChange, bad }) {
  const { copy: t, uploadMedia } = useCmsEditor();
  const f = t.fields;
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const pair = (key, label, multiline = false) => jsx(
    Pair,
    {
      id: `${id}-${key}`,
      label,
      value: block[key],
      multiline,
      invalid: (l) => bad(`${key}.${l}`),
      onChange: (v) => onChange({ ...block, [key]: v })
    }
  );
  switch (block.type) {
    case "infoCard":
      return jsxs(Fragment, { children: [
        pair("label", f.label),
        pair("big", f.big),
        pair("where", f.where),
        pair("note", f.note)
      ] });
    case "cardGrid":
      return jsxs(Fragment, { children: [
        pair("heading", f.heading),
        pair("intro", f.intro, true),
        jsx("span", { className: labelClass, children: f.cards }),
        jsx(
          ListEditor,
          {
            items: block.cards,
            make: () => ({ label: L(), title: L(), text: L() }),
            onChange: (cards) => onChange({ ...block, cards }),
            render: (card, set, i) => jsxs(Fragment, { children: [
              jsx(Pair, { id: `${id}-c${i}-label`, label: f.label, value: card.label, onChange: (v) => set({ ...card, label: v }) }),
              jsx(Pair, { id: `${id}-c${i}-title`, label: f.title, value: card.title, onChange: (v) => set({ ...card, title: v }), invalid: (l) => bad(`cards.${i}.title.${l}`) }),
              jsx(Pair, { id: `${id}-c${i}-text`, label: f.text, value: card.text, multiline: true, onChange: (v) => set({ ...card, text: v }) })
            ] })
          }
        )
      ] });
    case "timeSlots":
      return jsxs(Fragment, { children: [
        pair("day", f.day),
        pair("title", f.title),
        jsxs("div", { children: [
          jsx("label", { className: labelClass, htmlFor: `${id}-slots`, children: f.slots }),
          jsx(
            "textarea",
            {
              id: `${id}-slots`,
              rows: 4,
              className: `${inputClass} min-h-[96px] py-2.5 font-mono text-[14px]`,
              "aria-invalid": bad("slots") || void 0,
              value: block.slots.join("\n"),
              onChange: (e) => onChange({ ...block, slots: e.target.value.split("\n").map((s) => s.replace(/\s*[-–]\s*/, " \u2013 ")).filter((s, i, a) => s.trim() || i < a.length - 1) })
            }
          )
        ] })
      ] });
    case "text":
      return jsxs(Fragment, { children: [
        pair("heading", f.heading),
        pair("body", f.body, true)
      ] });
    case "faq":
      return jsx(
        ListEditor,
        {
          items: block.items,
          make: () => ({ q: L(), a: L() }),
          onChange: (items) => onChange({ ...block, items }),
          render: (item, set, i) => jsxs(Fragment, { children: [
            jsx(Pair, { id: `${id}-q${i}`, label: f.q, value: item.q, onChange: (v) => set({ ...item, q: v }), invalid: (l) => bad(`items.${i}.q.${l}`) }),
            jsx(Pair, { id: `${id}-a${i}`, label: f.a, value: item.a, multiline: true, onChange: (v) => set({ ...item, a: v }), invalid: (l) => bad(`items.${i}.a.${l}`) })
          ] })
        }
      );
    case "image":
      return jsxs(Fragment, { children: [
        jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [
          block.src && jsx("img", { src: block.src, alt: "", className: "h-20 w-auto rounded-lg" }),
          jsxs("label", { className: `${buttonSecondary} cursor-pointer`, children: [
            uploading ? t.hdUploading : t.pgUpload,
            jsx(
              "input",
              {
                type: "file",
                accept: "image/jpeg,image/png",
                className: "sr-only",
                disabled: uploading,
                onChange: async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 5 * 1024 * 1024) return setUploadError(t.hdErrSize);
                  if (file.type !== "image/jpeg" && file.type !== "image/png") return setUploadError(t.hdErrType);
                  setUploading(true);
                  setUploadError("");
                  try {
                    const res = await uploadMedia("/api/cms/media?kind=page&focus=0.5", { method: "POST", headers: { "Content-Type": file.type }, body: file });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && data.ok && data.src) onChange({ ...block, src: data.src });
                    else setUploadError(t.hdErrTransform);
                  } catch {
                    setUploadError(t.hdErrTransform);
                  } finally {
                    setUploading(false);
                  }
                }
              }
            )
          ] })
        ] }),
        (uploadError || bad("src")) && jsx(Alert, { children: uploadError || t.errInvalid }),
        pair("alt", f.alt),
        pair("caption", f.caption)
      ] });
    case "contactForm":
      return jsxs("div", { children: [
        jsx("label", { className: labelClass, htmlFor: `${id}-topic`, children: f.topic }),
        jsxs("select", { id: `${id}-topic`, className: inputClass, value: block.topic, onChange: (e) => onChange({ ...block, topic: e.target.value }), children: [
          jsx("option", { value: "connect", children: f.topicConnect }),
          jsx("option", { value: "bible-study", children: f.topicStudy })
        ] })
      ] });
    case "callout":
      return jsxs(Fragment, { children: [
        pair("heading", f.heading),
        pair("text", f.text, true),
        jsx(
          Pair,
          {
            id: `${id}-btn`,
            label: f.buttonLabel,
            value: block.button?.label ?? L(),
            onChange: (v) => onChange({ ...block, button: { label: v, href: block.button?.href ?? "/connect/" } })
          }
        ),
        jsxs("div", { children: [
          jsxs("label", { className: labelClass, htmlFor: `${id}-href`, children: [
            f.buttonHref,
            " ",
            jsx("span", { className: "font-normal text-slate-muted", children: t.optional })
          ] }),
          jsx(
            "input",
            {
              id: `${id}-href`,
              type: "text",
              className: inputClass,
              placeholder: "/connect/",
              "aria-invalid": bad("button.href") || void 0,
              value: block.button?.href ?? "",
              onChange: (e) => onChange(
                e.target.value || block.button?.label.af ? { ...block, button: { label: block.button?.label ?? L(), href: e.target.value } } : { type: "callout", heading: block.heading, text: block.text }
              )
            }
          )
        ] })
      ] });
  }
}
function LoadErrorModal({
  open,
  title,
  body,
  status,
  detail,
  retryLabel,
  closeLabel,
  onRetry,
  onClose
}) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    jsxs("div", { className: "fixed inset-0 z-[100] flex items-center justify-center p-4", role: "presentation", children: [
      jsx("div", { className: "absolute inset-0 bg-ink/40", onClick: onClose, "aria-hidden": "true" }),
      jsxs(
        "div",
        {
          ref,
          tabIndex: -1,
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": "cms-load-err-title",
          className: "relative w-full max-w-md rounded-card-lg border border-subtle bg-cream-card p-5 shadow-card outline-none sm:p-7",
          children: [
            jsx("h2", { id: "cms-load-err-title", className: "font-serif text-[22px] font-medium text-ink", children: title }),
            jsx("p", { className: "mt-2 text-[14px] text-ink", children: body }),
            typeof status === "number" && jsxs("p", { className: "mt-2 font-mono text-[12.5px] text-slate-muted", children: [
              "HTTP ",
              status,
              detail ? ` \xB7 ${detail}` : ""
            ] }),
            jsxs("div", { className: "mt-5 flex flex-wrap gap-2", children: [
              jsx("button", { type: "button", className: buttonPrimary, onClick: onRetry, children: retryLabel }),
              jsx("button", { type: "button", className: buttonSecondary, onClick: onClose, children: closeLabel })
            ] })
          ]
        }
      )
    ] }),
    document.body
  );
}
function CmsPages({ initialSlug }) {
  const { lang, copy: t, cmsApi, uploadMedia, validateSlug: isValidSlug, previewHref, previewStoragePrefix, canDeletePages, hasLoadErrorDialog } = useCmsEditor();
  const [list, setList] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [slug, setSlug] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const [content, setContent] = useState(null);
  const [open, setOpen] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState(new Set());
  const [liveLinks, setLiveLinks] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [loadErr, setLoadErr] = useState(null);
  async function openPage(s) {
    setLoadErr(null);
    const res = await cmsApi("GET", `/api/cms/pages?slug=${encodeURIComponent(s)}`);
    if (!res.ok) {
      setLoadErr({ status: res.status, detail: loadDetail(res), kind: "page", slug: s });
      return setError(t.errLoad);
    }
    setSlug(s);
    setLoaded(res.data);
    setContent(contentOf(res.data.page));
    setOpen(0);
    setDirty(false);
    setError("");
    setConfirming(false);
    setFieldErrors(new Set());
    setNote("");
  }
  async function loadList() {
    setLoadState("loading");
    setLoadErr(null);
    const res = await cmsApi("GET", "/api/cms/pages");
    if (!res.ok) {
      if (res.status === 503) {
        setLoadState("not-configured");
        return;
      }
      setLoadState("error");
      setLoadErr({ status: res.status, detail: loadDetail(res), kind: "list", slug: null });
      return;
    }
    setList(res.data.items);
    setLoadState("ready");
    const first = initialSlug && res.data.items.find((p) => p.slug === initialSlug) || res.data.items[0];
    if (first) await openPage(first.slug);
  }
  useEffect(() => {
    loadList();
  }, [initialSlug]);
  function retryLoad() {
    if (!loadErr) return;
    const { kind, slug: s } = loadErr;
    setLoadErr(null);
    if (kind === "list") loadList();
    else if (s) openPage(s);
  }
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function edit(fn) {
    setContent((c) => c ? fn(c) : c);
    setDirty(true);
    setNote(t.unsaved);
  }
  function startNew() {
    setSlug(null);
    setLoaded(null);
    setContent(newPage());
    setOpen(0);
    setDirty(true);
    setError("");
    setConfirming(false);
    setFieldErrors(new Set());
    setNote(t.notSaved);
  }
  async function save(publish) {
    if (!content) return;
    setBusy(true);
    setError("");
    setFieldErrors(new Set());
    const page = {
      ...content,
      blocks: content.blocks.map((b) => b.type === "timeSlots" ? { ...b, slots: b.slots.map((s) => s.trim()).filter(Boolean) } : b)
    };
    const res = await cmsApi("PUT", "/api/cms/pages", { rev: loaded?.rev ?? 0, page, publish });
    setBusy(false);
    if (res.ok) {
      setLoaded(res.data);
      setConfirming(false);
      setContent(contentOf(res.data.page));
      setSlug(res.data.page.slug);
      setDirty(false);
      setNote(publish ? t.publishedNow : t.draftSaved);
      const summary = {
        slug: res.data.page.slug,
        title: res.data.page.title,
        status: res.data.live ? "live" : "draft",
        updatedBy: res.data.page.updatedBy,
        updatedAt: res.data.page.updatedAt
      };
      setList((l) => l.some((p) => p.slug === summary.slug) ? l.map((p) => p.slug === summary.slug ? summary : p) : [...l, summary]);
      return;
    }
    if (res.errors.includes("slug-taken")) setError(t.pgErrSlugTaken);
    else if (res.status === 409) setError(t.errConflict);
    else if (res.status === 400) {
      setError(t.errInvalid);
      setFieldErrors(new Set(res.errors));
    } else setError(t.errSave);
  }
  async function unpublish() {
    if (!slug) return;
    setBusy(true);
    const res = await cmsApi("PUT", "/api/cms/pages", { action: "unpublish", slug });
    setBusy(false);
    if (!res.ok) return setError(res.errors.includes("linked") ? t.pgErrLinked : t.errSave);
    setLoaded(res.data);
    setList((l) => l.map((p) => p.slug === slug ? { ...p, status: "draft" } : p));
    setNote(t.draftSaved);
  }
  async function remove() {
    if (!slug) return;
    setBusy(true);
    const res = await cmsApi("PUT", "/api/cms/pages", { action: "delete", slug });
    setBusy(false);
    setConfirming(false);
    if (!res.ok) {
      if (res.errors.includes("linked")) return setError(t.pgErrLinked);
      if (res.errors.includes("live")) return setError(t.pgErrLive);
      if (res.status === 409) return setError(t.errConflict);
      return setError(t.errSave);
    }
    setList((l) => l.filter((p) => p.slug !== slug));
    setSlug(null);
    setLoaded(null);
    setContent(null);
    setDirty(false);
    setError("");
    setNote(t.removed);
  }
  function preview() {
    if (!content) return;
    const key = content.slug || "new";
    try {
      window.localStorage.setItem(`${previewStoragePrefix}${key}`, JSON.stringify(content));
    } catch {
    }
    window.open(previewHref(key), "_blank", "noopener");
  }
  if (loadState === "loading") return jsx("div", { "aria-hidden": "true", className: "h-64 rounded-card border border-subtle bg-cream-card" });
  if (loadState !== "ready") {
    return jsxs(Fragment, { children: [
      jsx(Alert, { children: loadState === "not-configured" ? t.errNotConfigured : t.errLoad }),
      hasLoadErrorDialog && loadErr && jsx(
        LoadErrorModal,
        {
          open: true,
          title: t.pgLoadErrTitle,
          body: t.pgLoadErrBody,
          status: loadErr.status,
          detail: loadErr.detail,
          retryLabel: t.pgRetry,
          closeLabel: t.pgClose,
          onRetry: retryLoad,
          onClose: () => setLoadErr(null)
        }
      )
    ] });
  }
  const isLive = Boolean(loaded?.live);
  const statusLine = !loaded ? t.pgStatusDraft : isLive ? loaded.dirty || dirty ? t.pgStatusLiveDirty : t.pgStatusLive : t.pgStatusDraft;
  const bad = (path) => fieldErrors.has(path);
  const blockBad = (i) => (path) => fieldErrors.has(`blocks.${i}.${path}`);
  return jsxs("div", { className: "grid items-start gap-7 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]", children: [
    jsxs("section", { "aria-labelledby": "pl-h", className: "min-w-0", children: [
      jsxs("div", { className: "mb-2 flex flex-wrap items-center justify-between gap-3", children: [
        jsx("h2", { id: "pl-h", className: "font-serif text-[26px] font-medium", children: t.pgHeading }),
        jsx("button", { type: "button", onClick: startNew, className: buttonAdd, children: t.pgNew })
      ] }),
      jsx("p", { className: "mb-4 text-[14px] text-slate-muted", children: t.pgHelp }),
      jsx("ul", { className: "grid grid-cols-[minmax(0,1fr)] gap-2", children: list.map((p) => jsx("li", { children: jsxs(
        "button",
        {
          type: "button",
          onClick: () => openPage(p.slug),
          "aria-current": p.slug === slug ? "true" : void 0,
          className: `flex min-h-11 w-full items-center gap-3 rounded-xl border bg-cream-card px-3.5 py-3 text-left ${p.slug === slug ? "border-navy shadow-[inset_3px_0_0_var(--color-navy)]" : "border-subtle hover:border-ink/30"}`,
          children: [
            jsxs("span", { className: "min-w-0 flex-1", children: [
              jsx("span", { className: "block truncate font-bold text-ink", children: p.title.af || t.pgNewTitle }),
              jsxs("span", { className: "block truncate font-mono text-[12.5px] text-slate-muted", children: [
                "/",
                p.slug,
                "/"
              ] })
            ] }),
            jsx(StatusBadge, { live: p.status === "live", liveLabel: t.live, draftLabel: t.draft })
          ]
        }
      ) }, p.slug)) })
    ] }),
    content && jsxs("section", { "aria-labelledby": "pg-h", className: cardClass, children: [
      jsxs("div", { className: "mb-1 flex flex-wrap items-center justify-between gap-3", children: [
        jsx("h2", { id: "pg-h", className: "min-w-0 break-words font-serif text-[24px] font-medium", children: content.title.af || t.pgNewTitle }),
        jsxs("span", { className: "flex flex-wrap gap-2", children: [
          jsxs("button", { type: "button", className: buttonSecondary, onClick: preview, children: [
            t.pgPreview,
            " \u2197"
          ] }),
          jsx("button", { type: "button", className: buttonSecondary, disabled: busy, onClick: () => save(false), children: busy ? t.saving : t.saveDraft }),
          jsx("button", { type: "button", className: buttonPrimary, disabled: busy, onClick: () => save(true), children: isLive ? t.pgPublishChanges : t.pgPublishPage })
        ] })
      ] }),
      jsxs("p", { className: "mb-5 text-[13px] text-slate-muted", children: [
        t.pgTemplate,
        " ",
        jsx("strong", { className: "text-ink", children: t.pgTemplateName }),
        " \xB7 ",
        statusLine,
        jsx("span", { "aria-live": "polite", children: note ? ` \xB7 ${note}` : "" }),
        loaded && loaded.page.updatedBy !== "seed" && ` \xB7 ${fill(t.lastChange, { by: loaded.page.updatedBy, at: formatWhen(loaded.page.updatedAt, lang) })}`
      ] }),
      error && jsx("div", { className: "mb-4", children: jsx(Alert, { children: error }) }),
      jsxs("fieldset", { className: "mb-6 grid min-w-0 gap-4 rounded-xl border border-subtle p-4", children: [
        jsx("legend", { className: "px-1 text-[12px] font-bold uppercase tracking-[.1em] text-slate-muted", children: t.pgHeader }),
        jsx(Pair, { id: "pg-title", label: t.pgTitle, value: content.title, onChange: (v) => edit((c) => ({ ...c, title: v })), invalid: (l) => bad(`title.${l}`) }),
        jsx(Pair, { id: "pg-eyebrow", label: t.pgEyebrow, value: content.eyebrow, onChange: (v) => edit((c) => ({ ...c, eyebrow: v })) }),
        jsxs("div", { children: [
          jsx("label", { className: labelClass, htmlFor: "pg-slug", children: t.pgSlug }),
          jsxs("div", { className: "flex min-w-0 items-center gap-1", children: [
            jsx("span", { className: "flex-none text-[14px] text-slate-muted", children: "sdatygerberg.co.za/" }),
            jsx(
              "input",
              {
                id: "pg-slug",
                type: "text",
                className: `${inputClass} font-mono`,
                value: content.slug,
                readOnly: Boolean(loaded),
                "aria-invalid": bad("slug") || content.slug !== "" && !isValidSlug(content.slug) || void 0,
                onChange: (e) => edit((c) => ({ ...c, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }))
              }
            ),
            jsx("span", { className: "flex-none text-[14px] text-slate-muted", children: "/" })
          ] }),
          jsx("p", { className: "mt-1.5 text-[12.5px] text-slate-muted", children: t.pgSlugHelp })
        ] }),
        jsx(Pair, { id: "pg-intro", label: t.pgIntro, value: content.intro, multiline: true, onChange: (v) => edit((c) => ({ ...c, intro: v })) }),
        jsxs("div", { children: [
          jsxs("label", { className: "flex min-h-11 items-center gap-3 text-[14px] font-bold text-ink", children: [
            jsx(
              "input",
              {
                type: "checkbox",
                checked: Boolean(content.showInEvents),
                onChange: (e) => edit((c) => ({ ...c, showInEvents: e.target.checked })),
                className: "h-5 w-5 accent-navy"
              }
            ),
            t.pgShowInEvents
          ] }),
          jsx("p", { className: "text-[12.5px] text-slate-muted", children: t.pgShowInEventsHelp })
        ] })
      ] }),
      loaded && slug ? jsx(PageEventLinks, { slug, pageLive: isLive, onLinkedChange: setLiveLinks }) : null,
      jsxs("div", { className: "mb-2 flex items-baseline justify-between", children: [
        jsx("span", { className: "text-[12px] font-bold uppercase tracking-[.1em] text-slate-muted", children: t.pgBlocks }),
        jsx("span", { className: "text-[12.5px] text-slate-muted", children: content.blocks.length === 1 ? t.pgBlockCountOne : fill(t.pgBlockCount, { n: content.blocks.length }) })
      ] }),
      jsx("ol", { className: "mb-6 grid grid-cols-[minmax(0,1fr)] gap-2.5", children: content.blocks.map((block, i) => {
        const hasError = [...fieldErrors].some((e) => e.startsWith(`blocks.${i}.`));
        return jsxs("li", { className: `min-w-0 rounded-card border bg-white p-3 ${open === i || hasError ? "border-navy" : "border-ink/12"}`, children: [
          jsxs("div", { className: "flex items-center gap-2", children: [
            jsx("span", { className: "hidden flex-none rounded-md border border-dashed border-ink/30 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[.1em] text-slate-muted min-[480px]:inline", children: t.blocks[block.type] }),
            jsxs(
              "button",
              {
                type: "button",
                "aria-expanded": open === i,
                onClick: () => setOpen(open === i ? -1 : i),
                className: "min-h-11 min-w-0 flex-1 text-left text-[14px] text-ink",
                children: [
                  jsx("span", { className: "block text-[10.5px] font-bold uppercase tracking-[.1em] text-slate-muted min-[480px]:hidden", children: t.blocks[block.type] }),
                  jsx("span", { className: "block truncate", children: summaryOf(block) || jsx("span", { className: "text-slate-muted", children: t.pgEmptyBlock }) })
                ]
              }
            ),
            jsx(IconButton, { label: t.pgBlockUp, disabled: i === 0, onClick: () => edit((c) => {
              const b = c.blocks.slice();
              [b[i - 1], b[i]] = [b[i], b[i - 1]];
              return { ...c, blocks: b };
            }), children: jsx(ArrowUp, {}) }),
            jsx(IconButton, { label: t.pgBlockDown, disabled: i === content.blocks.length - 1, onClick: () => edit((c) => {
              const b = c.blocks.slice();
              [b[i + 1], b[i]] = [b[i], b[i + 1]];
              return { ...c, blocks: b };
            }), children: jsx(ArrowDown, {}) }),
            jsx(IconButton, { label: t.pgBlockRemove, onClick: () => edit((c) => ({ ...c, blocks: c.blocks.filter((_, j) => j !== i) })), children: jsx(Cross, {}) })
          ] }),
          (open === i || hasError) && jsx("div", { className: "mt-3 grid gap-4 border-t border-subtle pt-3", children: jsx(
            BlockFields,
            {
              block,
              id: `b${i}`,
              bad: blockBad(i),
              onChange: (b) => edit((c) => ({ ...c, blocks: c.blocks.map((x, j) => j === i ? b : x) }))
            }
          ) })
        ] }, i);
      }) }),
      jsxs("div", { children: [
        jsx("span", { className: labelClass, children: t.pgAddBlock }),
        jsx("div", { className: "flex flex-wrap gap-2", children: BLOCK_TYPES.map((type) => jsxs(
          "button",
          {
            type: "button",
            className: "inline-flex min-h-11 items-center rounded-pill border border-dashed border-navy/50 px-4 text-[13px] font-bold text-navy hover:bg-navy/5",
            onClick: () => {
              edit((c) => ({ ...c, blocks: [...c.blocks, newBlock(type)] }));
              setOpen(content.blocks.length);
            },
            children: [
              "+ ",
              t.blocks[type]
            ]
          },
          type
        )) })
      ] }),
      loaded && slug && jsx("div", { className: "mt-6 flex flex-wrap items-center gap-3 border-t border-subtle pt-4", children: isLive ? jsxs(Fragment, { children: [
        jsx("button", { type: "button", className: "min-h-11 text-[13.5px] font-bold text-[#9a4f0f] underline disabled:opacity-50", disabled: busy || liveLinks > 0, onClick: unpublish, children: t.pgUnpublish }),
        liveLinks > 0 && jsx("p", { className: "mt-1 text-[12.5px] text-slate-muted", children: t.pgErrLinked })
      ] }) : canDeletePages && confirming ? jsxs("span", { className: "flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink", children: [
        t.pgConfirmDelete,
        jsx("button", { type: "button", className: buttonDanger, onClick: remove, disabled: busy, children: t.pgYesDelete }),
        jsx("button", { type: "button", className: buttonSecondary, onClick: () => setConfirming(false), children: t.cancel })
      ] }) : canDeletePages ? jsx("button", { type: "button", className: buttonDanger, onClick: () => setConfirming(true), children: t.pgDelete }) : null })
    ] }),
    hasLoadErrorDialog && loadErr && jsx(
      LoadErrorModal,
      {
        open: true,
        title: t.pgLoadErrTitle,
        body: t.pgLoadErrBody,
        status: loadErr.status,
        detail: loadErr.detail,
        retryLabel: t.pgRetry,
        closeLabel: t.pgClose,
        onRetry: retryLoad,
        onClose: () => setLoadErr(null)
      }
    )
  ] });
}
export {
  CmsPages,
  PREVIEW_STORAGE_PREFIX
};
