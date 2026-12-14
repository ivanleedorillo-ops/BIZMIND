import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Shield } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import BusinessInvitations from '@/components/businesses/business-invitations';
import type { Invitation } from '@/components/businesses/business-invitations';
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

type Member = {
    id: number;
    name: string;
    email: string;
    role: string;
    is_self: boolean;
    update_url: string;
};
type Props = {
    business: { name: string };
    members: Paginated<Member>;
    businessUrl: string;
    inviteUrl: string;
    invitations: Paginated<Invitation>;
    roles: string[];
};

const roleCapabilities = [
    {
        role: 'owner',
        summary:
            'Manage members, confirm coverage, start analysis, archive or delete business.',
    },
    {
        role: 'staff',
        summary:
            'Upload & commit sales CSVs and manage products and categories.',
    },
    {
        role: 'viewer',
        summary:
            'Read-only access to analytics, forecasts, Headquarters, and published reports.',
    },
];

function MemberRow({ member, roles }: { member: Member; roles: string[] }) {
    const form = useForm({ role: member.role });
    const [confirmOpen, setConfirmOpen] = useState(false);

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.patch(member.update_url, { preserveScroll: true });
    }

    function remove() {
        form.delete(member.update_url, {
            preserveScroll: true,
            onSuccess: () => setConfirmOpen(false),
        });
    }

    return (
        <li className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium break-words">
                        {member.name}
                    </span>
                    {member.is_self && (
                        <span className="rounded-sm border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                            You
                        </span>
                    )}
                    <StatusBadge label={member.role} status={member.role} />
                </div>
                <p className="mt-0.5 text-sm break-all text-muted-foreground">
                    {member.email}
                </p>
            </div>
            <form onSubmit={save} className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        aria-label={`Role for ${member.name}`}
                        value={form.data.role}
                        aria-invalid={!!form.errors.role}
                        aria-describedby={`member-error-${member.id}`}
                        onChange={(event) =>
                            form.setData('role', event.target.value)
                        }
                        className="pixel-select w-auto min-w-28 capitalize"
                    >
                        {roles.map((role) => (
                            <option key={role} value={role}>
                                {role}
                            </option>
                        ))}
                    </select>
                    <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={
                            form.processing || form.data.role === member.role
                        }
                    >
                        Save
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={form.processing}
                        onClick={() => setConfirmOpen(true)}
                    >
                        Remove
                    </Button>
                </div>
                <div id={`member-error-${member.id}`}>
                    <InputError message={form.errors.role} />
                </div>
            </form>
            <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <DialogContent>
                    <DialogTitle>Remove {member.name}?</DialogTitle>
                    <DialogDescription>
                        {member.name} ({member.email}) will immediately lose
                        access to {member.is_self ? 'this' : 'the'} business
                        workspace and AI Headquarters.
                    </DialogDescription>
                    <InputError message={form.errors.role} />
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={form.processing}
                            >
                                Cancel
                            </Button>
                        </DialogClose>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={form.processing}
                            onClick={remove}
                        >
                            Remove member
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </li>
    );
}

export default function BusinessMembers({
    business,
    members,
    businessUrl,
    inviteUrl,
    invitations,
    roles,
}: Props) {
    return (
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12">
            <Head title="Business members" />
            <Link
                href={businessUrl}
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />{' '}
                {business.name}
            </Link>
            <header className="border-b pb-4">
                <h1 className="pixel-heading">Members</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    Manage access for current members. Each business needs at
                    least one owner.
                </p>
            </header>
            <section
                aria-label="Role permissions"
                className="pixel-panel grid gap-3 p-4 sm:grid-cols-3"
            >
                {roleCapabilities.map(({ role, summary }) => (
                    <div key={role} className="space-y-1 text-xs">
                        <div className="flex items-center gap-1.5">
                            <Shield
                                aria-hidden="true"
                                className="size-3.5 text-muted-foreground"
                            />
                            <StatusBadge label={role} status={role} />
                        </div>
                        <p className="text-muted-foreground">{summary}</p>
                    </div>
                ))}
            </section>
            <ul className="pixel-panel divide-y">
                {members.data.map((member) => (
                    <MemberRow
                        key={`${member.id}-${member.role}`}
                        member={member}
                        roles={roles}
                    />
                ))}
            </ul>
            <BusinessPagination page={members} />
            <BusinessInvitations url={inviteUrl} pending={invitations} />
        </div>
    );
}
