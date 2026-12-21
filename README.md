# SDA church site core

`@cloudkid-labs/sda-church-site-core` is the versioned UX and content contract used by independent SDA church sites. It provides validated site configuration, navigation and section switches, a bilingual CMS page renderer, and safe CMS page validation. A church site keeps its own content, storage, accounts, domain, and Cloudflare resources.

## Install

The package is published to GitHub Packages. Configure npm for the organization scope and authenticate with a classic GitHub token that has `read:packages`:

```ini
# .npmrc
@cloudkid-labs:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Then install it in a site that already uses React:

```sh
npm install @cloudkid-labs/sda-church-site-core
```

The package requires React 18 or 19 as a peer dependency. Import `@cloudkid-labs/sda-church-site-core/styles.css` once in the site's global stylesheet. Core styles use the site's `--font-sans` and `--font-serif` tokens when available, with system and Georgia fallbacks.

## Site configuration

```js
import { defineChurchSite, enabledSections, navigationPages } from '@cloudkid-labs/sda-church-site-core';

export const site = defineChurchSite({
  id: 'sample-church',
  name: { af: 'SDA Voorbeeld', en: 'Sample SDA Church' },
  locales: ['af', 'en'],
  defaultLocale: 'af',
  theme: { primary: '#17334d', accent: '#dd7b33' },
  location: {
    address: { af: 'Kerkstraat 1, Dorp', en: '1 Church Street, Town' },
    lat: -33.9,
    lng: 18.6,
    directionsUrl: 'https://maps.google.com/?q=sample+church',
    markerUrl: '/map-marker.svg',
  },
  serviceTimes: [{ name: { af: 'Erediens', en: 'Divine service' }, start: '11:00', end: '12:00' }],
  pages: [
    { slug: '', home: true, navigation: false },
    { slug: 'about', title: { af: 'Oor ons', en: 'About' } },
  ],
  sections: [
    { id: 'service-times', type: 'infoCard', enabled: true },
    { id: 'youth', type: 'cardGrid', enabled: false },
  ],
});

