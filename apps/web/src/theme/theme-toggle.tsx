import { Monitor, Moon, Sun } from "lucide-react";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { themePreferenceSchema, type ThemePreference } from "./theme";
import { useTheme } from "./use-theme";

const options: readonly {
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}[] = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

/** Theme choice rendered as a radio group inside a dropdown menu. */
export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  return (
    <>
      <DropdownMenuLabel id="theme-toggle-label">Theme</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        aria-labelledby="theme-toggle-label"
        value={preference}
        onValueChange={(value) => {
          const parsed = themePreferenceSchema.safeParse(value);
          if (parsed.success) setPreference(parsed.data);
        }}
      >
        {options.map(({ value, label, Icon }) => (
          <DropdownMenuRadioItem key={value} value={value}>
            <Icon aria-hidden="true" />
            {label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
