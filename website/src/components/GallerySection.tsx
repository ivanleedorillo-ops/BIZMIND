import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GALLERY_ITEMS } from '@/data/gallery';
import { publicAsset } from '@/lib/assets';

export function GallerySection() {
    const [activeIndex, setActiveIndex] = useState(0);
    const [lightboxOpen, setLightboxOpen] = useState(false);

    const activeItem = GALLERY_ITEMS[activeIndex];

    const goPrev = () =>
        setActiveIndex((prev) =>
            prev === 0 ? GALLERY_ITEMS.length - 1 : prev - 1,
        );
    const goNext = () =>
        setActiveIndex((prev) =>
            prev === GALLERY_ITEMS.length - 1 ? 0 : prev + 1,
        );

    useEffect(() => {
        if (!lightboxOpen) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setLightboxOpen(false);
            } else if (event.key === 'ArrowLeft') {
                goPrev();
            } else if (event.key === 'ArrowRight') {
                goNext();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [lightboxOpen]);

    return (
        <section
            id="gallery"
            aria-labelledby="gallery-heading"
            className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:px-10 md:py-14"
        >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div className="max-w-2xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        Product Showcase
                    </p>
                    <h2
                        id="gallery-heading"
                        className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl md:text-3xl"
                    >
                        Inside the BIZMIND workspace
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        Authentic captures from the running application on
                        synthetic{' '}
                        <strong className="font-medium text-foreground">
                            HarvestMart Demo
                        </strong>{' '}
                        data.
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={goPrev}
                        aria-label="Previous screenshot"
                        className="pixel-btn-outline size-9 cursor-pointer"
                    >
                        <ChevronLeft aria-hidden="true" className="size-4" />
                    </button>
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                        {activeIndex + 1} / {GALLERY_ITEMS.length}
                    </span>
                    <button
                        type="button"
                        onClick={goNext}
                        aria-label="Next screenshot"
                        className="pixel-btn-outline size-9 cursor-pointer"
                    >
                        <ChevronRight aria-hidden="true" className="size-4" />
                    </button>
                </div>
            </div>

            <div className="pixel-panel overflow-hidden">
                <div
                    role="tablist"
                    aria-label="Application screenshot views"
                    className="flex flex-wrap gap-1.5 border-b bg-muted/40 p-2.5 sm:p-3"
                >
                    {GALLERY_ITEMS.map((item, index) => {
                        const selected = index === activeIndex;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => setActiveIndex(index)}
                                className={`min-h-8 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors sm:px-3 ${
                                    selected
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                                }`}
                            >
                                {item.category}
                                {item.id === 'hq-light'
                                    ? ' (Light)'
                                    : item.id === 'hq-dark'
                                      ? ' (Dark)'
                                      : ''}
                            </button>
                        );
                    })}
                </div>

                <figure className="p-3.5 sm:p-5">
                    <div className="relative overflow-hidden rounded-lg border bg-[var(--office-frame)]">
                        <img
                            src={publicAsset(activeItem.assetPath)}
                            alt={activeItem.alt}
                            loading="lazy"
                            decoding="async"
                            className="block aspect-[16/9] w-full max-w-full object-contain"
                        />
                        <button
                            type="button"
                            onClick={() => setLightboxOpen(true)}
                            aria-label={`View ${activeItem.title} full size`}
                            className="absolute right-2.5 bottom-2.5 inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-white/20 bg-black/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:bg-black/90"
                        >
                            <Maximize2
                                aria-hidden="true"
                                className="size-3.5"
                            />
                            <span className="hidden sm:inline">Full Size</span>
                        </button>
                    </div>

                    <figcaption className="mt-3.5 flex flex-wrap items-start justify-between gap-2">
                        <div className="max-w-3xl min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                                    {activeItem.badge}
                                </span>
                                <h3 className="text-sm font-semibold text-foreground">
                                    {activeItem.title}
                                </h3>
                            </div>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                                {activeItem.caption}
                            </p>
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                            Synthetic demo · HarvestMart
                        </span>
                    </figcaption>
                </figure>
            </div>

            {lightboxOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={activeItem.title}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-4"
                    onClick={() => setLightboxOpen(false)}
                >
                    <div
                        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border bg-card shadow-xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5 sm:px-4">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-foreground">
                                    {activeItem.title}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                    Synthetic demonstration data · HarvestMart
                                    Demo
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={goPrev}
                                    aria-label="Previous screenshot"
                                    className="pixel-btn-outline size-9 cursor-pointer"
                                >
                                    <ChevronLeft
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                </button>
                                <button
                                    type="button"
                                    onClick={goNext}
                                    aria-label="Next screenshot"
                                    className="pixel-btn-outline size-9 cursor-pointer"
                                >
                                    <ChevronRight
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLightboxOpen(false)}
                                    aria-label="Close full-size viewer"
                                    className="pixel-btn-outline size-9 cursor-pointer"
                                >
                                    <X aria-hidden="true" className="size-4" />
                                </button>
                            </div>
                        </div>
                        <div className="overflow-auto bg-[var(--office-frame)] p-2">
                            <img
                                src={publicAsset(activeItem.assetPath)}
                                alt={activeItem.alt}
                                className="mx-auto max-h-[78vh] w-auto max-w-full rounded object-contain"
                            />
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
