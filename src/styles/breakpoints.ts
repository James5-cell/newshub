export const breakpoints = {
  xs: "480px",
  s: "768px",
  m: "1024px",
  l: "1440px",
  xl: "1768px",
}

export const narrowViewportQuery = `(width < ${breakpoints.s})`
export const compactReaderQuery = `${narrowViewportQuery}, (pointer: coarse) and (orientation: landscape) and (max-height: 500px)`
