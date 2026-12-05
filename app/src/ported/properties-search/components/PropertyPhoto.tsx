/** @jsxImportSource preact */
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

interface PropertyPhotoProps {
  thumbnailUrl: string | null;
  fullUrl: string | null;
  alt?: string;
  onPreview?: (fullUrl: string) => void;
}

const loadedThumbnailUrls = new Set<string>();
const failedThumbnailUrls = new Set<string>();

function syncThumbnailFromImage(url: string, img: HTMLImageElement | null): boolean {
  if (!img?.complete || img.naturalWidth <= 0) return false;
  loadedThumbnailUrls.add(url);
  return true;
}

const MISSING_PHOTO_URL = "https://placehold.co/96x64/e2e8f0/94a3b8/png?text=No+Photo";

function PropertyPhotoPlaceholder() {
  return (
    <div class="propertyImage propertyImage--placeholder" aria-hidden="true">
      <img
        class="propertyImage__img propertyImage__img--loaded propertyImage__img--instant"
        src={MISSING_PHOTO_URL}
        alt=""
        loading="eager"
        decoding="async"
      />
    </div>
  );
}

export function PropertyPhoto({ thumbnailUrl, fullUrl, alt = "", onPreview }: PropertyPhotoProps) {
  const [loaded, setLoaded] = useState(
    () => !!thumbnailUrl && loadedThumbnailUrls.has(thumbnailUrl),
  );
  const [failed, setFailed] = useState(
    () => !!thumbnailUrl && failedThumbnailUrls.has(thumbnailUrl),
  );
  const imgRef = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    if (!thumbnailUrl) {
      setLoaded(false);
      setFailed(false);
      return;
    }

    if (failedThumbnailUrls.has(thumbnailUrl)) {
      setFailed(true);
      setLoaded(false);
      return;
    }

    if (loadedThumbnailUrls.has(thumbnailUrl)) {
      setLoaded(true);
      setFailed(false);
      return;
    }

    setFailed(false);
    if (syncThumbnailFromImage(thumbnailUrl, imgRef.current)) {
      setLoaded(true);
      return;
    }

    setLoaded(false);
  }, [thumbnailUrl]);

  if (!thumbnailUrl || failed) {
    return <PropertyPhotoPlaceholder />;
  }

  const cached = loadedThumbnailUrls.has(thumbnailUrl);
  const previewable = fullUrl && onPreview;

  return (
    <div
      class={"propertyImage" + (previewable ? " propertyImage--previewable" : "")}
      onClick={
        previewable
          ? (e) => {
              e.stopPropagation();
              onPreview(fullUrl);
            }
          : undefined
      }
      onKeyDown={
        previewable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPreview(fullUrl);
              }
            }
          : undefined
      }
      role={previewable ? "button" : undefined}
      tabIndex={previewable ? 0 : undefined}
      aria-label={previewable ? "View property photo" : undefined}
    >
      {!loaded && <div class="propertyImage__skeleton" aria-hidden="true" />}
      <img
        ref={imgRef}
        class={
          "propertyImage__img" +
          (loaded ? " propertyImage__img--loaded" : "") +
          (cached ? " propertyImage__img--instant" : "")
        }
        src={thumbnailUrl}
        alt={alt}
        loading="eager"
        decoding="async"
        onLoad={() => {
          loadedThumbnailUrls.add(thumbnailUrl);
          setLoaded(true);
        }}
        onError={() => {
          failedThumbnailUrls.add(thumbnailUrl);
          setFailed(true);
        }}
      />
    </div>
  );
}

interface PhotoPreviewModalProps {
  fullUrl: string | null;
  onClose: () => void;
}

export function PhotoPreviewModal({ fullUrl, onClose }: PhotoPreviewModalProps) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setLoaded(false);
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [fullUrl]);

  if (!fullUrl) return null;

  return (
    <div class="property-photo-modal" role="dialog" aria-modal="true" aria-label="Property photo preview">
      <button type="button" class="property-photo-modal__backdrop" aria-label="Close preview" onClick={onClose} />
      <div class="property-photo-modal__content">
        <div class="property-photo-modal__frame">
          {!loaded && <div class="property-photo-modal__skeleton" aria-hidden="true" />}
          <img
            ref={imgRef}
            class={"property-photo-modal__img" + (loaded ? " property-photo-modal__img--loaded" : "")}
            src={fullUrl}
            alt="Property photo"
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
          />
        </div>
        <button type="button" class="property-photo-modal__close" aria-label="Close preview" onClick={onClose}>
          &times;
        </button>
      </div>
    </div>
  );
}
