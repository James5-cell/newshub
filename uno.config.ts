import { defineConfig, presetIcons, presetWind3, transformerDirectives, transformerVariantGroup } from "unocss"
import { breakpoints } from "./src/styles/breakpoints"

function tokens(group: string, names: string[]) {
  return Object.fromEntries(names.map(name => [name, `var(--ds-${group}-${name})`]))
}

const spaceNames = ["0", "025", "050", "075", "100", "150", "200", "250", "300", "400", "500", "600", "800", "1000"]
const fontNames = ["caption", "body", "reading", "subheading", "heading", "title", "display"]

const spacing = {
  ...Object.fromEntries(spaceNames.map(name => [`space-${name}`, `var(--ds-space-${name})`])),
  ...tokens("size", ["icon", "icon-md", "icon-lg", "source", "brand", "control", "tile", "marker", "divider", "focus", "admin-field", "toast", "feed-card", "narrow", "wide", "prose", "empty", "anchor", "tooltip"]),
}

export default defineConfig({
  mergeSelectors: false,
  transformers: [transformerDirectives(), transformerVariantGroup()],
  presets: [presetWind3(), presetIcons({ scale: 1.2 })],
  extendTheme: theme => ({ ...theme, breakpoints }),
  theme: {
    spacing,
    width: spacing,
    height: spacing,
    minWidth: spacing,
    minHeight: spacing,
    maxWidth: spacing,
    maxHeight: spacing,
    borderRadius: tokens("radius", ["xs", "small", "control", "card", "dialog", "media", "full"]),
    fontSize: Object.fromEntries(fontNames.map(name => [name, [`var(--ds-font-${name})`, `var(--ds-line-${name})`]])),
    fontFamily: tokens("font", ["sans", "mono", "brand"]),
    fontWeight: tokens("weight", ["normal", "medium", "semibold", "bold"]),
    lineHeight: tokens("line", ["prose", "brand"]),
    letterSpacing: tokens("tracking", ["tight", "label"]),
    ringWidth: tokens("size", ["divider", "focus"]),
    boxShadow: tokens("shadow", ["raised", "overlay"]),
    colors: tokens("color", [
      "canvas", "surface", "raised", "overlay", "hover", "selected", "line", "line-strong",
      "strong", "default", "muted", "subtle", "disabled", "accent", "accent-hover",
      "accent-surface", "accent-active", "accent-line", "focus", "danger", "danger-surface",
      "danger-line", "warning", "warning-surface", "warning-line", "success", "success-surface",
      "success-line", "info", "info-surface", "info-line", "scrim", "inverse",
    ]),
    zIndex: tokens("layer", ["in-card", "sticky", "menu", "toast", "scrim", "dialog", "skip"]),
  },
})
