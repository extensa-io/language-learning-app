import type { ApiKeyProvider, ApiKeyPut } from "@parlot/contracts";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { providerLabels } from "./providers";
import { useSaveApiKey } from "./use-ai-access";

/**
 * Add or replace a key. The only client rule is "not empty"; the backend
 * judges the rest. The value is cleared after a save and never stored.
 */
export function KeyForm({
  provider,
  submitLabel,
  onSaved,
  onCancel,
}: {
  provider: ApiKeyProvider;
  submitLabel: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const { save, pending } = useSaveApiKey();
  const [visible, setVisible] = useState(false);
  const label = providerLabels[provider];
  const inputId = `${provider}-key`;
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ApiKeyPut>({ defaultValues: { key: "" } });
  const errorId = `${inputId}-error`;

  const onSubmit = handleSubmit(async ({ key }) => {
    const result = await save(provider, { key });
    if (result.ok) {
      reset({ key: "" });
      setVisible(false);
      onSaved();
      return;
    }
    const message =
      result.error.code === "validation_error"
        ? result.error.message
        : result.error.code === "network_error"
          ? result.error.message
          : "We couldn't save that key. Please try again.";
    setError("key", { message }, { shouldFocus: true });
  });

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="space-y-3"
    >
      <div className="space-y-2">
        <Label htmlFor={inputId}>{label} API key</Label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            type={visible ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            readOnly={pending === provider}
            aria-invalid={errors.key ? true : undefined}
            aria-describedby={errors.key ? errorId : undefined}
            {...register("key", {
              validate: (value) => value.trim() !== "" || "Enter your API key.",
            })}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={visible ? `Hide ${label} key` : `Show ${label} key`}
            aria-pressed={visible}
            onClick={() => {
              setVisible((value) => !value);
            }}
          >
            {visible ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </Button>
        </div>
        {errors.key && (
          <p id={errorId} className="text-sm text-destructive">
            {errors.key.message}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending === provider}>
          {pending === provider ? "Saving…" : submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            disabled={pending === provider}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
