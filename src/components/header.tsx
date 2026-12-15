import contrast from "@material-symbols/svg-400/sharp/contrast.svg?raw";
import { BrandIcon } from "./brand-icon";
import { Icon } from "./icon";

function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  localStorage.theme = theme;
}

export function Header() {
  return (
    <header class="header">
      <h1>STools</h1>
      <button type="button" class="button square" aria-label="Switch theme" title="Switch theme" onClick={toggleTheme}>
        <Icon svg={contrast} />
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
