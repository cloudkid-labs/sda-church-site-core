/**
 * The headshot crop (C-70): a 4:5 frame over the photo, zoomed and panned by
 * the editor. Everything is in fractions, so the preview (percent of the
 * frame) and the canvas crop (pixels of the source) use the same numbers.
 *
 * `zoom` 1 = the photo just covers the frame; up to 3. `panX`/`panY` 0..1
 * place the frame within the room the zoom leaves: 0 = left/top edge,
 * 1 = right/bottom edge. Where there is no room on an axis, pan does nothing.
 */
export type CropInput = { naturalWidth: number; naturalHeight: number; zoom: number; panX: number; panY: number };

export type CropGeometry = {
  /** The image's box as a percent of the frame — for the preview. */
  widthPct: number;
  heightPct: number;
  leftPct: number;
  topPct: number;
  /** Room to pan on each axis, as a fraction of the image (0 = none). */
  roomX: number;
  roomY: number;
  /** The part of the source that lands in the frame, in source pixels. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
};

export const FRAME_ASPECT: number;
export const MAX_ZOOM: number;
export function cropGeometry(input: CropInput): CropGeometry;
export function panAfterDrag(
  geometry: CropGeometry, pan: { x: number; y: number }, dx: number, dy: number, frameWidth: number,
): { x: number; y: number };