const nav = navigationPages(site);
const homeSections = enabledSections(site);
```

Pages and sections are data. Each site can enable or omit routes and CMS blocks without forking the shared renderer. `CmsPage` renders the supported block types, including a `map` block that uses the site's location, service times, and theme. Its `ChurchMap` component uses Leaflet and OpenStreetMap with the required tile attribution. A site can keep church-specific blocks in its own application and render them alongside the core components.

## Newsletter signup

When `site.newsletter.enabled` is true, `CmsPage` automatically renders the shared `NewsletterSignup` on the home page, and the form appears only when its configured endpoint reports that signup is available. Custom React layouts can render `NewsletterSignup` directly. Each site owns the POST endpoint, mailing provider, secrets, consent language, and privacy policy URL. The endpoint contract is: GET returns `{ enabled: boolean }`; POST accepts `{ email, consent, token }`. Configure the public Turnstile site key and verify its token in the site's Worker before adding a contact.

```js
const site = defineChurchSite({
  // ...
  newsletter: {
    enabled: true,
    endpoint: '/api/newsletter',
    turnstileSiteKey: 'public-site-key',
    privacyHref: '/privacy/',
    copy: {
      title: { af: 'Bly op hoogte', en: 'Stay in touch' },
      description: { af: 'Ontvang nuus van die kerk.', en: 'Receive church news.' },
      consent: { af: 'Ek stem in om nuusbriewe te ontvang.', en: 'I agree to receive newsletters.' },
    },
  },
});
```

Other labels can be overridden through copy using the keys email, privacy, submit, sending, success, error, and captcha. Missing labels use the component's Afrikaans and English defaults. The form stacks its email field and button on narrow screens. Without an enabled backend or Turnstile configuration, it stays hidden. A custom layout can import and render it directly: `<NewsletterSignup site={site} />`.

## Member avatars

`MemberAvatar` from `@cloudkid-labs/sda-church-site-core/react` shows a member's
round picture: an explicit `photo` (a site upload or headshot) wins, else the
`picture` a Google profile supplies, else their initials. The site resolves and
stores the URLs; the component only decides which one a browser sees.

## Visibility configuration

Set optional boolean keys in `site.visibility` to hide individual visual elements. Missing keys remain visible. Keys are dotted paths; `false` hides that element and its descendants, while child keys let a site hide one field or card without hiding its section.

```js
visibility: {
  'navigation.brand': false,
  'page.home.title': false,
  'page.home.block.church-map': false,
  'page.about.block.faq.item.0.answer': false,
}
```

The core renderer recognizes page fields, blocks, block fields, card and FAQ items, links, and visit-map details. Use the exported `isVisible(site, key)` helper for site-specific components. Visibility config is build-time and requires a deployment to change. An OpenStreetMap map keeps its attribution control visible whenever the map itself is shown.

## Language state

Wrap the site app in `ChurchLocaleProvider` to share the selected locale between page roots. It renders `defaultLocale` first for server/client consistency, then restores the visitor's saved locale and keeps the document's `lang` attribute in sync. `ChurchLanguageSwitcher` renders buttons for the configured locales and follows `visibility['language.switcher']`; site-specific controls can use `useChurchLocale()` to keep their own design. Pass `storageKey` to preserve an existing site's preference key.

## CMS contract

`validateCmsPage` validates the shared public page shape and safe links before a site's own Worker persists it. The core package does not choose storage, authentication, mail routing, or hosting. Each church owns that backend and its CMS data. Use Cloudflare Access or an equivalent authenticated boundary for CMS write endpoints.

### CMS editing utilities

- `/cms-audit-diff` compares church event, department head and page changes and tracks actual moves. `mergeMoves` coalesces compatible display entries without altering the audit log. Keep tenant audit storage and localised display in the site.
- `/cms-reorder` exports `moveItem` for immutable editor reordering; an invalid move returns the same list. Apply any site-specific re-indexing or save behaviour in the caller.
- `/image-metadata` exports byte-based image sniffing, dimensions, and metadata stripping for JPEG, PNG and WebP. Keep upload size limits, authorisation, transformation setup and storage in the site.

## Photo galleries

For photo galleries, import `PagedGalleryGrid`, `GalleryAlbumGrid`, or `GalleryGrid` from
`@cloudkid-labs/sda-church-site-core/gallery` and load
`@cloudkid-labs/sda-church-site-core/gallery.css`. The components take localized
labels and display URLs. The church site owns the gallery routes, publishing
workflow, and media storage.

Use `PagedGalleryGrid` on the homepage with newest-first `galleries`,
the `archiveHref`, and localized `browse`, `empty`, `loadMore`, and
`allGalleries` labels. It shows three albums initially, adds three per click,
and links to the archive even without JavaScript. Use `GalleryAlbumGrid` for
the unpaginated archive. If a Worker re-renders a section in a separate React
root, supply a stable `id` to both renders.

A site can expose galleries as a homepage section through the same section and
visibility config as every other block:

```js
const site = defineChurchSite({
  // ...
  sections: [
    { id: 'photo-galleries', type: 'gallery', page: 'home', enabled: true },
  ],
  visibility: {
    'home.photo-galleries': true, // false hides the section
  },
});
```

`enabledSections(site)` and `isVisible(site, key)` are the only switches. Render
the section only when at least one gallery is published, so an empty list leaves
no heading or link behind. Omitting the section, or disabling it, is the
back-compatible default: existing sites gain no new UI.

### Short MP4 clips

Import `GalleryVideoGrid` from `@cloudkid-labs/sda-church-site-core/gallery`
to render a gallery’s permitted clips with native controls, no autoplay, optional
poster images and localised captions. In admin pages, `GalleryEditorMediaLayout`
orders the date, existing editing actions, uploader and media list. It never
changes save, publish or deletion behaviour.

The Worker-only `@cloudkid-labs/sda-church-site-core/gallery-video` export reads
bounded uploads, validates MP4 input, transforms through a configured Cloudflare
Media binding, and serves an already-authorised object with byte-range support.
A clip is limited to 25 MiB and 180 seconds, with up to 12 clips per gallery.
Use `storeOptimizedGalleryVideo` to transform up to three 60-second parts, in
order, into private R2. Roll back partially stored parts if any step fails.
Cloudflare downscales each part to fit 960×540 without enlarging smaller clips.
Do not transform on every view. For `GalleryVideoGrid`, `src` points at the first
part and `parts` contains only subsequent part URLs. Supply a localised `part`
label when a clip can span multiple players.

The calling site owns authenticated editor routes, R2 keys and cleanup, record
revisions and publish rules. Authenticate before reading any upload or draft and
verify a clip is still referenced by the published record on **every** public
request, including byte ranges. Use same-origin media URLs; add
`media-src 'self'` if the site's Content Security Policy would otherwise block them.
Do not place draft uploads or renditions in a publicly readable bucket or CDN cache.

### Gallery record and publishing rules

Use the storage-neutral `/gallery-record` subpath to plan editor mutations,
validate drafts, compare publication summaries, and check media membership.
`planGalleryMutation(slug, loaded?.record, method, body)` emits a new record
and matching audit action, or the existing error outcome and status. Pass an
optional local draft date validator as the fifth argument if that site's rules
differ from the shared CMS date validator. Do not call until after the site's
authentication, origin, request-method and slug checks, and **always** persist
the result using the same loaded conditional-write token/ETag. Delete is a
tombstone write, never an unconditional storage delete. Only clean up media
after the conditional write; a failed commit cannot retire live assets.

Photo uploads may retry within a generation using `galleryIsSameGeneration`;
video uploads require the exact revision as well (`galleryUploadIsCurrent`).
Use `appendGalleryPhoto`/`appendGalleryVideo` just before a conditional write.
The site still owns transforms, retries, timeout reconciliation, media keys,
and cleanup; `retiredGalleryVideos` reports references to be considered after
a successful write. Check `galleryContainsPhoto`/`galleryContainsVideo`
against the published snapshot for every public request, including HEAD and
byte ranges, or against the authenticated draft for editor previews. A video
without a part count is a legacy single-part clip. Media must stay private
until the site has checked the appropriate record.

## Releases and downstream updates

Publish a GitHub Release tagged to match `package.json` (for example, `v1.0.0`). The release workflow publishes that version to GitHub Packages. Keep `1.x` releases backward compatible. Patch and minor releases can be auto-merged by consuming sites after their required build checks pass; major releases remain review PRs. Each church repo updates and deploys independently.

New sites can start from [`sda-church-site-template`](https://github.com/cloudkid-labs/sda-church-site-template). Set a `GH_PACKAGES_READ_TOKEN` Dependabot secret in each consumer repository so it can check for package updates.

Gallery editors can import `galleryPublishable` and `galleryText` from
`@cloudkid-labs/sda-church-site-core/gallery-editor` without React. A gallery
needs both titles, a valid date, and a cover from its photos; captions and alt
text are optional. Use `GalleryFeedback` from `/gallery` with `/gallery.css` to
show localized save/publish status or errors without blocking the editor.

## Board Mail notifications

Use `renderBeigeBoardNotification(site, enquiry)` from `/board-notification` for the beige hosted-image layout. Supply site-owned screen guide paths in `site.screenshots` (or omit for no guide). This changes no delivery, credentials, consent policy, reply addresses or session handling. The existing `renderBoardNotification` remains available for the original renderer and its inline-image options.

Use `@cloudkid-labs/sda-church-site-core/board-notification` to render an English
website-enquiry notification in HTML and plain text. It leaves the visitor's
message in its original language. Supply the church's own HTTPS origin, sign-in
route and optional screenshots. The renderer has no mail provider, recipient
list, credentials or storage dependencies.

Pass the content IDs that your transport actually attaches via
`inlineContentIds`. If your provider cannot set a MIME Content-ID, set
`showHostedImages` to display the church's hosted screenshots in the HTML.
The direct screenshot links are always included in both formats.

## Church members-area CMS editors

Use `@cloudkid-labs/sda-church-site-core/site-cms` on the Worker first, keeping
each site's existing session gate, R2 bindings, migrations, revisions and audit
stamping. The existing simpler `/cms` Template page schema is unchanged.

```ts
const validators = createSiteCmsValidators({
  reservedSlugs: RESERVED_SLUGS,
  allowDefaultLang: isTygerberg,
});
export const { validatePage, isValidSlug, isSafeHref } = validators;
export { validateEvent, validateEvents, validateHeads, isIsoDate, LIMITS, BLOCK_TYPES, SLUG_RE };
```

In that example, import the factory and named validators/constants from
`/site-cms`. Keep `RESERVED_SLUGS` and `STATIC_PAGE_SLUGS` in the site. The shared
validator does not link a page, write to R2 or authorize requests; that remains
in the existing Worker. Adopting validation should be tested against the
site's existing CMS validation, migration, and publication fixtures before the
editor swap. On Tygerberg use `allowDefaultLang: true`; Struisbaai leaves it
false, preserving its previous handling of that field.

Next wrap the three existing member-page editor call sites with one
`CmsEditorProvider` from `/site-cms-editors`. Replace the local editor bodies
with imports or re-exports of `CmsEvents`, `CmsHeads` and `CmsPages`.
Keep `onOpenPage` and `initialSlug` at their existing call sites, and
re-export `PREVIEW_STORAGE_PREFIX` from the local Pages wrapper (the separate
preview page already imports it). For each site pass:

- `lang` and `copy: cmsCopy[lang]` from its existing language provider.
- `cmsApi` from the existing local UI helper, to preserve the JSON contract
  and the existing `/api/cms/events` and `/api/cms/pages` URLs. Omit
  `uploadMedia` to retain same-origin `fetch` for the existing photo endpoint.
- `slugify`, `timeRange`, `eventLabel`, and `WeekCard` from existing local
  helpers. Pass `staticPages` built from local `STATIC_PAGE_SLUGS` and its
  current bilingual link labels. The event flow still waits for a draft linked
  page to be published before a dependent event is made live.
- `cdnImageUrl`, `headshotFallbackFor`, and `renderHeadCard: Card` from the
  existing site's imports. Set `headNamePlaceholder` to the site's current
  copy. Preview routes and the `cms-preview:` key prefix have compatible
  defaults; supply `previewHref` and `previewStoragePrefix` if overridden locally.
- Tygerberg uses `canDeletePages: true` and `hasLoadErrorDialog: true`;
  Struisbaai leaves both off. The UI flags never grant Worker permissions.

The editor markup retains the church sites' existing Tailwind classes and
tokens. Register the package source in each site's `src/styles/global.css`
next to its Tailwind imports so production builds keep editor-specific styles:

```css
@source '../../node_modules/@cloudkid-labs/sda-church-site-core/src/site-cms';
```

Do not replace nearby settings, recent changes, gallery, or board mail
components when migrating the three editors.
