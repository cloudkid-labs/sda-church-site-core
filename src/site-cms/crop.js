const FRAME_ASPECT = 4 / 5;
const MAX_ZOOM = 3;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function cropGeometry({ naturalWidth: w, naturalHeight: h, zoom, panX, panY }) {
  const z = clamp(zoom, 1, MAX_ZOOM);
  const r = w / h / FRAME_ASPECT;
  const widthPct = (r >= 1 ? r : 1) * z * 100;
  const heightPct = (r >= 1 ? 1 : 1 / r) * z * 100;
  const halfX = 50 / widthPct;
  const halfY = 50 / heightPct;
  const roomX = Math.max(0, 1 - 2 * halfX);
  const roomY = Math.max(0, 1 - 2 * halfY);
  const cx = halfX + clamp(panX, 0, 1) * roomX;
  const cy = halfY + clamp(panY, 0, 1) * roomY;
  return {
    widthPct,
    heightPct,
    leftPct: 50 - cx * widthPct,
    topPct: 50 - cy * heightPct,
    roomX,
    roomY,
    sx: (cx - halfX) * w,
    sy: (cy - halfY) * h,
    sw: 2 * halfX * w,
    sh: 2 * halfY * h
  };
}
function panAfterDrag(g, pan, dx, dy, frameWidth) {
  const frameHeight = frameWidth / FRAME_ASPECT;
  const imgW = frameWidth * g.widthPct / 100;
  const imgH = frameHeight * g.heightPct / 100;
  return {
    x: g.roomX > 0 ? clamp(pan.x - dx / imgW / g.roomX, 0, 1) : pan.x,
    y: g.roomY > 0 ? clamp(pan.y - dy / imgH / g.roomY, 0, 1) : pan.y
  };
}
export {
  FRAME_ASPECT,
  MAX_ZOOM,
  cropGeometry,
  panAfterDrag
};
