import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // Regras do projeto: nunca `any`, nunca `as`.
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/no-non-null-assertion": "error",
      // Exports nomeados apenas.
      "no-restricted-syntax": [
        "error",
        { selector: "ExportDefaultDeclaration", message: "Use exports nomeados." }
      ]
    }
  },
  {
    // Arquivos de configuração de ferramentas exigem export default.
    files: ["**/*.config.{js,ts}", "eslint.config.js"],
    rules: { "no-restricted-syntax": "off" }
  },
  {
    // Service worker do app instalável: roda no navegador, fora do React.
    files: ["**/public/sw.js"],
    languageOptions: {
      globals: { self: "readonly", caches: "readonly", fetch: "readonly", URL: "readonly", Promise: "readonly" }
    }
  }
);
