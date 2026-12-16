import contrast from "@material-symbols/svg-400/sharp/contrast.svg?raw";
import { useState } from "preact/hooks";
import themeSystem from "../assets/theme-system.svg?raw";
import { BrandIcon } from "./brand-icon";
import { Icon } from "./icon";
import { InfoDialog } from "./info-dialog";

type Theme = "system" | "light" | "dark";

const nextTheme: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };

/** The system theme is stored as no theme at all, which leaves the choice to the browser. */
function saveTheme(theme: Theme) {
  if (theme === "system") {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem("theme");
  } else {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }
}

export function Header() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) ?? "system");
  const label = `Theme: ${theme}`;

  function toggleTheme() {
    const next = nextTheme[theme];
    saveTheme(next);
    setTheme(next);
  }

  return (
    <header class="header">
      <h1>STools</h1>
      <InfoDialog />
      <button type="button" class="button square" aria-label={label} title={label} onClick={toggleTheme}>
        <Icon svg={theme === "system" ? themeSystem : contrast} />
      </button>
      <a
        class="button square"
        href="https://github.com/kototok903/stools"
        target="_blank"
        rel="noreferrer"
        aria-label="GitHub"
        title="GitHub"
      >
        <BrandIcon brand="github" />
      </a>
    </header>
  );
}
