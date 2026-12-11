import { useContext } from "react";
import { AppError } from "@/lib/app-error";
import { ThemeContext, type ThemeContextValue } from "./theme-context";

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new AppError("useTheme must be used inside ThemeProvider");
  return value;
}
