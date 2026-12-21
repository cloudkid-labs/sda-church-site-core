import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { useCmsEditor, fill } from "./adapter.js";
import { cropGeometry, MAX_ZOOM, panAfterDrag } from "./crop.js";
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
  Field,
  formatWhen,
  IconButton,
  labelClass,
  newId,
  TextInput
} from "./ui.js";
const MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_PAN = { x: 0.5, y: 0.3 };
const OUT_W = 1280;
const OUT_H = 1600;
function Thumb({ src, alt, className }) {
  const { cdnImageUrl, headshotFallbackFor } = useCmsEditor();
  const [failed, setFailed] = useState(false);
  return jsx(
    "img",
    {
      src: failed ? headshotFallbackFor(src) : cdnImageUrl(src, 320),
      alt,
      loading: "lazy",
      decoding: "async",
      onError: () => setFailed(true),
      className
    }
  );
}
function CmsHeads() {
  const { lang, copy: t, cmsApi, uploadMedia, renderHeadCard: Card, headNamePlaceholder } = useCmsEditor();
  const [items, setItems] = useState([]);
  const [saved, setSaved] = useState([]);
  const [rev, setRev] = useState(0);
  const [loadState, setLoadState] = useState("loading");
  const [sel, setSel] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(DEFAULT_PAN);
  const [natural, setNatural] = useState(null);
  const imgRef = useRef(null);
  const frameRef = useRef(null);
  const drag = useRef(null);
  const [uploadError, setUploadError] = useState("");
  useEffect(() => {
    (async () => {
      const res = await cmsApi("GET", "/api/cms/heads");
      if (!res.ok) {
        setLoadState(res.status === 503 ? "not-configured" : "error");
        return;
      }
      setSaved(res.data.items);
      setItems(res.data.items.map(({ updatedBy: _b, updatedAt: _a, ...rest }) => rest));
      setRev(res.data.rev);
      setNote(t.published);
      setLoadState("ready");
    })();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const readSeq = useRef(0);
  const current = items[sel];
  function patch(fn) {
    setItems((list) => list.map((h, i) => i === sel ? fn({ ...h, positions: h.positions.map((p) => ({ ...p })) }) : h));
    setDirty(true);
    setNote(t.unsaved);
  }
  function select(i) {
    setSel(i);
    setConfirming(false);
    readSeq.current += 1;
    setPending(null);
    setUploadError("");
    setFieldErrors(new Set());
  }
  function move(dir) {
    const j = sel + dir;
    if (j < 0 || j >= items.length) return;
    setItems((list) => {
      const a = list.slice();
      [a[sel], a[j]] = [a[j], a[sel]];
      return a;
    });
    setSel(j);
    setDirty(true);
    setNote(t.unsaved);
  }
  function addNew() {
    const head = { id: newId("persoon"), name: "", positions: [{ af: "", en: "" }], visible: true, order: items.length };
    setItems((list) => [...list, head]);
    select(items.length);
    setDirty(true);
    setNote(t.notSaved);
  }
  function removeCurrent() {
    setItems((list) => list.filter((_, i) => i !== sel));
    setSel((s) => Math.max(0, Math.min(s, items.length - 2)));
    setConfirming(false);
    setDirty(true);
    setNote(t.removed);
  }
  function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setUploadError("");
    if (!file) return;
    if (file.type !== "image/jpeg" && file.type !== "image/png") return setUploadError(t.hdErrType);
    if (file.size > MAX_BYTES) return setUploadError(t.hdErrSize);
    const seq = ++readSeq.current;
    const reader = new FileReader();
    reader.onload = () => {
      if (seq !== readSeq.current || typeof reader.result !== "string") return;
      setZoom(1);
      setPan(DEFAULT_PAN);
      setNatural(null);
      setPending({ file, url: reader.result });
    };
    reader.onerror = () => {
      if (seq === readSeq.current) setUploadError(t.hdErrType);
    };
    reader.readAsDataURL(file);
  }
  const geometry = natural ? cropGeometry({ naturalWidth: natural.w, naturalHeight: natural.h, zoom, panX: pan.x, panY: pan.y }) : null;
  function onDragStart(e) {
    if (!pending || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
  }
  function onDragMove(e) {
    if (!drag.current || !geometry || !frameRef.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    setPan((p) => panAfterDrag(geometry, p, dx, dy, frameRef.current.getBoundingClientRect().width));
  }
  function onDragEnd() {
    drag.current = null;
  }
  async function croppedJpeg() {
    const img = imgRef.current;
    if (!img || !geometry) return null;
    const canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, geometry.sx, geometry.sy, geometry.sw, geometry.sh, 0, 0, OUT_W, OUT_H);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  }
  async function upload() {
    if (!pending || !current) return;
    setBusy(true);
    setUploadError("");
    try {
      const jpeg = await croppedJpeg();
      if (!jpeg) {
        setUploadError(t.hdErrTransform);
        return;
      }
      const res = await uploadMedia(`/api/cms/media?kind=head&id=${encodeURIComponent(current.id)}&focus=0.5`, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: jpeg
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.src) {
        setUploadError(res.status === 413 ? t.hdErrSize : res.status === 415 ? t.hdErrType : t.hdErrTransform);
        return;
      }
      const src = data.src;
      patch((h) => ({ ...h, photo: { src, alt: h.name } }));
      setPending(null);
    } catch {
      setUploadError(t.hdErrTransform);
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    setBusy(true);
    setError("");
    setFieldErrors(new Set());
    const list = items.map((h) => h.photo ? { ...h, photo: { ...h.photo, alt: h.name.trim() } } : h);
    const res = await cmsApi("PUT", "/api/cms/heads", { rev, items: list });
    setBusy(false);
    if (res.ok) {
      setSaved(res.data.items);
      setItems(res.data.items.map(({ updatedBy: _b, updatedAt: _a, ...rest }) => rest));
      setRev(res.data.rev);
      setDirty(false);
      setNote(t.publishedNow);
      return;
    }
    if (res.status === 409) setError(t.errConflict);
    else if (res.status === 400) {
      setError(t.errInvalid);
      const prefix = `items.${sel}.`;
      setFieldErrors(new Set(res.errors.filter((e) => e.startsWith(prefix)).map((e) => e.slice(prefix.length))));
    } else setError(t.errSave);
  }
  if (loadState === "loading") return jsx("div", { "aria-hidden": "true", className: "h-64 rounded-card border border-subtle bg-cream-card" });
  if (loadState !== "ready") return jsx(Alert, { children: loadState === "not-configured" ? t.errNotConfigured : t.errLoad });
  const savedCurrent = current ? saved.find((h) => h.id === current.id) : void 0;
  const bad = (f) => fieldErrors.has(f);
  const previewHead = current ? {
    id: current.id,
    name: current.name || "Naam",
    positions: current.positions.length ? current.positions : [{ af: "Posisie", en: "Position" }],
    photo: current.photo ?? { src: "", alt: "" },
    order: 0
  } : null;
  return jsxs("div", { className: "grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]", children: [
    jsxs("section", { "aria-labelledby": "hl-h", className: "min-w-0", children: [
      jsxs("div", { className: "mb-2 flex flex-wrap items-center justify-between gap-3", children: [
        jsxs("h2", { id: "hl-h", className: "font-serif text-[26px] font-medium", children: [
          t.hdHeading,
          " ",
          jsxs("span", { className: "text-slate-muted", children: [
            "(",
            items.length,
            ")"
          ] })
        ] }),
        jsx("button", { type: "button", onClick: addNew, className: buttonAdd, children: t.hdAdd })
      ] }),
      jsx("p", { className: "mb-4 text-[14px] text-slate-muted", children: t.hdHelp }),
      jsx("ul", { className: "grid grid-cols-[repeat(auto-fill,minmax(min(130px,100%),1fr))] gap-3", children: items.map((h, i) => jsx("li", { children: jsxs(
        "button",
        {
          type: "button",
          onClick: () => select(i),
          "aria-label": fill(t.hdEditAria, { name: h.name || t.hdNewName }),
          "aria-current": i === sel ? "true" : void 0,
          className: `w-full overflow-hidden rounded-xl bg-cream-card text-left ${i === sel ? "border-2 border-navy" : "border border-subtle"} ${h.visible && h.photo ? "" : "opacity-60"}`,
          children: [
            jsx(
              "span",
              {
                className: "block aspect-[4/5] w-full",
                style: { backgroundImage: "repeating-linear-gradient(45deg, var(--color-tan) 0 10px, var(--color-tan-border) 10px 20px)" },
                children: h.photo && jsx(Thumb, { src: h.photo.src, alt: "", className: "h-full w-full object-cover object-top" })
              }
            ),
            jsxs("span", { className: "block p-2.5", children: [
              jsx("span", { className: "block truncate text-[13.5px] font-bold text-ink", children: h.name || t.hdNewName }),
              jsx("span", { className: "block truncate text-[12px] text-slate", children: h.positions[0]?.af || "\u2014" }),
              !(h.visible && h.photo) && jsx("span", { className: "mt-1 inline-block rounded-pill bg-tan px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[.06em] text-slate", children: t.hdHidden })
            ] })
          ]
        }
      ) }, h.id)) })
    ] }),
    current && previewHead && jsxs("section", { "aria-labelledby": "pe-h", className: cardClass, children: [
      jsxs("div", { className: "mb-5 flex flex-wrap items-center justify-between gap-2", children: [
        jsx("h2", { id: "pe-h", className: "min-w-0 break-words font-serif text-[24px] font-medium", children: current.name ? fill(t.hdEdit, { name: current.name }) : t.hdNew }),
        jsxs("span", { className: "flex gap-1.5", children: [
          jsx(IconButton, { label: t.hdEarlier, disabled: sel === 0, onClick: () => move(-1), children: jsx(ArrowUp, {}) }),
          jsx(IconButton, { label: t.hdLater, disabled: sel === items.length - 1, onClick: () => move(1), children: jsx(ArrowDown, {}) })
        ] })
      ] }),
      error && jsx("div", { className: "mb-4", children: jsx(Alert, { children: error }) }),
      jsxs("div", { className: "grid gap-6 sm:grid-cols-[200px_minmax(0,1fr)]", children: [
        jsxs("div", { children: [
          jsx("span", { className: labelClass, children: t.hdHeadshot }),
          jsxs(
            "div",
            {
              ref: frameRef,
              className: `relative aspect-[4/5] w-full max-w-[200px] touch-none select-none overflow-hidden rounded-xl ${pending ? "cursor-grab active:cursor-grabbing" : ""}`,
              style: { backgroundImage: "repeating-linear-gradient(45deg, var(--color-tan) 0 10px, var(--color-tan-border) 10px 20px)" },
              onPointerDown: onDragStart,
              onPointerMove: onDragMove,
              onPointerUp: onDragEnd,
              onPointerCancel: onDragEnd,
              children: [
                pending ? jsx(
                  "img",
                  {
                    ref: imgRef,
                    src: pending.url,
                    alt: "",
                    draggable: false,
                    onLoad: (e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }),
                    className: "absolute max-w-none",
                    style: geometry ? { width: `${geometry.widthPct}%`, height: `${geometry.heightPct}%`, left: `${geometry.leftPct}%`, top: `${geometry.topPct}%` } : { width: "100%", height: "100%", objectFit: "cover", left: 0, top: 0 }
                  }
                ) : current.photo ? jsx(Thumb, { src: current.photo.src, alt: fill(t.hdEditAria, { name: current.name }), className: "h-full w-full object-cover object-top" }) : jsx("span", { className: "flex h-full items-end justify-center pb-3 text-[12px] font-bold text-slate", children: t.hdNoPhoto }),
                jsx("span", { "aria-hidden": "true", className: "pointer-events-none absolute left-[22%] top-[10%] h-[48%] w-[56%] rounded-[50%] border-2 border-dashed border-white/90 shadow-[0_0_0_9999px_rgba(7,42,59,.18)]" })
              ]
            }
          ),
          pending ? jsxs("div", { className: "mt-3 grid gap-2", children: [
            jsx("p", { className: "text-[12px] text-slate-muted", children: t.hdDragHint }),
            jsx("label", { className: "text-[12.5px] font-bold text-navy", htmlFor: "hd-zoom", children: t.hdZoom }),
            jsx("input", { id: "hd-zoom", type: "range", min: 1, max: MAX_ZOOM, step: 0.05, value: zoom, onChange: (e) => setZoom(Number(e.target.value)), className: "min-h-11 w-full accent-navy" }),
            jsx("label", { className: "text-[12.5px] font-bold text-navy", htmlFor: "hd-pan-x", children: t.hdPanX }),
            jsx("input", { id: "hd-pan-x", type: "range", min: 0, max: 1, step: 0.01, value: pan.x, disabled: !geometry || geometry.roomX === 0, onChange: (e) => setPan((p) => ({ ...p, x: Number(e.target.value) })), className: "min-h-11 w-full accent-navy disabled:opacity-40" }),
            jsx("label", { className: "text-[12.5px] font-bold text-navy", htmlFor: "hd-pan-y", children: t.hdPanY }),
            jsx("input", { id: "hd-pan-y", type: "range", min: 0, max: 1, step: 0.01, value: pan.y, disabled: !geometry || geometry.roomY === 0, onChange: (e) => setPan((p) => ({ ...p, y: Number(e.target.value) })), className: "min-h-11 w-full accent-navy disabled:opacity-40" }),
            jsx("button", { type: "button", className: buttonPrimary, onClick: upload, disabled: busy, children: busy ? t.hdUploading : t.hdUsePhoto }),
            jsx("button", { type: "button", className: buttonSecondary, onClick: () => {
              readSeq.current += 1;
              setPending(null);
            }, disabled: busy, children: t.cancel })
          ] }) : jsxs("label", { className: `${buttonSecondary} mt-3 w-full max-w-[200px] cursor-pointer gap-2 focus-within:outline focus-within:outline-3 focus-within:outline-navy`, children: [
            t.hdReplace,
            jsx("input", { type: "file", accept: "image/jpeg,image/png", className: "sr-only", onChange: choose })
          ] }),
          jsx("p", { className: "mt-2 text-[12px] leading-relaxed text-slate-muted", children: t.hdPhotoHelp }),
          uploadError && jsx("div", { className: "mt-2", children: jsx(Alert, { children: uploadError }) })
        ] }),
        jsxs("div", { className: "grid content-start gap-4", children: [
          jsx(Field, { id: "hd-name", label: t.hdName, children: jsx(TextInput, { id: "hd-name", value: current.name, maxLength: 80, placeholder: headNamePlaceholder, onChange: (e) => patch((h) => ({ ...h, name: e.target.value })), invalid: bad("name") }) }),
          jsxs("div", { children: [
            jsx("span", { className: labelClass, children: t.hdPositions }),
            jsx("ul", { className: "grid gap-2", children: current.positions.map((p, i) => jsxs("li", { className: "flex items-center gap-2", children: [
              jsx(
                TextInput,
                {
                  "aria-label": `${fill(t.hdPosition, { n: i + 1 })} \xB7 ${t.afrikaans}`,
                  placeholder: t.afrikaans,
                  value: p.af,
                  maxLength: 80,
                  invalid: bad(`positions.${i}.af`),
                  onChange: (e) => patch((h) => ({ ...h, positions: h.positions.map((x, j) => j === i ? { ...x, af: e.target.value } : x) }))
                }
              ),
              jsx(
                TextInput,
                {
                  "aria-label": `${fill(t.hdPosition, { n: i + 1 })} \xB7 ${t.english}`,
                  placeholder: t.english,
                  value: p.en,
                  maxLength: 80,
                  invalid: bad(`positions.${i}.en`),
                  onChange: (e) => patch((h) => ({ ...h, positions: h.positions.map((x, j) => j === i ? { ...x, en: e.target.value } : x) }))
                }
              ),
              jsx(
                IconButton,
                {
                  label: fill(t.hdRemovePosition, { n: i + 1 }),
                  disabled: current.positions.length === 1,
                  onClick: () => patch((h) => ({ ...h, positions: h.positions.filter((_, j) => j !== i) })),
                  children: jsx(Cross, {})
                }
              )
            ] }, i)) }),
            current.positions.length < 6 && jsx(
              "button",
              {
                type: "button",
                className: "mt-2 min-h-11 text-[13.5px] font-bold text-navy underline",
                onClick: () => patch((h) => ({ ...h, positions: [...h.positions, { af: "", en: "" }] })),
                children: t.hdAddPosition
              }
            )
          ] }),
          jsxs("label", { className: "flex min-h-11 items-center gap-3 text-[14px] font-bold text-ink", children: [
            jsx(
              "input",
              {
                type: "checkbox",
                checked: current.visible,
                onChange: (e) => patch((h) => ({ ...h, visible: e.target.checked })),
                className: "h-5 w-5 accent-navy"
              }
            ),
            t.hdShow
          ] }),
          current.visible && !current.photo && jsx("p", { className: "text-[12.5px] text-slate-muted", children: t.hdNoPhotoHidden })
        ] })
      ] }),
      jsxs("div", { className: "mt-6 grid gap-6 border-t border-subtle pt-5 sm:grid-cols-[220px_minmax(0,1fr)]", children: [
        jsxs("div", { children: [
          jsx("span", { className: labelClass, children: t.hdPreview }),
          jsx("div", { className: "w-[220px]", inert: true, children: jsx(Card, { head: previewHead, lang: "af", cdn: "unavailable", sizer: !current.photo }) })
        ] }),
        jsxs("div", { className: "flex flex-col justify-end gap-3", children: [
          jsxs("p", { className: "text-[12.5px] text-slate-muted", "aria-live": "polite", children: [
            note,
            savedCurrent && savedCurrent.updatedBy !== "seed" ? ` \xB7 ${fill(t.lastChange, { by: savedCurrent.updatedBy, at: formatWhen(savedCurrent.updatedAt, lang) })}` : ""
          ] }),
          jsxs("div", { className: "flex flex-wrap gap-2", children: [
            confirming ? jsxs(Fragment, { children: [
              jsx("button", { type: "button", className: buttonDanger, onClick: removeCurrent, children: fill(t.hdYesRemove, { name: current.name || t.hdNewName }) }),
              jsx("button", { type: "button", className: buttonSecondary, onClick: () => setConfirming(false), children: t.cancel })
            ] }) : jsx("button", { type: "button", className: buttonDanger, onClick: () => setConfirming(true), children: t.hdRemove }),
            jsx("button", { type: "button", className: `${buttonPrimary} ml-auto`, onClick: publish, disabled: busy || !dirty, children: busy ? t.saving : t.publish })
          ] })
        ] })
      ] })
    ] })
  ] });
}
export {
  CmsHeads
};
