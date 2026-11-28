// GENERADO por scripts/gen.mjs desde docs/design/project/sp.css. No editar a mano.
export const colors = {
  "ink": "#0B1F17",
  "text": "#13201B",
  "muted": "#55655E",
  "faint": "#8A9892",
  "line": "#E2E8E4",
  "bg": "#F4F7F5",
  "white": "#FFFFFF",
  "g900": "#073B26",
  "g700": "#0B6B3F",
  "g600": "#0E8A4F",
  "g500": "#16A862",
  "g300": "#7DDBA8",
  "g100": "#D6F5E3",
  "g50": "#EEFBF3",
  "r700": "#B42330",
  "r600": "#D63B47",
  "r500": "#E5545F",
  "r100": "#FBDDE0",
  "r50": "#FEF1F2",
  "a800": "#8A5300",
  "a500": "#F2A93B",
  "a100": "#FDE7C2",
  "a50": "#FFF6E6",
  "v700": "#5B3FD1",
  "v500": "#7C66F0",
  "v100": "#E2DCFD",
  "v50": "#F3F0FF"
} as const;

export const space = {
  "s1": 4,
  "s2": 8,
  "s3": 12,
  "s4": 16,
  "s5": 20,
  "s6": 24,
  "s8": 32
} as const;

export const radius = {
  "s": 10,
  "m": 14,
  "l": 20,
  "xl": 28
} as const;

/** Sombras CSS originales (referencia; en RN se traducen a elevation). */
export const shadowCss = {
  "sh1": "0 1px 2px rgba(11,31,23,.06),0 2px 8px rgba(11,31,23,.05)",
  "sh2": "0 8px 28px rgba(11,31,23,.14)"
} as const;

export const type = {
  "xl": {
    "family": "display",
    "fontSize": 34,
    "lineHeight": 36,
    "fontWeight": "700",
    "letterSpacing": -0.68,
    "uppercase": false
  },
  "l": {
    "family": "display",
    "fontSize": 26,
    "lineHeight": 30,
    "fontWeight": "700",
    "letterSpacing": -0.26,
    "uppercase": false
  },
  "m": {
    "family": "display",
    "fontSize": 19,
    "lineHeight": 24,
    "fontWeight": "600",
    "letterSpacing": 0,
    "uppercase": false
  },
  "b": {
    "family": "body",
    "fontSize": 15,
    "lineHeight": 21,
    "fontWeight": "400",
    "letterSpacing": 0,
    "uppercase": false
  },
  "s": {
    "family": "body",
    "fontSize": 13,
    "lineHeight": 18,
    "fontWeight": "400",
    "letterSpacing": 0,
    "uppercase": false
  },
  "xs": {
    "family": "body",
    "fontSize": 11,
    "lineHeight": 15,
    "fontWeight": "600",
    "letterSpacing": 0.66,
    "uppercase": true
  }
} as const;

export type ColorToken = keyof typeof colors;
export type TypeToken = keyof typeof type;
