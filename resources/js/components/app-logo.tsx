import AppLogoIcon from '@/components/app-logo-icon';
import type { BrandVariant } from '@/components/app-logo-icon';
import { cn } from '@/lib/utils';

export default function AppLogo({
    size = 'md',
    variant = 'primary',
    className,
}: {
    size?: 'sm' | 'md' | 'lg';
    variant?: BrandVariant;
    className?: string;
}) {
    const iconSize =
        size === 'sm' ? 'size-6' : size === 'lg' ? 'size-9' : 'size-7';
    const textSize =
        size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm';

    return (
        <span className={cn('inline-flex items-center gap-2', className)}>
            <AppLogoIcon variant={variant} className={iconSize} />
            <span className={cn('pixel-wordmark truncate', textSize)}>
                BIZMIND
            </span>
        </span>
    );
}
