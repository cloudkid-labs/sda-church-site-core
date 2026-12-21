import { readFileSync } from 'node:fs';

// One-time patch preparation for gallery.ts in the three independent SDA consumers.
// Usage: node migrate-gallery-record.mjs <struisbaai|tygerberg|template> <path-to-gallery.ts>
// This prints a new source file, never writes. Inspect the diff before adopting it.
function migrateGallery(input, site) {
  if (!['struisbaai', 'tygerberg', 'template'].includes(site)) throw new Error('Unsupported site: '+site);
  let s=input;
  function one(match, replacement) {
    const matches = typeof match === 'string' ? s.split(match).length - 1 : [...s.matchAll(new RegExp(match.source, match.flags.replace('g','')+'g'))].length;
    if (matches !== 1) throw Error('Replace wanted exactly one match for '+match+', found '+matches);
    s = s.replace(match, replacement);
  }
  const importLine="import { galleryText } from '@cloudkid-labs/sda-church-site-core/gallery-editor';";
  one(importLine, [
    "import {",
    "  MAX_GALLERY_PHOTOS, appendGalleryPhoto, appendGalleryVideo, compareGallerySummaries,",
    "  galleryContainsPhoto, galleryContainsVideo, galleryIsSameGeneration, galleryPublicationSummary,",
    "  galleryUploadIsCurrent, planGalleryMutation, retiredGalleryVideos,",
    "} from '@cloudkid-labs/sda-church-site-core/gallery-record';",
  ].join('\n'));
  if (site !== 'template') one("import { isValidSlug, isIsoDate }", "import { isValidSlug }");
  one("emptyGalleryText, galleryPhotoUrl, galleryPublishable,", "emptyGalleryText, galleryPhotoUrl,");
  one(/type DraftVideo, type DraftPhoto, type GalleryDraft, type GalleryRecord, type GallerySummary,/,
    "type DraftVideo, type GalleryRecord, type GallerySummary,");
  if (!s.includes(': DraftVideo)')) one('type DraftVideo, type GalleryRecord', 'type GalleryRecord');
  one("const live = 'deleted' in record ? null : record.published;", "const live = galleryPublicationSummary(record);");
  one("JSON.stringify({ title: live.title, date: live.date, cover: live.cover })", "JSON.stringify(live)");
  one(".sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));", ".sort(compareGallerySummaries);");
  one(/function parseDraft\([\s\S]*?\n}\n\n/, "");
  one("isLive(value) && value.record.generation === current.generation;", "isLive(value) && galleryIsSameGeneration(value.record, current);");
  one("latest.record.draft.photos.some(photo => photo.id === id)", "galleryContainsPhoto(latest.record.draft, id)");
  one("record.draft.photos.some(item => item.id === id)", "galleryContainsPhoto(record.draft, id)");
  s=s.replaceAll("draft.photos.length >= 200", "draft.photos.length >= MAX_GALLERY_PHOTOS");
  one("const draft = { ...record.draft, photos: [...record.draft.photos, photo], cover: record.draft.cover || id };\n      const next = { ...record, rev: record.rev + 1, draft };", "const next = appendGalleryPhoto(record, photo);");
  if (site === 'template') {
    one("isLive(latest) && latest.record.rev === current.rev && latest.record.generation === current.generation", "isLive(latest) && galleryUploadIsCurrent(latest.record, current)");
    one(/const draft = \{\n        \.\.\.current\.draft,\n        videos: \[\.\.\.\(current\.draft\.videos \?\? \[\]\), \{ id, parts: result\.parts, caption: emptyGalleryText\(\) \}\],\n      \};\n      const next = \{ \.\.\.current, rev: current\.rev \+ 1, draft \};/,
      "const next = appendGalleryVideo(current, { id, parts: result.parts, caption: emptyGalleryText() });");
  } else {
    one("!isLive(latest) || latest.record.rev !== current.rev || latest.record.generation !== current.generation", "!isLive(latest) || !galleryUploadIsCurrent(latest.record, current)");
    one(/const draft = \{\n    \.\.\.current\.draft,\n    videos: \[\.\.\.\(current\.draft\.videos \?\? \[\]\), \{ id, (?:parts, caption: emptyGalleryText\(\)|caption: emptyGalleryText\(\), parts) \}\],\n  \};\n  const next = \{ \.\.\.current, rev: current\.rev \+ 1, draft \};/,
      "const next = appendGalleryVideo(current, { id, parts, caption: emptyGalleryText() });");
  }
  one(/  if \(input\.body\.rev[\s\S]*?(?=    await audit\(bucket, \{ by, action: 'gallery\.delete')/, [
    "  const plan = planGalleryMutation(slug, current?.record, request.method, input.body"+(site === 'template' ? ", isIsoDate" : "")+");",
    "  if (!plan.ok) return json({ ok: false, outcome: plan.outcome }, plan.status);",
    "  if (plan.action === 'gallery.delete') {",
    "    if (!live) return notFound();",
    "    // R2 has no conditional delete. CAS away the content before touching its photos.",
    "    if (!await writeRecord(bucket, plan.record, current)) return conflict();",
    "",
  ].join('\n'));
  one(/  let next: LiveRecord;\n[\s\S]*?  const written = await writeRecord\(bucket, next, current\);/,
    "  const next = plan.record;\n  const written = await writeRecord(bucket, next, current);");
  if (site === 'struisbaai') {
    one(/    const referenced = new Set[\s\S]*?flatMap\(clip => galleryVideoKeys\(live, clip\)\)\)\];/,
      "    const retired = [...new Set(retiredGalleryVideos(live, next).flatMap(clip => galleryVideoKeys(live, clip)))];");
  } else {
    one(/    const referenced = new Set[\s\S]*?\.filter\(id => !referenced\.has\(id\)\);/,
      "    const retired = [...new Set(retiredGalleryVideos(live, next).map(clip => clip.id))];");
  }
  one(/  const action = request\.method === 'PUT'\n    \? \(live \? 'gallery.save' : 'gallery.create'\)\n    : \(next\.published \? 'gallery.publish' : 'gallery.unpublish'\);[\n]  await audit\(bucket, \{ by, action, target:/,
    "  await audit(bucket, { by, action: plan.action, target:");
  one("!gallery?.published?.photos.some(photo => photo.id === id)", "!gallery || !galleryContainsPhoto(gallery.published, id)");
  one("!gallery?.draft.photos.some(photo => photo.id === id)", "!gallery || !galleryContainsPhoto(gallery.draft, id)");
  if (site === 'struisbaai') {
    one(/  const clip = gallery\?\.published\?\.videos\?\.find\(item => item\.id === id\);\n  if \(!gallery \|\| !clip \|\| part > \(clip\.parts \?\? 1\)\) \{/,
      "  if (!gallery || !galleryContainsVideo(gallery.published, id, part)) {");
    one(/  const clip = gallery\?\.draft\.videos\?\.find\(item => item\.id === id\);\n  if \(!gallery \|\| !clip \|\| part > \(clip\.parts \?\? 1\)\) \{/,
      "  if (!gallery || !id || !galleryContainsVideo(gallery.draft, id, part)) {");
    one("galleryVideoKey(gallery, clip.id, part)", "galleryVideoKey(gallery, id, part)");
  } else if (site === 'tygerberg') {
    one(/  const clip = gallery\?\.published\?\.videos\?\.find\(video => video\.id === id\);\n  if \(!gallery \|\| !clip \|\| part > galleryVideoPartCount\(clip\)\) \{/,
      "  if (!gallery || !galleryContainsVideo(gallery.published, id, part, galleryVideoPartCount)) {");
    one(/  const clip = gallery\?\.draft\.videos\?\.find\(video => video\.id === id\);\n  if \(!gallery \|\| !id \|\| !clip \|\| part === null \|\| part > galleryVideoPartCount\(clip\)\) \{/,
      "  if (!gallery || !id || part === null || !galleryContainsVideo(gallery.draft, id, part, galleryVideoPartCount)) {");
  } else {
    one(/  const video = gallery\?\.published\?\.videos\?\.find\([^\n]*\);\n  if \(!gallery \|\| !video \|\| part > \(video\.parts \?\? 1\)\) \{/,
      "  if (!gallery || !galleryContainsVideo(gallery.published, id, part)) {");
    one(/  const video = gallery\?\.draft\.videos\?\.find\([^\n]*\);\n  if \(!gallery \|\| !id \|\| !video \|\| !Number\.isInteger\(part\) \|\| part < 1 \|\| part > \(video\.parts \?\? 1\)\) \{/,
      "  if (!gallery || !id || !galleryContainsVideo(gallery.draft, id, part)) {");
  }
  return s;
}

const [site, path] = process.argv.slice(2);
if (!path) throw new Error('Usage: node migrate-gallery-record.mjs <site> <path-to-gallery.ts>');
process.stdout.write(migrateGallery(readFileSync(path, 'utf8'), site));
