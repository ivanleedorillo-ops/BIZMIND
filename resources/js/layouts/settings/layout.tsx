import { Link } from '@inertiajs/react';
import { Palette, ShieldCheck, UserRound } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { Button } from '@/components/ui/button';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { edit as editAppearance } from '@/routes/appearance';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';

const tabs = [
    { title: 'Profile', href: edit(), Icon: UserRound },
    { title: 'Security', href: editSecurity(), Icon: ShieldCheck },
    { title: 'Appearance', href: editAppearance(), Icon: Palette },
];

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentUrl } = useCurrentUrl();

    return (
        <div className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6 md:py-8">
            <p className="pixel-heading mb-5">Account settings</p>
            <div className="grid gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
                <nav
                    aria-label="Account settings"
                    className="pixel-panel flex h-fit flex-wrap gap-1 p-2 lg:flex-col"
                >
                    {tabs.map(({ title, href, Icon }) => (
                        <Button
                            key={title}
                            size="sm"
                            variant="ghost"
                            asChild
                            className="pixel-tab justify-start lg:w-full"
                        >
                            <Link
                                href={href}
                                aria-current={
                                    isCurrentUrl(href) ? 'page' : undefined
                                }
                            >
                                <Icon aria-hidden="true" />
                                {title}
                            </Link>
                        </Button>
                    ))}
                </nav>
                <section className="pixel-panel min-w-0 p-5 md:p-8">
                    <div className="max-w-2xl space-y-8">{children}</div>
                </section>
            </div>
        </div>
    );
}
