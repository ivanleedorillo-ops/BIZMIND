import { router } from '@inertiajs/react';
import { Check, Copy, MailPlus } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { csrfHeaders } from '@/lib/csrf';
import { workflowTime } from '@/lib/workflow-display';

export type Invitation = {
    id: number;
    email: string;
    role: 'staff' | 'viewer';
    expires_at: string;
    revoke_url: string;
};

type Receipt = { url: string; email: string };

export default function BusinessInvitations({
    url,
    pending,
}: {
    url: string;
    pending: Paginated<Invitation>;
}) {
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<'staff' | 'viewer'>('viewer');
    const [issued, setIssued] = useState<Receipt | null>(null);
    const [processing, setProcessing] = useState(false);
    const [revoking, setRevoking] = useState<number | null>(null);
    const [confirmRevoke, setConfirmRevoke] = useState<Invitation | null>(null);
    const [copied, setCopied] = useState(false);
    const [errors, setErrors] = useState<Record<string, string[]>>({});

    async function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setProcessing(true);
        setIssued(null);
        setErrors({});
        setCopied(false);
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...csrfHeaders(),
                },
                body: JSON.stringify({ email, role }),
            });
            if (response.status === 422) {
                const body: { errors: Record<string, string[]> } =
                    await response.json();
                setErrors(body.errors);
                return;
            }
            if (!response.ok || response.status !== 201)
                throw new Error('Invitation request failed.');
            const receipt: Receipt = await response.json();
            setIssued(receipt);
            setEmail('');
            router.reload({ only: ['invitations'] });
        } catch {
            setErrors({
                invitation: [
                    'The invitation could not be created. Refresh the page and try again.',
                ],
            });
        } finally {
            setProcessing(false);
        }
    }

    async function copy() {
        if (!issued) return;
        try {
            await navigator.clipboard.writeText(issued.url);
            setCopied(true);
        } catch {
            const field =
                document.querySelector<HTMLInputElement>('#invitation-link');
            field?.focus();
            field?.select();
        }
    }

    function revoke(invitation: Invitation) {
        setRevoking(invitation.id);
        router.delete(invitation.revoke_url, {
            preserveScroll: true,
            onSuccess: () => {
                if (issued?.email === invitation.email) setIssued(null);
                setConfirmRevoke(null);
            },
            onFinish: () => setRevoking(null),
        });
    }

    return (
        <section
            aria-labelledby="invite-member"
            className="pixel-panel space-y-5 p-4 md:p-5"
        >
            <div>
                <h2 id="invite-member" className="text-lg font-semibold">
                    Invite a teammate
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    Create a single-use link for a staff member or viewer. Links
                    expire after seven days.
                </p>
            </div>
            <form
                onSubmit={create}
                className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]"
            >
                <div className="space-y-2">
                    <Label htmlFor="invite-email">Email address</Label>
                    <Input
                        type="email"
                        id="invite-email"
                        required
                        maxLength={255}
                        placeholder="teammate@company.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                    <InputError message={errors.email?.[0]} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="invite-role">Role</Label>
                    <select
                        id="invite-role"
                        value={role}
                        onChange={(event) =>
                            setRole(
                                event.target.value === 'staff'
                                    ? 'staff'
                                    : 'viewer',
                            )
                        }
                        className="pixel-select"
                    >
                        <option value="viewer">Viewer</option>
                        <option value="staff">Staff</option>
                    </select>
                    <InputError message={errors.role?.[0]} />
                </div>
                <Button
                    type="submit"
                    disabled={processing}
                    className="self-start sm:mt-6"
                >
                    <MailPlus aria-hidden="true" /> Create invitation
                </Button>
            </form>
            <InputError message={errors.invitation?.[0]} />
            {issued && (
                <div className="pixel-callout pixel-callout-success space-y-2">
                    <Label htmlFor="invitation-link">
                        Share this link privately with {issued.email}
                    </Label>
                    <div className="flex gap-2">
                        <Input
                            id="invitation-link"
                            readOnly
                            value={issued.url}
                            onFocus={(event) => event.target.select()}
                        />
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => void copy()}
                        >
                            {copied ? (
                                <>
                                    <Check aria-hidden="true" /> Copied
                                </>
                            ) : (
                                <>
                                    <Copy aria-hidden="true" /> Copy link
                                </>
                            )}
                        </Button>
                    </div>
                    {copied && (
                        <p
                            role="status"
                            className="text-xs text-muted-foreground"
                        >
                            Invitation link copied.
                        </p>
                    )}
                </div>
            )}
            <div className="space-y-2 border-t pt-4">
                <h3 className="text-sm font-semibold">Pending invitations</h3>
                {pending.data.length ? (
                    <ul className="divide-y">
                        {pending.data.map((invitation) => (
                            <li
                                key={invitation.id}
                                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                            >
                                <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-medium break-all">
                                            {invitation.email}
                                        </p>
                                        <StatusBadge
                                            label={invitation.role}
                                            status={invitation.role}
                                        />
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Expires{' '}
                                        {workflowTime(invitation.expires_at)}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={revoking === invitation.id}
                                    onClick={() => setConfirmRevoke(invitation)}
                                >
                                    Revoke
                                </Button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        There are no pending invitations on this page.
                    </p>
                )}
                <BusinessPagination page={pending} />
            </div>
            <Dialog
                open={confirmRevoke !== null}
                onOpenChange={(open) => {
                    if (!open) setConfirmRevoke(null);
                }}
            >
                <DialogContent>
                    <DialogTitle>Revoke invitation?</DialogTitle>
                    <DialogDescription>
                        The pending invitation link for{' '}
                        {confirmRevoke?.email ?? 'this teammate'} will stop
                        working immediately.
                    </DialogDescription>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={revoking !== null}
                            >
                                Keep link
                            </Button>
                        </DialogClose>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={revoking !== null}
                            onClick={() =>
                                confirmRevoke && revoke(confirmRevoke)
                            }
                        >
                            Revoke invitation
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}
