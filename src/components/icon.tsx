/**
 * Shows an icon from Material Symbols (Sharp). Import the ones you need as text, and only those are shipped:
 * `import close from "@material-symbols/svg-400/sharp/close.svg?raw"`.
 * Browse them at https://fonts.google.com/icons?icon.style=Sharp
 */
export function Icon({ svg }: { svg: string }) {
  return <span class="icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
