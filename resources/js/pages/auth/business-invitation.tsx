import { Head, Link, router, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';

function readToken(key: string): string {
    if (typeof window === 'undefined') return '';
    const fromLink = new URLSearchParams(window.location.hash.slice(1)).get(
        'token',
    );
    if (fromLink) return fromLink;
    try {
        return window.sessionStorage.getItem(key) ?? '';
    } catch {
        return '';
    }
}

export default function BusinessInvitation({
    code,
    signedIn,
    verified,
    details,
    acceptUrl,
}: {
    code: string;
    signedIn: boolean;
    verified: boolean;
    details: { business: string; role: 'staff' | 'viewer' } | null;
    acceptUrl: string;
}) {
    const key = `bizmind:invitation:${code}`;
    const [token] = useState(() => readToken(key));
    const form = useForm({ invitation_token: token });

    useEffect(() => {
        if (!/^[0-9a-f]{64}$/.test(token)) return;
        try {
            window.sessionStorage.setItem(key, token);
            if (window.location.hash) {
                window.history.replaceState(
                    window.history.state,
                    '',
                    window.location.pathname + window.location.search,
                );
            }
        } catch {
            // A browser that blocks session storage can still accept the original link.
        }
    }, [key, token]);

    function accept(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.post(acceptUrl, {
            onSuccess: () => {
                try {
                    window.sessionStorage.removeItem(key);
                } catch {
                    // There is no saved token to remove.
                }
            },
        });
    }

    return (
        <>
            <Head title="Business invitation" />
            {!signedIn ? (
                <div className="space-y-4 text-sm">
                    <p>
                        Use the email address that received the invitation. Keep
                        this tab open if you need to verify your email.
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button asChild>
                            <Link href="/login">Sign in</Link>
                        </Button>
                        <Button asChild variant="outline">
                            <Link href="/register">Create an account</Link>
                        </Button>
                    </div>
                </div>
            ) : !verified ? (
                <div className="space-y-4 text-sm">
                    <p>Verify your email address to accept this invitation.</p>
                    <Button asChild>
                        <Link href="/email/verify">Verify email</Link>
                    </Button>
                </div>
            ) : details && /^[0-9a-f]{64}$/.test(token) ? (
                <form onSubmit={accept} className="space-y-4">
                    <p className="text-sm">
                        Join <strong>{details.business}</strong> as{' '}
                        <strong>{details.role}</strong>.
                    </p>
                    <InputError message={form.errors.invitation_token} />
                    <Button type="submit" disabled={form.processing}>
                        Accept invitation
                    </Button>
                </form>
            ) : (
                <div className="space-y-3 text-sm">
                    <p>
                        Open the latest full invitation link while signed in
                        with the invited email address.
                    </p>
                    <Button asChild variant="outline">
                        <Link href="/businesses">Your businesses</Link>
                    </Button>
                </div>
            )}
            {signedIn && (
                <Link
                    href="/logout"
                    method="post"
                    as="button"
                    onSuccess={() => router.get(acceptUrl)}
                    className="mt-5 w-fit text-sm text-muted-foreground underline underline-offset-4"
                >
                    Sign out to switch accounts
                </Link>
            )}
        </>
    );
}

BusinessInvitation.layout = {
    title: 'Business invitation',
    description: 'Accept an invitation to join a BIZMIND business.',
};
