"use client";

import { Moon, SunMedium } from "lucide-react";

import { useGameStore } from "@/stores/game-store";

export function ThemeToggle() {
  const theme = useGameStore((state) => state.theme);
  const toggleTheme = useGameStore((state) => state.toggleTheme);

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="button-secondary h-11 w-11 rounded-full p-0"
      aria-label="Toggle theme"
      title="Toggle theme"
    >
      {theme === "light" ? <Moon className="h-4 w-4" /> : <SunMedium className="h-4 w-4" />}
    </button>
  );
}
