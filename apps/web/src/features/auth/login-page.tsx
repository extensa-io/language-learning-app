import { zodResolver } from "@hookform/resolvers/zod";
import { loginRequestSchema, type LoginRequest } from "@parlot/contracts";
import { Eye, EyeOff } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_NAME } from "@/constants";
import type { ApiClientErrorCode } from "@/lib/api";
import { shouldStartMocks } from "@/mocks/mock-flag";
import { safeReturnPath } from "./return-path";
import { useLogin } from "./session";
import type { LoginLocationState } from "./session-events";
import { useMe } from "./use-me";

// Loaded only in development builds: the bundler drops this branch in production.
const DevSignIn = import.meta.env.DEV
  ? lazy(() =>
      import("@/mocks/dev-sign-in").then((m) => ({ default: m.DevSignIn })),
    )
  : null;

const failureMessages: Partial<Record<ApiClientErrorCode, string>> = {
  unauthenticated: "That email and password don't match. Please try again.",
  rate_limited: "Too many attempts. Please wait a minute and try again.",
  network_error: `We can't reach ${APP_NAME} right now. Check your connection and try again.`,
};
const genericFailure = "Something went wrong. Please try again.";

function readLocationState(value: unknown): LoginLocationState {
  if (typeof value !== "object" || value === null) return {};
  const from = "from" in value ? value.from : undefined;
  const expired = "expired" in value ? value.expired : undefined;
  return {
    ...(typeof from === "string" ? { from } : {}),
    ...(expired === true ? { expired: true } : {}),
  };
}

export function LoginPage() {
  const location = useLocation();
  const locationState = readLocationState(location.state);
  const { state } = useMe();
  const login = useLogin();
  const [showPassword, setShowPassword] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: "", password: "" },
  });

  if (state.kind === "signed-in")
    return <Navigate to={safeReturnPath(locationState.from)} replace />;

  async function submit(values: LoginRequest): Promise<void> {
    setFailure(null);
    const result = await login.mutateAsync(values);
    if (!result.ok)
      setFailure(failureMessages[result.error.code] ?? genericFailure);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <p className="text-sm font-medium text-muted-foreground">
            {APP_NAME}
          </p>
          <h1 className="text-2xl font-semibold">Sign in</h1>
        </CardHeader>
        <CardContent className="space-y-4">
          {locationState.expired === true && (
            <p role="status" className="text-sm text-muted-foreground">
              Please sign in again.
            </p>
          )}
          <form
            noValidate
            onSubmit={(event) => {
              void handleSubmit(submit)(event);
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "email-error" : undefined}
                {...register("email")}
              />
              {errors.email && (
                <p id="email-error" className="text-sm text-destructive">
                  Enter a valid email address.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="flex gap-2">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={
                    errors.password ? "password-error" : undefined
                  }
                  {...register("password")}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => {
                    setShowPassword((value) => !value);
                  }}
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" />
                  ) : (
                    <Eye aria-hidden="true" />
                  )}
                </Button>
              </div>
              {errors.password && (
                <p id="password-error" className="text-sm text-destructive">
                  Enter your password.
                </p>
              )}
            </div>
            {failure !== null && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={login.isPending}>
              {login.isPending ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          {DevSignIn !== null && shouldStartMocks(import.meta.env) && (
            <Suspense fallback={null}>
              <DevSignIn
                disabled={login.isPending}
                onSignIn={(values) => {
                  void submit(values);
                }}
              />
            </Suspense>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
