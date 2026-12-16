"use client";

import { useEffect, useState } from "react";
import { Moon, Monitor, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export default function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const options = [
    { value: "light", icon: <Sun size={15} />, label: "Light" },
    { value: "dark", icon: <Moon size={15} />, label: "Dark" },
    { value: "system", icon: <Monitor size={15} />, label: "System" },
  ];

  if (!mounted) {
    return (
      <div className="theme-toggle-group" aria-hidden="true">
        {options.map((opt) => (
          <button key={opt.value} type="button" className="theme-toggle-opt">
            {opt.icon}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="theme-toggle-group" role="radiogroup" aria-label="Theme">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={theme === opt.value}
          className={`theme-toggle-opt ${theme === opt.value ? "active" : ""}`}
          onClick={() => setTheme(opt.value)}
          title={opt.label}
        >
          {opt.icon}
        </button>
      ))}
    </div>
  );
}
