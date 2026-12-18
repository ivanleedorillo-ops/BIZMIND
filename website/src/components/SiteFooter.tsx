import { BrandLogo } from '@/components/BrandMark';
import { REPO_URL, repoBlob } from '@/lib/assets';

export function SiteFooter() {
    return (
        <footer className="border-t bg-card py-6 text-xs text-muted-foreground">
            <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 sm:px-6 md:flex-row md:items-center md:px-10">
                <div className="space-y-1">
                    <BrandLogo size="sm" />
                    <p>
                        BIZMIND — AI-Powered Business Intelligence ·{' '}
                        <strong className="font-semibold text-foreground">
                            Imagine, Plan, Build.
                        </strong>
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <a
                        href={REPO_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-4 hover:text-foreground hover:underline"
                    >
                        GitHub
                    </a>
                    <a
                        href={repoBlob('LICENSE')}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-4 hover:text-foreground hover:underline"
                    >
                        Apache-2.0
                    </a>
                    <a
                        href={repoBlob('THIRD_PARTY_LICENSES.md')}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-4 hover:text-foreground hover:underline"
                    >
                        Third-Party Licenses
                    </a>
                    <a
                        href={repoBlob('SECURITY.md')}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-4 hover:text-foreground hover:underline"
                    >
                        Security
                    </a>
                    <span>
                        Maintained by{' '}
                        <a
                            href="https://github.com/ivanleedorillo-ops"
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-foreground underline-offset-4 hover:underline"
                        >
                            Ivan Lee DOrillo
                        </a>
                    </span>
                </div>
            </div>
        </footer>
    );
}
