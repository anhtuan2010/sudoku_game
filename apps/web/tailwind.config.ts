import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#111827",
        sand: "#f8f4ea",
        ember: "#f97316",
        jade: "#10b981",
        sky: "#38bdf8",
      },
      fontFamily: {
        display: ["var(--font-display)", "serif"],
        body: ["var(--font-body)", "sans-serif"],
      },
      boxShadow: {
        panel: "0 24px 80px rgba(17, 24, 39, 0.14)",
      },
      backgroundImage: {
        "grid-radial":
          "radial-gradient(circle at top, rgba(249, 115, 22, 0.14), transparent 35%), radial-gradient(circle at bottom right, rgba(56, 189, 248, 0.18), transparent 42%)",
      },
    },
  },
  plugins: [],
};

export default config;
