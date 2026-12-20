import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** ESLint flat config (Next.js core rules + TypeScript rules). */
const eslintConfig = [
  {
    ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts", "public/**"],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // This app deliberately mirrors external state (open document, dialog
      // request, intersection visibility) into local React state inside effects.
      // The pattern is intentional and guarded, so the compiler heuristic rule
      // would only produce noise here.
      "react-hooks/set-state-in-effect": "off",
    },
  },
];

export default eslintConfig;
