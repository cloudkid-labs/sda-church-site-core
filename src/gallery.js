import { createElement as h, useEffect, useId, useRef, useState } from 'react';

function galleryCards(galleries) {
  return galleries.map((gallery, index) => h('li', { key: gallery.href },
    h('a', { href: gallery.href, className: 'sda-gallery-card' },
      h('img', { src: gallery.cover, alt: '', loading: index === 0 ? 'eager' : 'lazy', decoding: 'async' }),
      h('strong', null, gallery.title),
      h('time', { dateTime: gallery.date }, gallery.dateLabel),
    ),
  ));
}

export function GalleryAlbumGrid({ galleries, labels }) {
  if (!galleries.length) return h('p', { className: 'sda-gallery-empty' }, labels.empty);
  return h('ul', { className: 'sda-gallery-album-grid', role: 'list', 'aria-label': labels.browse }, galleryCards(galleries));
}

/** The homepage shows one desktop row; load further rows without fetching every cover up front. */
export function PagedGalleryGrid({ galleries, labels, archiveHref, id }) {
  const rowSize = 3;
  const [visible, setVisible] = useState(rowSize);
  const [ready, setReady] = useState(false);
  const grid = useRef(null);
  const focusNextCard = useRef(null);
  const generatedId = useId();
  const gridId = id ?? generatedId;
  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (focusNextCard.current === null) return;
    grid.current?.querySelectorAll('.sda-gallery-card')[focusNextCard.current]?.focus();
    focusNextCard.current = null;
  }, [visible]);

  if (!galleries.length) return null;
  return h('div', { className: 'sda-gallery-paged' },
    h('div', { ref: grid, id: gridId },
      h(GalleryAlbumGrid, { galleries: galleries.slice(0, visible), labels }),
    ),
    h('div', { className: 'sda-gallery-paged__actions' },
      ready && visible < galleries.length && h('button', {
        type: 'button', 'aria-controls': gridId,
        onClick: event => {
          // On keyboard activation, allow reading from the first added card.
          // When the control disappears, never leave focus on the document body.
          if (event.detail === 0 || visible + rowSize >= galleries.length) focusNextCard.current = visible;
          setVisible(visible + rowSize);
        },
      }, labels.loadMore),
      h('a', { href: archiveHref }, labels.allGalleries),
    ),
  );
}

export function GalleryCarousel({ galleries, labels }) {
  const track = useRef(null);
  const [edges, setEdges] = useState(null);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    function updateEdges() {
      setEdges({
        start: element.scrollLeft < 2,
        end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 2,
      });
    }
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    element.addEventListener('scroll', updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', updateEdges);
    };
  }, [galleries.length]);

  function move(direction) {
    const element = track.current;
    const [first, second] = element.children;
    if (first && second) element.scrollBy({ left: direction * (second.offsetLeft - first.offsetLeft) });
  }

  if (!galleries.length) return h('p', { className: 'sda-gallery-empty' }, labels.empty);
  return h('section', { 'aria-label': labels.browse },
    edges && galleries.length > 1 && h('div', { className: 'sda-gallery-controls sda-gallery-controls--carousel' },
      h('button', { type: 'button', disabled: edges.start, onClick: () => move(-1) }, labels.previous),
      h('button', { type: 'button', disabled: edges.end, onClick: () => move(1) }, labels.next),
    ),
    h('ul', { ref: track, className: 'sda-gallery-track', role: 'list' },
      galleryCards(galleries),
    ),
  );
}

