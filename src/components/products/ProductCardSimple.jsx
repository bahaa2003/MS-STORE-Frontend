import React from 'react';
import { Heart } from 'lucide-react';
import { cn } from '../ui/Button';
import useAuthStore from '../../store/useAuthStore';
import useFavoritesStore, { favoriteUserKey } from '../../store/useFavoritesStore';
import { getResponsiveSrcSet } from '../../utils/responsiveImage';

const ProductCardSimple = React.memo(({
  product,
  categoryLabel,
  onOpen,
  showCategory = false,
  buyLabel = 'Buy now',
  unavailableLabel = 'غير متاح',
}) => {
  const user = useAuthStore((state) => state.user);
  const userKey = favoriteUserKey(user);
  const isFavorite = useFavoritesStore((state) => (state.favoritesByUser[userKey] || []).includes(String(product.id)));
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);
  const isUnavailable = product.storefrontStatus?.isPurchasable === false;
  const imageSrc = String(product.image || '').trim();
  const displayName = product.displayName || product.name || 'Product';

  return (
    <div className="group relative isolate flex h-full w-full origin-center select-none flex-col rounded-[1.4rem] text-start transition-all duration-200 ease-out">
      <button type="button" onClick={() => onOpen(product)} className="absolute inset-0 z-20 rounded-[1.4rem]" aria-label={displayName} />
      <button
        type="button"
        onClick={() => toggleFavorite(userKey, product.id)}
        className={cn('absolute end-2 top-2 z-30 grid h-8 w-8 place-items-center rounded-full border border-[color:rgb(var(--color-border-rgb)/0.75)] bg-[var(--color-card)] shadow-sm transition-colors hover:text-rose-500', isFavorite ? 'text-rose-500' : 'text-[var(--color-text-secondary)]')}
        aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
        aria-pressed={isFavorite}
      >
        <Heart className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
      </button>
      <div className="pointer-events-none relative overflow-hidden rounded-[1.2rem]">
        {imageSrc ? (
          <img
            src={imageSrc}

            srcSet={getResponsiveSrcSet(imageSrc)}
            alt={displayName}
            loading="lazy"
            decoding="async"
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 24vw, 18vw"
            className={cn(
              'relative block aspect-square h-full w-full bg-transparent object-contain object-center transition duration-500 group-hover:scale-[1.05]',
              isUnavailable && 'brightness-[0.42] grayscale-[0.18]'
            )}
          />
        ) : (
          <div
            aria-hidden="true"
            className={cn(
              'relative grid aspect-square h-full w-full place-items-center rounded-[1.2rem] border border-[color:rgb(var(--color-border-rgb)/0.72)] bg-[color:rgb(var(--color-surface-rgb)/0.72)] text-2xl font-black text-[var(--color-text-secondary)] transition duration-500 group-hover:scale-[1.03]',
              isUnavailable && 'brightness-[0.42] grayscale-[0.18]'
            )}
          >
            {displayName.slice(0, 1).toUpperCase()}
          </div>
        )}
        {isUnavailable && (
          <div className="absolute inset-0 grid place-items-center bg-black/24 px-2">
            <span className="rounded-full border border-white/22 bg-black/60 px-2.5 py-1 text-[11px] font-black text-white shadow-[0_10px_28px_-18px_rgb(0_0_0/0.9)] backdrop-blur-md sm:px-3 sm:py-1.5 sm:text-xs">
              {unavailableLabel}
            </span>
          </div>
        )}
      </div>

      <h3 className="pointer-events-none mt-2 w-full line-clamp-2 text-center text-sm font-semibold leading-5 text-[var(--color-text)] transition-colors duration-200 group-hover:text-[var(--color-primary)]">
        {displayName}
      </h3>
    </div>
  );
});

ProductCardSimple.displayName = 'ProductCardSimple';

export default ProductCardSimple;
