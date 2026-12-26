import eslint from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: [
      "packages/**/*.{ts,mjs}",
      "contracts/src/**/*.ts",
      "scripts/**/*.mjs",
      "apps/demo-nextjs/**/*.{ts,tsx,mjs}",
    ],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
);
