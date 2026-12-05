import { ROLE_LABELS, type SystemUser } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CircleCheck, CircleMinus, KeyRound, Users } from "lucide-react";
import { useState } from "react";
import { Link, useNavigation, useSearchParams } from "react-router";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { useToast } from "../../../components/ui/toastContext";
import { usersListQuery, usersParamsFrom } from "../api/users.queries";
import { GiveAccessDialog } from "../components/GiveAccessDialog";
import { RemoveAccessDialog } from "../components/RemoveAccessDialog";
import { UserActions } from "../components/UserActions";
import "./UsersPage.css";

type AccessFilter = "all" | "enabled" | "disabled";
type Pending = { kind: "give" | "remove"; user: SystemUser } | null;

const FILTERS = [
  { value: "all", label: "Everyone" },
  { value: "enabled", label: "Can sign in" },
  { value: "disabled", label: "No login" },
] as const;

export function UsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = usersParamsFrom(searchParams);
  const { data } = useSuspenseQuery(usersListQuery(params));
  const navigation = useNavigation();
  const toast = useToast();
  const [pending, setPending] = useState<Pending>(null);

  function setParam(name: string, value: string | undefined) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setSearchParams(next, { replace: name !== "page", preventScrollReset: name !== "page" });
  }

  function finish(message: string) {
    setPending(null);
    if (message) toast.success(message);
  }

  const columns: Column<SystemUser>[] = [
    {
      key: "name",
      header: "Name",
      primary: true,
      cell: (user) => (
        <Link to={`/staff/${user.id}`} className="users-page__name" viewTransition>
          <strong>{user.name}</strong>
          <span className="num">{user.phone}</span>
        </Link>
      ),
    },
    { key: "role", header: "Role", cell: (user) => <Chip>{ROLE_LABELS[user.role]}</Chip> },
    { key: "email", header: "Email", cell: (user) => user.email ?? <span className="users-page__muted">None</span> },
    {
      key: "login",
      header: "Sign in",
      cell: (user) =>
        user.has_login ? (
          <Chip tone="success" icon={CircleCheck}>Can sign in</Chip>
        ) : (
          <Chip icon={CircleMinus}>No login</Chip>
        ),
    },
    {
      key: "actions",
      header: "Action",
      align: "end",
      cell: (user) => (
        <UserActions user={user} onGive={() => setPending({ kind: "give", user })} onRemove={() => setPending({ kind: "remove", user })} />
      ),
    },
  ];

  return (
    <div className="users-page">
      <PageHeader title="Staff logins" description="Choose who can sign in to this app. Helpers never get a login." />

      <div className="users-page__filters">
        <SearchBox label="Search staff" placeholder="Search by name, email or phone" value={params.search ?? ""} onSearch={(value) => setParam("search", value)} />
        <SegmentedControl<AccessFilter>
          label="Show"
          value={params.access ?? "all"}
          options={FILTERS}
          onChange={(value) => setParam("access", value === "all" ? undefined : value)}
        />
      </div>

      {data.rows.length === 0 ? (
        <EmptyState icon={params.search ? Users : KeyRound} title="No staff match">
          Try a different name, or choose “Everyone”.
        </EmptyState>
      ) : (
        <DataTable
          caption="Staff and their sign-in access"
          columns={columns}
          rows={data.rows}
          rowKey={(user) => user.id}
          busy={navigation.state === "loading"}
        />
      )}

      <Pagination pagination={data.pagination} onPageChange={(page) => setParam("page", String(page))} />

      {pending?.kind === "give" && <GiveAccessDialog key={pending.user.id} user={pending.user} onDone={finish} />}
      {pending?.kind === "remove" && <RemoveAccessDialog key={pending.user.id} user={pending.user} onDone={finish} />}
    </div>
  );
}
