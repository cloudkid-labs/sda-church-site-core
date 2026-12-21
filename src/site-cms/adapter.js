import { jsx } from "react/jsx-runtime";
import { createContext, useContext } from "react";
import { cmsApi as defaultApi } from "./ui.js";
import { isCmsSlug } from "../cms.js";
const context = createContext(null);
function CmsEditorProvider({ adapter, children }) {
  return jsx(context.Provider, { value: {
    cmsApi: defaultApi,
    uploadMedia: (path, options) => fetch(path, options),
    validateSlug: isCmsSlug,
    previewStoragePrefix: "cms-preview:",
    previewHref: (slug) => "/members/preview/?slug=" + encodeURIComponent(slug),
    contactHref: "/connect/",
    staticPages: [],
    slugify: (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-$/, ""),
    eventLabel: (event) => event.day ?? event.date ?? "",
    WeekCard: () => null,
    renderHeadCard: () => null,
    timeRange: (start, end) => start + " \u2013 " + end,
    cdnImageUrl: (src) => src,
    headshotFallbackFor: (src) => src,
    headNamePlaceholder: "",
    canDeletePages: false,
    hasLoadErrorDialog: false,
    ...adapter
  }, children });
}
function useCmsEditor() {
  const adapter = useContext(context);
  if (!adapter) throw new Error("CMS editor must be rendered inside CmsEditorProvider");
  return adapter;
}
function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (token, key) => Object.hasOwn(values, key) ? String(values[key]) : token);
}
export {
  CmsEditorProvider,
  fill,
  useCmsEditor
};
