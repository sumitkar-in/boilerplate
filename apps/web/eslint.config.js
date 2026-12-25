import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  // apiFetch turns `body` into JSON itself; doing it first sends the server a string it rejects.
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name=/^api(Fetch|Download|FetchStream)$/] Property[key.name='body'] > CallExpression[callee.object.name='JSON']",
          message: "Pass the object as body: apiFetch serialises it.",
        },
      ],
    },
  },
  // shadcn/ui components intentionally export both components and variant
  // helpers (e.g. buttonVariants, badgeVariants) from the same file.
  // Disable react-refresh/only-export-components for these UI primitives.
  {
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
]);
