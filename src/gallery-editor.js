export function galleryText(input, max, fallback = null) {
  if (input === undefined) return fallback;
  if (!input || typeof input !== 'object') return null;
  const { af, en } = input;
  if (typeof af !== 'string' || typeof en !== 'string' || af.length > max || en.length > max) return null;
  return { af: af.trim(), en: en.trim() };
}

export function galleryPublishable({ title, date, cover, photos }) {
  if (!title?.af?.trim() || !title.en?.trim() || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day && photos.some(photo => photo.id === cover);
}
