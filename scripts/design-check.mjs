import { readFile } from "node:fs/promises"
import process from "node:process"
import fg from "fast-glob"
import ts from "typescript"
import { createGenerator, expandVariantGroup } from "unocss"
import config from "../uno.config.ts"

const uno = await createGenerator(config)
const tokenFile = "src/styles/design-tokens.css"
const names = new Set((await readFile(tokenFile, "utf8")).match(/--ds-[\w-]+(?=:)/g))
const violations = new Set()
const checkedClasses = new Map()
const governed = /^(?:--un-(?:ring-(?:width|offset-width|color|offset-color)|(?:drop-)?shadow(?:-color)?)|padding|margin|gap|column-gap|row-gap|scroll-margin|scroll-padding|inset|top|right|bottom|left|width|height|min-(?:width|height|inline-size|block-size)|max-(?:width|height|inline-size|block-size)|inline-size|block-size|flex-basis|grid-template-(?:columns|rows)|border.*radius|font(?:-size|-family|-weight)?|letter-spacing|line-height|box-shadow|text-shadow|color|background(?:-color)?|border(?:-(?:top|right|bottom|left|inline|block)(?:-start|-end)?)?(?:-color|-width)?|outline(?:-offset|-width|-color)?|accent-color|z-index)$/
const dimensional = /^(?:(?:min|max)-)?(?:width|height|inline-size|block-size)$|^(?:inset|top|right|bottom|left|flex-basis|margin)$/
const structural = /^(?:0(?:px)?|auto|none|inherit|initial|unset|revert|transparent|currentcolor|solid|dashed|dotted|thin|normal|medium|fit-content|min-content|max-content|stretch|baseline|inline|block)$/i

function checkDeclaration(property, value, at) {
  if (!governed.test(property) && !/^(?:padding|margin|inset|scroll-margin|scroll-padding)-/.test(property)) return
  const refs = value.match(/--ds-[\w-]+/g) ?? []
  for (const ref of refs) {
    if (!names.has(ref)) violations.add(`${at} · Token 未定义 ${ref}`)
  }
  if (refs.length) {
    if (!/#[0-9a-f]{3,8}\b|(?:rgb|hsl|oklch)\(/i.test(value) && !/(?:^|[^\w-])-?(?:\d*\.)?\d+(?:px|r?em|pt|d?v[hw])\b/.test(value.replace(/\b100d?v[hw]\b/g, ""))) return
  } else if (structural.test(value) || value.split(/\s+/).every(part => structural.test(part) || (dimensional.test(property) && /^-?\d+(?:\.\d+)?%$/.test(part)))) {
    return
  } else if (dimensional.test(property) && /^-?\d+(?:\.\d+)?%$/.test(value)) {
    return
  } else if (property.startsWith("grid-template-") && !/(?:\d*\.)?\d+(?:px|r?em|pt|d?v[hw])\b/.test(value)) {
    return
  } else if (/^padding-(?:block|inline|top|right|bottom|left)[\w-]*$/.test(property) && /^env\(safe-area-inset-[\w-]+\)$/.test(value)) {
    return
  } else if (/^(?:height|min-height|max-height)$/.test(property) && /^(?:100d?vh|calc\(100% - var\(--ds-[\w-]+\)\))$/.test(value)) {
    return
  } else if (property.startsWith("border") && value === "1px") {
    // UnoCSS emits one-pixel borders for the shared structural border utility.
    return
  } else if (property === "box-shadow" && /^var\(--un-ring-(?:inset|offset-shadow|shadow)/.test(value) && !/\d+px/.test(value)) {
    return
  }
  violations.add(`${at} · ${property}: ${value}`)
}

function checkCSS(css, at) {
  for (const [, property, value] of css.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;}]+)/g)) {
    checkDeclaration(property, value.replace(/\s*!important$/, "").trim(), at)
  }
}

async function checkClasses(literal, at) {
  for (const utility of expandVariantGroup(literal).split(/\s+/)) {
    if (!utility || /^(?:sr-only|not-sr-only|i-[\w-]+:[\w-]+)$/.test(utility)) continue
    if (!utility.includes("-") && !/^(?:rounded|shadow|gap|ring)$/.test(utility)) continue
    if (!checkedClasses.has(utility)) {
      checkedClasses.set(utility, uno.parseToken(utility))
    }
    const rules = await checkedClasses.get(utility)
    for (const rule of rules ?? []) checkCSS(rule[2], `${at} · ${utility}`)
    if (/^(?:\w+:)*(?:sm|md|lg|2xl):/.test(utility)) violations.add(`${at} · 旧断点 ${utility}`)
  }
}

for (const path of await fg("src/**/*.{ts,tsx,css}", {
  ignore: [tokenFile, "src/routeTree.gen.ts", "src/mascot/mascot.css"],
})) {
  const text = await readFile(path, "utf8")
  if (path.endsWith(".css")) {
    const css = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\s*\{[^}]*\}/g, "")
    checkCSS(css, path)
    for (const [, utilities] of css.matchAll(/(?:--at-apply:|@apply)\s*([^;}]+)/g)) {
      await checkClasses(utilities, path)
    }
    continue
  }

  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
  const literals = []
  const location = node => `${path}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`
  function visit(node, inlineStyle = false) {
    const styling = inlineStyle || (ts.isJsxAttribute(node) && node.name.getText(source) === "style")
    if (styling && ts.isPropertyAssignment(node)) {
      const value = node.initializer
      const property = node.name.getText(source).replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)
      if (ts.isStringLiteral(value) || ts.isNumericLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
        checkDeclaration(property, value.text, location(node))
      }
    } else if (ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node)) {
      literals.push([node.text, location(node)])
    }
    ts.forEachChild(node, child => visit(child, styling))
  }
  visit(source)
  for (const [literal, at] of literals) await checkClasses(literal, at)
}

if (violations.size) {
  for (const violation of violations) console.error(violation)
  process.exitCode = 1
} else {
  console.log("Design tokens verified")
}
