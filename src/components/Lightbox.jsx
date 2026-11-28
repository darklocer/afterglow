import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, SlidersHorizontal, X } from 'lucide-react';
import Photo from './Photo';

// `editBase` (e.g. /events/abc/edit) adds an Edit button that opens the photo editor.
export default function Lightbox({ photos, index, onClose, onIndex, fileBase = 'photo', editBase }) {
  const photo = photos[index];
  const count = photos.length;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < count - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, count, onClose, onIndex]);

  if (!photo) return null;
  const href = photo.srcs.find((s) => s.startsWith('data:')) ?? photo.srcs[photo.srcs.length - 1];

  const nav = 'absolute top-1/2 z-10 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-cream/10 text-cream transition-colors hover:bg-cream/20 disabled:opacity-30';

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      className="on-dark fixed inset-0 z-50 bg-maroon/95"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-4 text-cream sm:px-6">
        <p className="text-sm text-cream/75">
          {index + 1} of {count}
          {photo.guest ? ` · ${photo.guest}` : ''}
        </p>
        <div className="flex items-center gap-2">
          {editBase && (
            <Link
              to={`${editBase}/${photo.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-cream/40 px-4 py-2.5 text-sm font-medium text-cream hover:bg-cream/10"
            >
              <SlidersHorizontal size={16} /> Edit
            </Link>
          )}
          <a
            href={href}
            download={`${fileBase}-${photo.id}.jpg`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-cream px-4 py-2.5 text-sm font-medium text-wine hover:bg-ivory"
          >
            <Download size={16} /> Download
          </a>
          <button onClick={onClose} aria-label="Close viewer" className="grid h-11 w-11 place-items-center rounded-full text-cream hover:bg-cream/10">
            <X size={22} />
          </button>
        </div>
      </div>

      <button className={`${nav} left-3 sm:left-6`} onClick={() => onIndex(index - 1)} disabled={index === 0} aria-label="Previous photo">
        <ChevronLeft size={24} />
      </button>
      <button className={`${nav} right-3 sm:right-6`} onClick={() => onIndex(index + 1)} disabled={index === count - 1} aria-label="Next photo">
        <ChevronRight size={24} />
      </button>

      <div className="absolute inset-0 px-4 pb-6 pt-20 sm:px-24">
        <Photo
          key={photo.id}
          srcs={photo.srcs}
          seed={photo.id}
          fit="contain"
          eager
          alt={photo.guest ? `Photo shared by ${photo.guest}` : 'Event photo'}
          className="h-full w-full"
          style={{ backgroundImage: 'none' }}
        />
      </div>
    </motion.div>
  );
}
