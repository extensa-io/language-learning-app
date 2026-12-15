import { zodResolver } from "@hookform/resolvers/zod";
import { meUpdateSchema, type MeUpdate } from "@parlot/contracts";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/features/auth/use-me";
import { useUpdateProfile } from "./use-profile";

function ProfileForm({
  email,
  displayName,
}: {
  email: string;
  displayName: string;
}) {
  const update = useUpdateProfile();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<MeUpdate>({
    resolver: zodResolver(meUpdateSchema),
    defaultValues: { displayName },
  });

  const onSubmit = handleSubmit(async (values) => {
    const outcome = await update.mutateAsync(values);
    if (outcome.kind === "saved") {
      reset({ displayName: outcome.me.user.displayName });
      toast.success("Your profile is saved.");
    } else if (outcome.kind === "failed") {
      if (outcome.error.code === "validation_error")
        setError(
          "displayName",
          { message: outcome.error.message },
          { shouldFocus: true },
        );
      else toast.error("We couldn't save your changes. Please try again.");
    }
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="space-y-4"
    >
      <div className="space-y-2">
        <Label htmlFor="displayName">Display name</Label>
        <Input
          id="displayName"
          autoComplete="name"
          readOnly={update.isPending}
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={
            errors.displayName ? "displayName-error" : undefined
          }
          {...register("displayName")}
        />
        {errors.displayName && (
          <p id="displayName-error" className="text-sm text-destructive">
            {errors.displayName.message}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" value={email} readOnly aria-readonly="true" />
        <p className="text-sm text-muted-foreground">
          Your email is how you sign in and can't be changed here.
        </p>
      </div>
      <Button type="submit" disabled={!isDirty || update.isPending}>
        {update.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

export function ProfileTab() {
  const { state } = useMe();
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <h2 className="text-xl font-semibold">Profile</h2>
      </CardHeader>
      <CardContent>
        {state.kind === "signed-in" && (
          <ProfileForm
            key={state.me.user.id}
            email={state.me.user.email}
            displayName={state.me.user.displayName}
          />
        )}
      </CardContent>
    </Card>
  );
}
