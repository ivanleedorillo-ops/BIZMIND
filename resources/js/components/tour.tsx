import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, Check, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

type TourStep = {
    id: string;
    target: string;
    title: string;
    content: React.ReactNode;
    position?: 'top' | 'bottom' | 'left' | 'right' | 'center';
    action?: () => void;
};

type TourProps = {
    steps: TourStep[];
    onComplete?: () => void;
    onSkip?: () => void;
    storageKey?: string;
    autoStart?: boolean;
};

export function Tour({
    steps,
    onComplete,
    onSkip,
    storageKey,
    autoStart = false,
}: TourProps) {
    const [currentStep, setCurrentStep] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);

    const completedTours = useRef<Set<string>>(new Set());

    useEffect(() => {
        if (storageKey) {
            const stored = localStorage.getItem(storageKey);
            if (stored) {
                try {
                    completedTours.current = new Set(JSON.parse(stored));
                } catch {}
            }
        }
    }, [storageKey]);

    const markComplete = useCallback(() => {
        if (storageKey) {
            completedTours.current.add(storageKey);
            localStorage.setItem(
                storageKey,
                JSON.stringify([...completedTours.current]),
            );
        }
    }, [storageKey]);

    const isCompleted = storageKey
        ? completedTours.current.has(storageKey)
        : false;

    useEffect(() => {
        if (autoStart && !isCompleted) {
            setIsOpen(true);
        }
    }, [autoStart, isCompleted]);

    useEffect(() => {
        if (isOpen && steps[currentStep]) {
            const target = document.querySelector(steps[currentStep].target);
            if (target) {
                setTargetRect(target.getBoundingClientRect());
            } else {
                setTargetRect(null);
            }
        }
    }, [isOpen, currentStep, steps]);

    const nextStep = () => {
        if (currentStep < steps.length - 1) {
            setCurrentStep((prev) => prev + 1);
        } else {
            completeTour();
        }
    };

    const prevStep = () => {
        if (currentStep > 0) {
            setCurrentStep((prev) => prev - 1);
        }
    };

    const completeTour = () => {
        markComplete();
        setIsOpen(false);
        setCurrentStep(0);
        onComplete?.();
    };

    const skipTour = () => {
        markComplete();
        setIsOpen(false);
        setCurrentStep(0);
        onSkip?.();
    };

    if (!isOpen) return null;

    const step = steps[currentStep];
    const targetExists = step.target
        ? !!document.querySelector(step.target)
        : false;

    const portalContent = (
        <div
            className="pointer-events-none fixed inset-0 z-50"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-title"
        >
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={skipTour}
                aria-hidden="true"
            />
            {targetExists && targetRect && (
                <div
                    className="pointer-events-none absolute"
                    style={{
                        top: targetRect.top + window.scrollY,
                        left: targetRect.left + window.scrollX,
                        width: targetRect.width,
                        height: targetRect.height,
                    }}
                >
                    <div
                        className="absolute -inset-4 animate-pulse rounded-lg border-2 border-primary ring-4 ring-primary/20"
                        aria-hidden="true"
                    />
                </div>
            )}
            <div
                ref={tooltipRef}
                className={cn(
                    'pointer-events-auto fixed z-50 w-80 max-w-[90vw] rounded-lg border bg-popover p-4 shadow-xl',
                    targetExists && targetRect
                        ? getTooltipPosition(
                              step.position || 'bottom',
                              targetRect,
                          )
                        : 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
                )}
                role="document"
            >
                <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                        <h3 id="tour-title" className="text-lg font-semibold">
                            {step.title}
                        </h3>
                        <div className="mt-2 text-sm text-popover-foreground">
                            {step.content}
                        </div>
                    </div>
                    <button
                        onClick={skipTour}
                        className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        aria-label="Skip tour"
                    >
                        <X className="size-4" />
                    </button>
                </div>
                <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                        {steps.map((_, i) => (
                            <button
                                key={i}
                                onClick={() => setCurrentStep(i)}
                                className={cn(
                                    'size-2 rounded-full transition-colors',
                                    i === currentStep
                                        ? 'bg-primary'
                                        : 'bg-muted-foreground/30 hover:bg-muted-foreground/50',
                                )}
                                aria-label={`Go to step ${i + 1}`}
                                aria-current={
                                    i === currentStep ? 'step' : undefined
                                }
                            />
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        {currentStep > 0 && (
                            <button
                                onClick={prevStep}
                                className="inline-flex items-center gap-1.5 rounded-md border bg-transparent px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
                            >
                                <ChevronLeft className="size-3.5" />
                                Back
                            </button>
                        )}
                        {currentStep === steps.length - 1 ? (
                            <button
                                onClick={completeTour}
                                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                            >
                                Done
                                <Check className="size-3.5" />
                            </button>
                        ) : (
                            <button
                                onClick={nextStep}
                                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                            >
                                Next
                                <ChevronRight className="size-3.5" />
                            </button>
                        )}
                    </div>
                </div>
                <p className="mt-3 text-center text-xs text-muted-foreground">
                    Step {currentStep + 1} of {steps.length}
                </p>
            </div>
        </div>
    );

    return createPortal(portalContent, document.body);
}

function getTooltipPosition(
    position: TourStep['position'],
    targetRect: DOMRect,
): React.CSSProperties {
    const offset = 12;
    const tooltipWidth = 320;
    const tooltipHeight = 200;

    switch (position) {
        case 'top':
            return {
                top: targetRect.top - tooltipHeight - offset,
                left: targetRect.left + targetRect.width / 2 - tooltipWidth / 2,
            };
        case 'bottom':
            return {
                top: targetRect.bottom + offset,
                left: targetRect.left + targetRect.width / 2 - tooltipWidth / 2,
            };
        case 'left':
            return {
                top: targetRect.top + targetRect.height / 2 - tooltipHeight / 2,
                left: targetRect.left - tooltipWidth - offset,
            };
        case 'right':
            return {
                top: targetRect.top + targetRect.height / 2 - tooltipHeight / 2,
                left: targetRect.right + offset,
            };
        case 'center':
        default:
            return {
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
            };
    }
}

export function useTour(tourKey: string) {
    const [hasCompleted, setHasCompleted] = useState(false);

    useEffect(() => {
        const stored = localStorage.getItem(tourKey);
        if (stored) {
            try {
                setHasCompleted(JSON.parse(stored).includes(tourKey));
            } catch {}
        }
    }, [tourKey]);

    const startTour = useCallback(() => {
        setHasCompleted(false);
        localStorage.removeItem(tourKey);
    }, [tourKey]);

    const resetTour = useCallback(() => {
        setHasCompleted(false);
        localStorage.removeItem(tourKey);
    }, [tourKey]);

    return { hasCompleted, startTour, resetTour };
}

interface ContextualHelpProps {
    title: string;
    content: React.ReactNode;
    trigger?: 'hover' | 'click';
    position?: 'top' | 'bottom' | 'left' | 'right';
    className?: string;
}

export function ContextualHelp({
    title,
    content,
    trigger = 'hover',
    position = 'top',
    className,
}: ContextualHelpProps) {
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                triggerRef.current &&
                !triggerRef.current.contains(event.target as Node)
            ) {
                if (
                    popoverRef.current &&
                    !popoverRef.current.contains(event.target as Node)
                ) {
                    setIsOpen(false);
                }
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () =>
            document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className={cn('relative inline-flex', className)}>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => trigger === 'click' && setIsOpen(!isOpen)}
                onMouseEnter={() => trigger === 'hover' && setIsOpen(true)}
                onMouseLeave={() => trigger === 'hover' && setIsOpen(false)}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                aria-label={`Help: ${title}`}
                aria-expanded={isOpen}
                aria-haspopup="dialog"
            >
                <HelpCircle className="size-4" />
            </button>
            {isOpen && (
                <div
                    ref={popoverRef}
                    onMouseEnter={() => setIsOpen(true)}
                    onMouseLeave={() => setIsOpen(false)}
                    className={cn(
                        'absolute z-50 w-72 max-w-[90vw] rounded-lg border bg-popover p-3 shadow-lg',
                        position === 'top' &&
                            'bottom-full left-1/2 mb-2 -translate-x-1/2',
                        position === 'bottom' &&
                            'top-full left-1/2 mt-2 -translate-x-1/2',
                        position === 'left' &&
                            'top-1/2 right-full mr-2 -translate-y-1/2',
                        position === 'right' &&
                            'top-1/2 left-full ml-2 -translate-y-1/2',
                    )}
                    role="dialog"
                    aria-label={title}
                >
                    <h4 className="text-sm font-semibold">{title}</h4>
                    <div className="mt-1 text-sm text-popover-foreground">
                        {content}
                    </div>
                </div>
            )}
        </div>
    );
}
