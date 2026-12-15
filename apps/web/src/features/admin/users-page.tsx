import type { UserSummary } from "@parlot/contracts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMe } from "@/features/auth/use-me";
import { useMediaQuery } from "@/lib/use-media-query";
import { NotFoundPage } from "@/routes/not-found";
import { CreateUserDialog } from "./create-user-dialog";
import { RoleControl, SharedKeySwitch, StatusControl } from "./user-controls";
import { useAdminUsers } from "./use-admin-users";

const roleLabels = { admin: "Admin", learner: "Learner" } as const;

const WIDE_QUERY = "(min-width: 768px)";

function StatusBadge({ status }: { status: UserSummary["status"] }) {
  return (
    <Badge variant={status === "active" ? "secondary" : "destructive"}>
      {status === "active" ? "Active" : "Disabled"}
    </Badge>
  );
}

function UsersTable({
  users,
  meId,
}: {
  users: readonly UserSummary[];
  meId: string | undefined;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Name</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Shared key</TableHead>
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell>{user.email}</TableCell>
            <TableCell>{user.displayName}</TableCell>
            <TableCell>{roleLabels[user.role]}</TableCell>
            <TableCell>
              <StatusBadge status={user.status} />
            </TableCell>
            <TableCell>
              <SharedKeySwitch user={user} />
            </TableCell>
            <TableCell>
              <div className="flex flex-wrap items-start gap-2">
                <RoleControl user={user} isSelf={user.id === meId} />
                <StatusControl user={user} isSelf={user.id === meId} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function UserCards({
  users,
  meId,
}: {
  users: readonly UserSummary[];
  meId: string | undefined;
}) {
  return (
    <ul className="space-y-3">
      {users.map((user) => (
        <li key={user.id}>
          <Card>
            <CardContent className="space-y-3">
              <div>
                <p className="font-medium">{user.displayName}</p>
                <p className="text-sm text-muted-foreground">{user.email}</p>
              </div>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Role</dt>
                <dd>{roleLabels[user.role]}</dd>
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge status={user.status} />
                </dd>
                <dt className="text-muted-foreground">Shared key</dt>
                <dd>
                  <SharedKeySwitch user={user} />
                </dd>
              </dl>
              <div className="flex flex-wrap items-start gap-2">
                <RoleControl user={user} isSelf={user.id === meId} />
                <StatusControl user={user} isSelf={user.id === meId} />
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function AdminUsersPage() {
  const { state } = useMe();
  const { users, isLoading, error, retry } = useAdminUsers();
  const isWide = useMediaQuery(WIDE_QUERY);
  const meId = state.kind === "signed-in" ? state.me.user.id : undefined;

  if (error?.code === "forbidden") return <NotFoundPage />;

  return (
    // Keyed by the signed-in admin, so open dialogs are dropped if another
    // tab signs in as someone else.
    <section key={meId ?? "signed-out"} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Users</h1>
        <CreateUserDialog />
      </div>
      {isLoading && (
        <div role="status" aria-label="Loading users" className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      {error && (
        <div role="alert" className="space-y-2">
          <p>We couldn&apos;t load the users.</p>
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {users &&
        (isWide ? (
          <UsersTable users={users} meId={meId} />
        ) : (
          <UserCards users={users} meId={meId} />
        ))}
    </section>
  );
}