export function GalleryGrid({ photos, labels }) {
  const dialog = useRef(null);
  const opener = useRef(null);
  const [index, setIndex] = useState(null);
  const current = index === null ? null : photos[index];

  function open(event, photoIndex) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof dialog.current?.showModal !== 'function') return;
    event.preventDefault();
    opener.current = event.currentTarget;
    setIndex(photoIndex);
    dialog.current.showModal();
  }

  function move(direction) {
    setIndex(value => (value + direction + photos.length) % photos.length);
  }

  return h('div', { className: 'sda-gallery-photos' },
    h('ul', { className: 'sda-gallery-grid', role: 'list' }, photos.map((photo, photoIndex) =>
      h('li', { key: photo.full },
        h('figure', null,
          h('a', { href: photo.full, onClick: event => open(event, photoIndex),
            'aria-label': photo.alt ? undefined : photo.caption || labels.position.replace('{current}', photoIndex + 1).replace('{total}', photos.length),
          },
            h('img', { src: photo.thumbnail, width: photo.width, height: photo.height, alt: photo.alt ?? '', loading: 'lazy', decoding: 'async' }),
          ),
          photo.caption && h('figcaption', null, photo.caption),
        ),
      ),
    )),
    h('dialog', {
      ref: dialog,
      className: 'sda-gallery-dialog',
      'aria-label': labels.viewer,
      onClose: () => {
        setIndex(null);
        opener.current?.focus();
      },
      onKeyDown: event => {
        if (photos.length < 2) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      },
    },
    h('div', { className: 'sda-gallery-controls sda-gallery-controls--viewer' },
      h('button', { type: 'button', onClick: () => dialog.current.close() }, labels.close),
      photos.length > 1 && h('button', { type: 'button', onClick: () => move(-1) }, labels.previous),
      photos.length > 1 && h('button', { type: 'button', onClick: () => move(1) }, labels.next),
    ),
    current && h('figure', null,
      h('img', { src: current.full, width: current.width, height: current.height, alt: current.alt ?? '' }),
      current.caption && h('figcaption', null, current.caption),
      h('p', { role: 'status' }, labels.position.replace('{current}', index + 1).replace('{total}', photos.length)),
    )),
  );
}

/** Non-blocking editor feedback. Keep the live regions mounted for announcements. */
export function GalleryFeedback({ status, error, dismissLabel, onDismiss }) {
  const message = error || status;
  return h('div', { className: 'sda-gallery-feedback', 'data-visible': Boolean(message), 'data-error': Boolean(error) },
    h('div', null,
      h('div', { role: 'status', 'aria-atomic': true }, error ? '' : status),
      h('div', { role: 'alert', 'aria-atomic': true }, error),
    ),
    message && onDismiss && h('button', { type: 'button', 'aria-label': dismissLabel, onClick: onDismiss },
      h('span', { 'aria-hidden': true }, '×')),
  );
}

/** Browser MP4 players. Callers supply URLs for clips already permitted for display. */
export function GalleryVideoGrid({ videos, labels, headingId, className }) {
  const generatedId = useId();
  const id = headingId ?? generatedId;
  if (!videos.length) return null;
  return h('section', {
    className: ['sda-gallery-video', className].filter(Boolean).join(' '),
    'aria-labelledby': id,
  },
    h('h2', { id }, labels.videos),
    h('ul', { className: 'sda-gallery-video__grid', role: 'list' }, videos.map((clip, index) => {
      const fallback = `${labels.video} ${index + 1}`;
      const parts = [clip.src, ...(clip.parts ?? [])];
      const title = clip.label || clip.caption || fallback;
      return h('li', { key: clip.src },
        h('figure', null,
          parts.map((src, partIndex) => {
            const partLabel = parts.length > 1 ? `${labels.part ?? labels.video} ${partIndex + 1}` : null;
            return h('div', { className: 'sda-gallery-video__part', key: src },
              partLabel && h('p', { className: 'sda-gallery-video__part-label' }, partLabel),
              h('video', {
                controls: true, playsInline: true, preload: 'none', poster: clip.poster,
                'aria-label': partLabel ? `${title}: ${partLabel}` : title,
              },
                h('source', { src, type: 'video/mp4' }),
                h('a', { href: src }, partLabel ? `${fallback}: ${partLabel}` : fallback),
              ),
            );
          }),
          clip.caption && h('figcaption', null, clip.caption),
        ),
      );
    })),
  );
}

/** Keep gallery editing actions after Date and before Upload and the media list. */
export function GalleryEditorMediaLayout({ date, actions, upload, children, className }) {
  return h('div', { className: className ?? 'sda-gallery-editor-media-layout' },
    date, actions, upload, children,
  );
}
