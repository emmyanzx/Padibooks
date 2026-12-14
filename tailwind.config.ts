import type { Config } from "tailwindcss";

const withAlpha = (token: string) => `rgb(var(${token}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: withAlpha("--bg-rgb"),
        surface: withAlpha("--surface-rgb"),
        "surface-muted": withAlpha("--surface-muted-rgb"),
        "surface-ink": withAlpha("--surface-ink-rgb"),
        ink: withAlpha("--text-rgb"),
        "ink-muted": withAlpha("--text-muted-rgb"),
        "on-ink": withAlpha("--text-on-ink-rgb"),
        "on-ink-muted": withAlpha("--text-on-ink-muted-rgb"),
        line: withAlpha("--line-rgb"),
        "line-strong": withAlpha("--line-strong-rgb"),
        accent: withAlpha("--accent-rgb"),
        "accent-hover": withAlpha("--accent-hover-rgb"),
        "accent-soft": withAlpha("--accent-soft-rgb"),
        info: withAlpha("--info-rgb"),
        "info-soft": withAlpha("--info-soft-rgb"),
        danger: withAlpha("--danger-rgb"),
        "danger-soft": withAlpha("--danger-soft-rgb"),
        focus: withAlpha("--focus-rgb"),
      },
      fontFamily: {
        display: ["var(--font-display)", "var(--font-sans)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
