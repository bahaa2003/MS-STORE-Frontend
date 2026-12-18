import React, { lazy, Suspense, startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { Layers3, Search, ChevronRight, ArrowLeft, ArrowRight } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '../store/useAuthStore';
import useMediaStore from '../store/useMediaStore';
import useGroupStore from '../store/useGroupStore';
import useSystemStore from '../store/useSystemStore';
import ProductSearchBar from '../components/products/ProductSearchBar';
import CategoryCard from '../components/home/CategoryCard';
import ProductCardSimple from '../components/products/ProductCardSimple';
import LoadingSkeleton from '../components/products/LoadingSkeleton';
import EmptyState from '../components/products/EmptyState';
import {
  createStorefrontCategories,
  createStorefrontProducts,
  getStorefrontLanguage,
} from '../utils/storefront';

const ProductPurchaseSheet = lazy(() => import('../components/products/ProductPurchaseSheet'));

const getProductsPageCopy = (language = 'ar') => (
  language === 'ar'
    ? {
        pageKicker: 'Premium Storefront',
        catalogsTitle: 'الكاتلوجات',
        catalogsDescription: 'ابدأ من القسم المناسب أو ابحث مباشرة عن المنتج، ثم أكمل الشراء ضمن واجهة أفخم وأكثر وضوحًا.',
        categoryDescription: 'منتجات هذا الكاتلوج تظهر في كروت حديثة مع صورة وسعر وزر شراء مباشر.',
        searchPlaceholder: 'ابحث عن منتج وسيظهر مباشرة أسفل البحث...',
        noResults: 'لا يوجد منتج مطابق',
        backToCatalogs: 'العودة إلى الكاتلوجات',
        backHome: 'العودة للرئيسية',
        catalogsBadge: 'الأقسام',
        productsBadge: 'منتج',
        categoryProductsTitle: 'منتجات الكاتلوج',
        emptyCatalogsTitle: 'لا توجد كاتلوجات جاهزة للعرض',
        emptyCatalogsDescription: 'عندما تتوفر أقسام مرتبطة بمنتجات ظاهرة في المتجر ستظهر هنا تلقائيًا.',
        emptyCategoryTitle: 'لا يوجد بها عناصر',
        emptyCategoryDescription: 'هذا القسم فارغ حاليًا، ويمكنك العودة لاختيار قسم آخر.',
        subCategories: 'الأقسام الفرعية',
        products: 'المنتجات',
        home: 'الرئيسية',
        backToCategories: 'الرجوع للأقسام',
        buyNow: 'شراء الآن',
      }
    : {
        pageKicker: 'Premium Storefront',
        catalogsTitle: 'Catalogs',
        catalogsDescription: 'Start from the right collection or search directly for a product, then continue purchasing inside a more premium flow.',
        categoryDescription: 'Products in this catalog use modern cards with image, pricing, and a direct purchase action.',
        searchPlaceholder: 'Search for a product and get direct matches...',
        noResults: 'No matching product found',
        backToCatalogs: 'Back to catalogs',
        backHome: 'Back home',
        catalogsBadge: 'catalogs',
        productsBadge: 'products',
        categoryProductsTitle: 'Catalog products',
        emptyCatalogsTitle: 'No catalogs are ready to display',
        emptyCatalogsDescription: 'Collections linked to visible storefront products will appear here automatically.',
        emptyCategoryTitle: 'There are no items in this category',
        emptyCategoryDescription: 'This category is currently empty, and you can return to choose another one.',
        subCategories: 'Sub-categories',
        products: 'Products',
        home: 'Home',
        backToCategories: 'Back to categories',
        buyNow: 'Buy now',
      }
);

const Products = () => {
  const user = useAuthStore((state) => state.user);
  const products = useMediaStore((state) => state.products);
  const categories = useMediaStore((state) => state.categories);
  const isLoading = useMediaStore((state) => state.isLoading);
  const loadProducts = useMediaStore((state) => state.loadProducts);
  const groupsLastLoadedAt = useGroupStore((state) => state.groupsLastLoadedAt);
  const loadCurrencies = useSystemStore((state) => state.loadCurrencies);
  const { i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchResetSignal, setSearchResetSignal] = useState(0);

  const language = getStorefrontLanguage(i18n);
  const isRTL = language === 'ar';
  const copy = useMemo(() => getProductsPageCopy(language), [language]);

  const activeCategoryParam = searchParams.get('category') || '';
  const activeRequestId = searchParams.get('request') || '';

  // ── Hierarchical navigation state ──────────────────────────────────────
  const [currentParentId, setCurrentParentId] = useState(null);
  const [activeSubcategoryId, setActiveSubcategoryId] = useState(null);

  useEffect(() => {
    loadProducts({ force: true });
  }, [loadProducts]);

  useEffect(() => {
    let cancelled = false;

    const preloadPurchaseFlow = () => {
      if (cancelled) return;
      import('../components/products/ProductPurchaseSheet');
      loadCurrencies();
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = window.requestIdleCallback(preloadPurchaseFlow, { timeout: 1400 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }

    const timeoutId = window.setTimeout(preloadPurchaseFlow, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [loadCurrencies]);

  const storefrontProducts = useMemo(
    () => createStorefrontProducts(products, {
      language,
      userGroup: user?.groupId || user?.group || 'Normal',
      userGroupPercentage: user?.groupPercentage ?? null,
    }),
    [groupsLastLoadedAt, language, products, user?.group, user?.groupId, user?.groupPercentage]
  );

  const storefrontCategories = useMemo(
    () => createStorefrontCategories(categories, storefrontProducts, language)
      .filter((category) => category.id !== 'all'),
    [categories, language, storefrontProducts]
  );

  // ── Hierarchy helpers ──────────────────────────────────────────────────

  /** Bulletproof parent ID extractor — handles string, ObjectId, populated object, undefined, empty string */
  const getParentId = useCallback((cat) => {
    if (!cat || !cat.parentCategory) return null;
    const p = cat.parentCategory;
    if (typeof p === 'object') return p._id || p.id || String(p) || null;
    if (typeof p === 'string') { const trimmed = p.trim(); return trimmed || null; }
    return String(p) || null;
  }, []);

  // Map of parentId → array of child categories
  const childrenMap = useMemo(() => {
    const map = new Map();
    for (const cat of storefrontCategories) {
      const parentId = getParentId(cat);
      if (!map.has(parentId)) map.set(parentId, []);
      map.get(parentId).push(cat);
    }
    return map;
  }, [storefrontCategories, getParentId]);

  // Check if a category has sub-categories
  const hasChildren = useCallback(
    (catId) => (childrenMap.get(catId) || []).length > 0,
    [childrenMap]
  );

  // ── Sync URL ?category= param with drill-down state on mount ───────────
  // If Dashboard navigates to /products?category=PARENT_ID, auto-drill-down
  useEffect(() => {
    if (!activeCategoryParam || isLoading) return;
    // Only act once: if we haven't drilled down yet
    if (currentParentId !== null) return;

    const catId = activeCategoryParam.trim();
    const catExists = storefrontCategories.some((c) => c.id === catId);
    if (!catExists) return;

    if (hasChildren(catId)) {
      // It's a parent category — drill down immediately
      setCurrentParentId(catId);
      // Clear the URL param so it doesn't interfere
      const next = new URLSearchParams(searchParams);
      next.delete('category');
      startTransition(() => {
        setSearchParams(next, { replace: true });
      });
    }
    // If it's a leaf category, the existing currentCatalog logic handles it
  }, [activeCategoryParam, isLoading, currentParentId, storefrontCategories, hasChildren, searchParams, setSearchParams]);

  // Categories at the current level — direct filter with robust string comparison
  const currentCategories = useMemo(
    () => storefrontCategories.filter((cat) => {
      const pid = getParentId(cat);
      if (currentParentId === null) return pid === null;
      return String(pid || '').trim() === String(currentParentId || '').trim();
    }),
    [storefrontCategories, currentParentId, getParentId]
  );

  // Build breadcrumb trail
  const breadcrumbTrail = useMemo(() => {
    if (!currentParentId) return [];
    const catMap = new Map(storefrontCategories.map((c) => [c.id, c]));
    const trail = [];
    let id = currentParentId;
    while (id) {
      const cat = catMap.get(id);
      if (!cat) break;
      trail.unshift(cat);
      id = getParentId(cat);
    }
    return trail;
  }, [storefrontCategories, currentParentId]);

  // Get all descendant IDs recursively for product filtering
  const getDescendantIds = useCallback((parentId) => {
    const ids = new Set();
    const queue = [parentId];
    while (queue.length > 0) {
      const id = queue.shift();
      const children = childrenMap.get(id) || [];
      for (const child of children) {
        ids.add(child.id);
        queue.push(child.id);
      }
    }
    return ids;
  }, [childrenMap]);

  // Products for the EXACT current category only (strict, no descendant rollup)
  const currentProducts = useMemo(() => {
    if (!currentParentId) return [];
    return storefrontProducts.filter((p) =>
      String(p.category || '').trim() === String(currentParentId).trim()
    );
  }, [currentParentId, storefrontProducts]);

  // ── Existing selection logic ───────────────────────────────────────────

  const selectedProduct = useMemo(
    () => storefrontProducts.find((product) => product.id === activeRequestId) || null,
    [activeRequestId, storefrontProducts]
  );

  const currentCatalog = useMemo(() => {
    if (!activeCategoryParam) return null;
    return storefrontCategories.find((category) => category.id === activeCategoryParam) || null;
  }, [activeCategoryParam, storefrontCategories]);

  const catalogProducts = useMemo(
    () => (
      currentCatalog
        ? storefrontProducts.filter((product) => String(product?.category || '').trim() === currentCatalog.id)
        : []
    ),
    [currentCatalog, storefrontProducts]
  );

  useEffect(() => {
    if (isLoading) return;

    const next = new URLSearchParams(searchParams);
    let shouldReplace = false;

    if (activeCategoryParam && !storefrontCategories.some((category) => category.id === activeCategoryParam)) {
      next.delete('category');
      shouldReplace = true;
    }

    if (activeRequestId && !selectedProduct) {
      next.delete('request');
      shouldReplace = true;
    }

    if (shouldReplace) {
      startTransition(() => {
        setSearchParams(next, { replace: true });
      });
    }
  }, [
    activeCategoryParam,
    activeRequestId,
    isLoading,
    searchParams,
    selectedProduct,
    setSearchParams,
    storefrontCategories,
  ]);

  // ── Navigation handlers ────────────────────────────────────────────────

  const handleCategoryClick = useCallback((catId) => {
    if (hasChildren(catId)) {
      // Drill down into sub-categories
      setCurrentParentId(catId);
      setActiveSubcategoryId(null);
    } else {
      // Leaf category inside a drilled-down parent — isolate it
      if (currentParentId !== null) {
        setActiveSubcategoryId(catId);
        // Also set the URL param to load products for this leaf
        const next = new URLSearchParams(searchParams);
        next.set('category', catId);
        next.delete('request');
        setSearchResetSignal((value) => value + 1);
        startTransition(() => {
          setSearchParams(next);
        });
        return;
      }
      // Leaf category at root level — open via URL param
      const next = new URLSearchParams(searchParams);
      next.set('category', catId);
      next.delete('request');
      setSearchResetSignal((value) => value + 1);
      startTransition(() => {
        setSearchParams(next);
      });
    }
  }, [currentParentId, hasChildren, searchParams, setSearchParams]);

  const openCatalog = useCallback((catalogId) => {
    handleCategoryClick(catalogId);
  }, [handleCategoryClick]);

  const resetToCatalogs = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    next.delete('request');
    setSearchResetSignal((value) => value + 1);
    setCurrentParentId(null);
    setActiveSubcategoryId(null);

    startTransition(() => {
      setSearchParams(next);
    });
  }, [searchParams, setSearchParams]);

  const clearActiveSubcategory = useCallback(() => {
    setActiveSubcategoryId(null);
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    next.delete('request');
    setSearchResetSignal((value) => value + 1);
    startTransition(() => {
      setSearchParams(next, { replace: true });
    });
  }, [searchParams, setSearchParams]);

  const openProduct = useCallback((product) => {
    const next = new URLSearchParams(searchParams);
    next.set('request', product.id);

    startTransition(() => {
      setSearchParams(next);
    });
  }, [searchParams, setSearchParams]);

  const closeProduct = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('request');

    startTransition(() => {
      setSearchParams(next);
    });
  }, [searchParams, setSearchParams]);

  const navigateBreadcrumb = useCallback((catId) => {
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    next.delete('request');
    setSearchResetSignal((value) => value + 1);
    setCurrentParentId(catId);
    startTransition(() => {
      setSearchParams(next);
    });
  }, [searchParams, setSearchParams]);

  const showInitialLoading = isLoading && storefrontProducts.length === 0 && storefrontCategories.length === 0;

  // When viewing a specific leaf category via URL param
  const isViewingLeafCategory = Boolean(currentCatalog);

  // Products to display — from drill-down OR from leaf category selection
  const displayProducts = isViewingLeafCategory
    ? catalogProducts
    : (currentParentId ? currentProducts : []);
  const mixedCatalogItems = useMemo(() => {
    const items = [
      ...currentCategories.map((category) => {
        const order = Number(category?.sortOrder ?? category?.displayOrder ?? 0);

        return {
          type: 'category',
          key: `category-${category.id}`,
          category,
          order: Number.isFinite(order) ? order : 0,
          label: category?.title || category?.name || '',
        };
      }),
      ...displayProducts.map((product) => {
        const order = Number(product?.displayOrder ?? product?.sortOrder ?? 0);

        return {
          type: 'product',
          key: `product-${product.id}`,
          product,
          order: Number.isFinite(order) ? order : 0,
          label: product?.displayName || product?.name || product?.nameAr || '',
        };
      }),
    ];

    return items.sort((left, right) => {
      const orderDelta = left.order - right.order;
      if (orderDelta !== 0) return orderDelta;

      return String(left.label || '').localeCompare(
        String(right.label || ''),
        language === 'ar' ? 'ar' : 'en'
      );
    });
  }, [currentCategories, displayProducts, language]);
  const showMixedCategoryItems = currentParentId !== null
    && !activeSubcategoryId
    && mixedCatalogItems.length > 0;

  return (
    <div className="space-y-6 pb-4">
      <section className="border-0 bg-transparent p-0 shadow-none">
        <div className="mx-auto flex w-full max-w-5xl justify-center">
          <ProductSearchBar
            products={storefrontProducts}
            language={language}
            resetSignal={searchResetSignal}
            onSelectProduct={openProduct}
            placeholder={copy.searchPlaceholder}
            noResultsLabel={copy.noResults}
            className="mx-auto w-full"
            inputClassName="h-12 rounded-full border-[color:rgb(var(--color-border-rgb)/0.68)] bg-[color:rgb(var(--color-surface-rgb)/0.56)] text-sm shadow-[var(--shadow-subtle)] focus:border-[#efc86f] focus:bg-[color:rgb(var(--color-surface-rgb)/0.72)] focus:ring-0 focus:shadow-[0_0_0_1px_rgba(239,200,111,0.42),0_0_16px_rgba(239,200,111,0.14)] sm:rounded-full"
          />
        </div>
      </section>

      {showInitialLoading && (
        <LoadingSkeleton variant={currentCatalog ? 'products' : 'catalogs'} />
      )}

      {/* ── Breadcrumb navigation ─────────────────────────────────────── */}
      {!showInitialLoading && (currentParentId || isViewingLeafCategory) && (
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-1 px-1 text-sm">
          <button
            onClick={resetToCatalogs}
            className="font-medium text-[var(--color-primary)] hover:underline"
          >
            {copy.home}
          </button>
          {breadcrumbTrail.map((crumb) => (
            <span key={crumb.id} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
              <button
                onClick={() => navigateBreadcrumb(crumb.id)}
                className="text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-primary)] hover:underline"
              >
                {crumb.title}
              </button>
            </span>
          ))}
        </nav>
      )}

      {/* ── Category & Product grid ────────────────────────────────── */}
      {!showInitialLoading && (
        <>
          {/* Root categories — wide banners (currentParentId is null) */}
          {currentCategories.length > 0 && currentParentId === null && !activeCategoryParam && (
            <section className="grid grid-cols-2 gap-3 p-1 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {currentCategories.map((catalog, index) => (
                <CategoryCard
                  key={catalog.id}
                  category={catalog}
                  active={false}
                  index={index}
                  onSelect={openCatalog}
                />
              ))}
            </section>
          )}

          {/* Sub-categories and products share the same grid inside a parent catalog. */}
          {showMixedCategoryItems && (
            <section className="grid grid-cols-3 gap-3 p-1 sm:gap-4">
              {mixedCatalogItems.map((item, index) => (
                item.type === 'category' ? (
                  <CategoryCard
                    key={item.key}
                    category={item.category}
                    active={false}
                    index={index}
                    onSelect={openCatalog}
                    variant="product"
                  />
                ) : (
                  <ProductCardSimple
                    key={item.key}
                    product={item.product}
                    onOpen={openProduct}
                    buyLabel={copy.buyNow}
                    unavailableLabel={language === 'ar' ? 'غير متاح' : 'Unavailable'}
                  />
                )
              ))}
            </section>
          )}

          {/* Active subcategory header + back button */}
          {activeSubcategoryId && currentParentId !== null && (() => {
            const activeSub = storefrontCategories.find((c) => c.id === activeSubcategoryId);
            return activeSub ? (
              <section className="px-4">
                <button
                  type="button"
                  onClick={clearActiveSubcategory}
                  className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[color:rgb(var(--color-border-rgb)/0.6)] bg-[color:rgb(var(--color-surface-rgb)/0.6)] px-3 py-2 text-xs font-semibold text-[var(--color-primary)] shadow-sm backdrop-blur-xl transition-colors hover:bg-[color:rgb(var(--color-surface-rgb)/0.78)]"
                >
                  {isRTL ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
                  {copy.backToCategories}
                </button>
                <div className="flex items-center gap-3 rounded-[1.4rem] border border-[color:rgb(var(--color-border-rgb)/0.5)] bg-[color:rgb(var(--color-card-rgb)/0.64)] px-4 py-3 shadow-sm backdrop-blur-xl">
                  {activeSub.image && (
                    <img loading="lazy" decoding="async"
                      src={activeSub.image}
                      alt={activeSub.title}
                      className="h-10 w-10 rounded-xl object-cover"
                    />
                  )}
                  <h2 className="text-base font-bold text-[var(--color-text)]">{activeSub.title}</h2>
                </div>
              </section>
            ) : null;
          })()}

          {/* Products — from leaf category or parent drill-down */}
          {!showMixedCategoryItems && displayProducts.length > 0 && (
            <section className="grid grid-cols-3 gap-3 p-1 sm:gap-4">
              {displayProducts.map((product) => (
                <ProductCardSimple
                  key={product.id}
                  product={product}
                  onOpen={openProduct}
                  buyLabel={copy.buyNow}
                  unavailableLabel={language === 'ar' ? 'غير متاح' : 'Unavailable'}
                />
              ))}
            </section>
          )}

          {/* Empty state — inside a category with no children and no products */}
          {(currentParentId || isViewingLeafCategory) && currentCategories.length === 0 && displayProducts.length === 0 && (
            <EmptyState
              icon={Layers3}
              title={copy.emptyCategoryTitle}
              description={copy.emptyCategoryDescription}
              actionLabel={copy.backToCatalogs}
              onAction={resetToCatalogs}
            />
          )}

          {/* Empty state — root level has no categories at all */}
          {!currentParentId && !isViewingLeafCategory && currentCategories.length === 0 && (
            <EmptyState
              icon={Search}
              title={copy.emptyCatalogsTitle}
              description={copy.emptyCatalogsDescription}
            />
          )}
        </>
      )}

      {selectedProduct ? (
        <Suspense fallback={<div className="fixed inset-0 z-[75] bg-black/18" />}>
          <ProductPurchaseSheet
            product={selectedProduct}
            isOpen={Boolean(selectedProduct)}
            onClose={closeProduct}
          />
        </Suspense>
      ) : null}
    </div>
  );
};

export default Products;
