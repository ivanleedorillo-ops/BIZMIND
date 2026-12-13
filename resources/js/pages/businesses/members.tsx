import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import type { FormEvent } from 'react';
import BusinessInvitations from '@/components/businesses/business-invitations';
import type { Invitation } from '@/components/businesses/business-invitations';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';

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

function MemberRow({ member, roles }: { member: Member; roles: string[] }) {
    const form = useForm({ role: member.role });

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.patch(member.update_url, { preserveScroll: true });
    }

    function remove() {
        if (window.confirm(`Remove ${member.name} from this business?`)) {
            form.delete(member.update_url, { preserveScroll: true });
        }
    }

    return (
        <li className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
            <div className="min-w-0">
                <span className="font-medium break-words">
                    {member.name}
                    {member.is_self && ' (you)'}
                </span>
                <p className="text-sm break-all text-muted-foreground">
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
                        className="h-8 rounded-md border border-input bg-background px-2 text-sm capitalize focus-visible:outline-2"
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
                        onClick={remove}
                    >
                        Remove
                    </Button>
                </div>
                <div id={`member-error-${member.id}`}>
                    <InputError message={form.errors.role} />
                </div>
            </form>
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
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />{' '}
                {business.name}
            </Link>
            <div>
                <h1 className="pixel-heading">Members</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    Manage access for current members. Each business needs at
                    least one owner.
                </p>
            </div>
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
