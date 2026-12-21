import { jsx, jsxs } from "react/jsx-runtime";
const inputClass = "w-full min-h-11 rounded-xl border border-strong bg-white px-3.5 text-[15px] text-ink focus:border-navy focus:outline-none focus:ring-[3px] focus:ring-navy/15 aria-[invalid=true]:border-[#b3261e]";
const labelClass = "mb-1.5 block text-[13px] font-bold text-navy";
const cardClass = "min-w-0 rounded-card-lg border border-subtle bg-cream-card p-5 shadow-card sm:p-7";
const buttonPrimary = "inline-flex min-h-11 items-center justify-center rounded-pill bg-navy px-[22px] text-[14px] font-bold text-white hover:bg-ink disabled:opacity-60";
const buttonSecondary = "inline-flex min-h-11 items-center justify-center rounded-pill border-[1.5px] border-navy px-[18px] text-[14px] font-bold text-navy hover:bg-navy/5 disabled:opacity-60";
const buttonDanger = "inline-flex min-h-11 items-center justify-center rounded-pill border-[1.5px] border-[#9a4f0f] px-[18px] text-[14px] font-bold text-[#9a4f0f] hover:bg-[#9a4f0f]/5";
const buttonAdd = "inline-flex min-h-11 items-center justify-center rounded-pill bg-orange px-[18px] text-[14px] font-bold text-ink hover:bg-orange-hover";
function IconButton({ label, children, ...rest }) {
  return jsx(
    "button",
    {
      type: "button",
      "aria-label": label,
      className: "inline-flex h-11 w-11 flex-none items-center justify-center rounded-full border border-ink/20 bg-white text-navy hover:border-navy disabled:opacity-40",
      ...rest,
      children
    }
  );
}
const icon = (d) => jsx("svg", { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: jsx("path", { d }) });
const ArrowUp = () => icon("M12 19V5M5 12l7-7 7 7");
const ArrowDown = () => icon("M12 5v14M19 12l-7 7-7-7");
const Cross = () => icon("M18 6 6 18M6 6l12 12");
function Field({ id, label, hint, children }) {
  return jsxs("div", { className: "min-w-0", children: [
    jsx("label", { className: labelClass, htmlFor: id, children: label }),
    children,
    hint && jsx("p", { className: "mt-1.5 text-[12.5px] text-slate-muted", children: hint })
  ] });
}
function TextInput({ invalid, ...rest }) {
  return jsx("input", { type: "text", className: inputClass, "aria-invalid": invalid || void 0, ...rest });
}
function StatusBadge({ live, liveLabel, draftLabel }) {
  return jsx(
    "span",
    {
      className: `flex-none rounded-pill px-2.5 py-1 text-[11px] font-bold uppercase tracking-[.06em] ${live ? "bg-blue-pale text-navy" : "bg-tan text-slate"}`,
      children: live ? liveLabel : draftLabel
    }
  );
}
function Alert({ children }) {
  return jsx("p", { role: "alert", className: "rounded-card border border-[#b3261e]/30 bg-[#b3261e]/5 px-4 py-3 text-[14px] text-ink", children });
}
async function cmsApi(method, path, body) {
  try {
    const res = await fetch(path, {
      method,
      cache: "no-store",
      headers: { Accept: "application/json", ...body !== void 0 ? { "Content-Type": "application/json" } : {} },
      body: body !== void 0 ? JSON.stringify(body) : void 0
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) return { ok: true, data };
    return {
      ok: false,
      status: res.status,
      outcome: typeof data.outcome === "string" ? data.outcome : "error",
      errors: Array.isArray(data.errors) ? data.errors : []
    };
  } catch {
    return { ok: false, status: 0, outcome: "network", errors: [] };
  }
}
function formatWhen(iso, lang) {
  try {
    return new Date(iso).toLocaleString(lang === "af" ? "af-ZA" : "en-ZA", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}
function newId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}
export {
  Alert,
  ArrowDown,
  ArrowUp,
  Cross,
  Field,
  IconButton,
  StatusBadge,
  TextInput,
  buttonAdd,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  cmsApi,
  formatWhen,
  inputClass,
  labelClass,
  newId
};
