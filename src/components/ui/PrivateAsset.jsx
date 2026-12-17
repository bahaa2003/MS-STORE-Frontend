import React, { useEffect, useState } from 'react';
import useAuthStore from '../../store/useAuthStore';
import { fetchPrivateUploadBlob, toPrivateUploadPath } from '../../services/realApi';

/**
 * Resolve an image/receipt URL for display. Private uploads (deposit receipts,
 * target proofs) are fetched with the session token and exposed as a Blob URL;
 * every other URL is returned unchanged.
 */
export const usePrivateAsset = (url) => {
  const session = useAuthStore(state => state.token);
  const isPrivate = Boolean(toPrivateUploadPath(url));
  const [state, setState] = useState({ src: isPrivate ? '' : (url || ''), error: null, loading: isPrivate });

  useEffect(() => {
    if (!isPrivate) {
      setState({ src: url || '', error: null, loading: false });
      return undefined;
    }
    let cancelled = false;
    let objectUrl = '';
    setState({ src: '', error: null, loading: true });
    fetchPrivateUploadBlob(url)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ src: objectUrl, error: null, loading: false, session });
      })
      .catch((error) => { if (!cancelled) setState({ src: '', error, loading: false }); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, isPrivate, session]);

  return isPrivate && state.session !== session ? { src: '', loading: true, error: state.error } : state;
};

export const PrivateImage = ({ src, alt = '', ...props }) => {
  const asset = usePrivateAsset(src);
  if (asset.error) return <span className="text-xs text-[var(--color-error,#dc2626)]">تعذر تحميل الصورة / Unable to load image</span>;
  if (!asset.src) return null;
  return <img src={asset.src} alt={alt} {...props} />;
};

/**
 * Drop-in replacement for `<a href target="_blank">` on receipt links.
 * Private uploads are downloaded as authenticated Blobs without a popup opener.
 */
export const PrivateAssetLink = ({ href, children, className, ...props }) => {
  if (!toPrivateUploadPath(href)) {
    return <a href={href} target="_blank" rel="noreferrer" className={className} {...props}>{children}</a>;
  }
  const open = async (event) => {
    event.preventDefault();
    const session = useAuthStore.getState().token;
    try {
      const blob = await fetchPrivateUploadBlob(href);
      if (useAuthStore.getState().token !== session) return;
      // Download original proof bytes; never navigate an app-origin Blob PDF.
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = objectUrl; link.download = 'receipt'; link.rel = 'noopener noreferrer'; link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      // Failed authorization/download leaves the current page unchanged.
    }
  };
  return <a href={href} onClick={open} rel="noreferrer" className={className} {...props}>{children}</a>;
};

export default PrivateImage;
