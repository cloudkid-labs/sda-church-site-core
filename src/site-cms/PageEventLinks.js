import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from "react";
import { useCmsEditor, fill } from "./adapter.js";
import { Alert, buttonSecondary, inputClass, StatusBadge, TextInput } from "./ui.js";
const strip = (items) => items.map(({ updatedBy: _b, updatedAt: _a, ...rest }) => rest);
const nameOf = (e) => e.name.af || e.name.en || e.id;
function PageEventLinks({ slug, pageLive, onLinkedChange }) {
  const { lang, copy: t, cmsApi } = useCmsEditor();
  const [events, setEvents] = useState(null);
  const [rev, setRev] = useState(0);
  const [pick, setPick] = useState("");
  const [labelAf, setLabelAf] = useState("Sien meer");
  const [labelEn, setLabelEn] = useState("See more");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    const res = await cmsApi("GET", "/api/cms/events");
    if (!res.ok) return setError(t.errLoad);
    setEvents(res.data.items);
    setRev(res.data.rev);
  }, [t]);
  useEffect(() => {
    setPick("");
    setNote("");
    setError("");
    void load();
  }, [slug]);
  const linked = (events ?? []).filter((e) => e.link?.pageSlug === slug);
  const others = (events ?? []).filter((e) => e.link?.pageSlug !== slug);
  const chosen = others.find((e) => e.id === pick) ?? null;
  const blocked = Boolean(chosen && chosen.status === "live" && !pageLive);
  const liveLinks = linked.filter((e) => e.status === "live").length;
  useEffect(() => {
    onLinkedChange?.(liveLinks);
  }, [liveLinks, onLinkedChange]);
  async function write(next, done) {
    setBusy(true);
    setError("");
    const res = await cmsApi("PUT", "/api/cms/events", { rev, items: next });
    setBusy(false);
    if (res.ok) {
      setEvents(res.data.items);
      setRev(res.data.rev);
      setPick("");
      setNote(done);
      return;
    }
    if (res.status === 409) {
      setError(t.errConflict);
      await load();
    } else setError(res.status === 400 ? t.plErrDeadLink : t.errSave);
  }
  function link() {
    if (!events || !chosen || blocked) return;
    const label = { af: labelAf.trim() || "Sien meer", en: labelEn.trim() || "See more" };
    const next = strip(events).map((e) => e.id === chosen.id ? { ...e, link: { pageSlug: slug, label } } : e);
    void write(next, fill(t.plLinked, { name: nameOf(chosen) }));
  }
  function unlink(id) {
    if (!events) return;
    const target = events.find((e) => e.id === id);
    const next = strip(events).map((e) => {
      if (e.id !== id) return e;
      const { link: _l, ...rest } = e;
      return rest;
    });
    void write(next, fill(t.plUnlinked, { name: target ? nameOf(target) : id }));
  }
  return jsxs("fieldset", { className: "mb-6 grid min-w-0 gap-3 rounded-xl border border-subtle p-4", children: [
    jsx("legend", { className: "px-1 text-[12px] font-bold uppercase tracking-[.1em] text-slate-muted", children: t.plHeading }),
    error && jsx(Alert, { children: error }),
    events === null ? null : jsxs(Fragment, { children: [
      linked.length === 0 ? jsx("p", { className: "text-[13.5px] text-slate-muted", children: t.plNone }) : jsx("ul", { className: "grid gap-2", children: linked.map((e) => jsxs("li", { className: "flex min-w-0 flex-wrap items-center gap-2 rounded-[10px] bg-white px-3 py-2 text-[14px]", children: [
        jsxs("span", { className: "min-w-0 flex-1 truncate", children: [
          nameOf(e),
          " ",
          jsxs("span", { className: "text-slate-muted", children: [
            "\xB7 \u201C",
            e.link?.label[lang],
            "\u201D"
          ] })
        ] }),
        jsx(StatusBadge, { live: e.status === "live", liveLabel: t.live, draftLabel: t.draft }),
        jsx("button", { type: "button", className: "min-h-11 px-2 text-[13px] font-bold text-navy underline", disabled: busy, onClick: () => unlink(e.id), children: t.plUnlink })
      ] }, e.id)) }),
      others.length > 0 && jsxs("div", { className: "grid gap-3 border-t border-subtle pt-3", children: [
        jsxs("label", { className: "grid gap-1.5 text-[13px] font-bold text-navy", htmlFor: "pl-pick", children: [
          t.plAdd,
          jsxs("select", { id: "pl-pick", className: inputClass, value: pick, onChange: (e) => setPick(e.target.value), children: [
            jsx("option", { value: "", children: t.plChoose }),
            others.map((e) => jsxs("option", { value: e.id, children: [
              nameOf(e),
              e.status === "draft" ? ` (${t.draft.toLowerCase()})` : "",
              e.link ? ` \u2014 ${fill(t.plReplaces, { slug: e.link.pageSlug })}` : ""
            ] }, e.id))
          ] })
        ] }),
        chosen && jsxs("div", { className: "grid gap-3 sm:grid-cols-2", children: [
          jsxs("label", { className: "grid gap-1.5 text-[13px] font-bold text-navy", htmlFor: "pl-laf", children: [
            t.evLinkLabel,
            " \xB7 AF",
            jsx(TextInput, { id: "pl-laf", value: labelAf, maxLength: 40, onChange: (e) => setLabelAf(e.target.value) })
          ] }),
          jsxs("label", { className: "grid gap-1.5 text-[13px] font-bold text-navy", htmlFor: "pl-len", children: [
            t.evLinkLabel,
            " \xB7 EN",
            jsx(TextInput, { id: "pl-len", value: labelEn, maxLength: 40, onChange: (e) => setLabelEn(e.target.value) })
          ] })
        ] }),
        blocked && jsx("p", { className: "rounded-[10px] bg-tan px-3.5 py-2.5 text-[13px] text-slate", children: t.plPublishFirst }),
        jsx("div", { children: jsx("button", { type: "button", className: buttonSecondary, disabled: !chosen || blocked || busy, onClick: link, children: t.plLink }) })
      ] }),
      jsx("p", { "aria-live": "polite", className: "text-[12.5px] text-slate-muted", children: note })
    ] })
  ] });
}
export {
  PageEventLinks
};
