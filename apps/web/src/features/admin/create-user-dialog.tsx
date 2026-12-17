import { zodResolver } from "@hookform/resolvers/zod";
import { APP_NAME } from "@/constants";
import {
  passwordMinLength,
  userCreateSchema,
  type UserCreate,
} from "@parlot/contracts";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateUser } from "./use-admin-users";

const emptyForm = {
  email: "",
  displayName: "",
  role: "learner",
  password: "",
} as const satisfies UserCreate;

function CreateUserForm({ onDone }: { onDone: () => void }) {
  const { create, pending } = useCreateUser();
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    subscribe,
    formState: { errors },
  } = useForm<UserCreate>({
    resolver: zodResolver(userCreateSchema),
    defaultValues: emptyForm,
  });

  // A server message about the last submission goes away once the form is edited.
  useEffect(() => {
    return subscribe({
      formState: { values: true },
      callback: () => {
        clearErrors("root");
      },
    });
  }, [subscribe, clearErrors]);

  const onSubmit = handleSubmit(async (values) => {
    const result = await create(values);
    if (result.ok) {
      toast.success(`${result.value.email} can now sign in.`);
      onDone();
      return;
    }
    if (result.error.code === "conflict")
      setError(
        "email",
        { message: result.error.message },
        { shouldFocus: true },
      );
    else
      setError("root", {
        message:
          result.error.code === "validation_error"
            ? result.error.message
            : "We couldn't create that account. Please try again.",
      });
  });

  const field = (name: keyof UserCreate) =>
    errors[name] ? `${name}-error` : undefined;

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="space-y-4"
    >
      <div className="space-y-2">
        <Label htmlFor="new-email">Email</Label>
        <Input
          id="new-email"
          aria-required="true"
          type="email"
          autoComplete="off"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={field("email")}
          {...register("email")}
        />
        {errors.email && (
          <p id="email-error" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-displayName">Display name</Label>
        <Input
          id="new-displayName"
          aria-required="true"
          autoComplete="off"
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={field("displayName")}
          {...register("displayName")}
        />
        {errors.displayName && (
          <p id="displayName-error" className="text-sm text-destructive">
            {errors.displayName.message}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-role">Role</Label>
        <select
          id="new-role"
          className="h-9 w-full rounded-md border pointer-coarse:h-11 bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          {...register("role")}
        >
          <option value="learner">Learner</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-password">Password</Label>
        <Input
          id="new-password"
          aria-required="true"
          type="password"
          autoComplete="new-password"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={`new-password-hint${errors.password ? " password-error" : ""}`}
          {...register("password")}
        />
        <p id="new-password-hint" className="text-xs text-muted-foreground">
          At least {passwordMinLength} characters. Share it with them yourself;{" "}
          {APP_NAME} doesn&apos;t show it again.
        </p>
        {errors.password && (
          <p id="password-error" className="text-sm text-destructive">
            {errors.password.message}
          </p>
        )}
      </div>
      {errors.root && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create user"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The form lives inside the dialog content, so closing it discards every value. */
export function CreateUserDialog() {
  const [open, setOpen] = useState(false);
  // Each open form gets its own number, so a request finishing after the
  // dialog was closed and reopened cannot close the newer form.
  const latestForm = useRef(0);
  const [formId, setFormId] = useState(0);
  const changeOpen = (next: boolean) => {
    if (next) {
      latestForm.current += 1;
      setFormId(latestForm.current);
    }
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden="true" />
          Create user
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create user</DialogTitle>
          <DialogDescription>
            The account is active right away and can sign in with this password.
          </DialogDescription>
        </DialogHeader>
        <CreateUserForm
          key={formId}
          onDone={() => {
            if (latestForm.current === formId) setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
