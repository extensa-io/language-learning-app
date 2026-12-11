import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

// Default exports are allowed only where a framework requires them:
// Vercel function entrypoints in api/ and tool config files.
const defaultExportAllowed = ["api/**", "**/*.config.{ts,mts,js,mjs}"];

export default defineConfig(
  globalIgnores([
    "**/node_modules/",
    "**/dist/",
    "**/dev-dist/",
    "**/coverage/",
    ".specs/",
    ".assets/",
    "assets/",
    "services/",
    "scripts/coordination/",
    "data/",
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: globals.node,
    },
    rules: {
      "no-restricted-exports": [
        "error",
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
    },
  },
  {
    files: defaultExportAllowed,
    rules: { "no-restricted-exports": "off" },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [
      reactHooks.configs.flat["recommended-latest"],
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
  },
);
