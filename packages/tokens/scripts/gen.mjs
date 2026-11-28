// Genera src/tokens.ts a partir de docs/design/project/sp.css (fuente única de tokens).
// Uso: npm run gen -w @servipagos/tokens
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cssPath = resolve(here, '../../../docs/design/project/sp.css');
const css = readFileSync(cssPath, 'utf8');

const root = css.match(/:root\{([^}]*)\}/)?.[1] ?? '';
const vars = Object.fromEntries(
  [...root.matchAll(/--([\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
);

const colors = {};
const space = {};
const radius = {};
const shadow = {};
for (const [k, v] of Object.entries(vars)) {
  if (v.startsWith('#')) colors[k] = v;
  else if (/^s\d$/.test(k)) space[k] = parseFloat(v);
  else if (k.startsWith('rad-')) radius[k.slice(4)] = parseFloat(v);
  else if (/^sh\d$/.test(k)) shadow[k] = v;
}

// Clases tipográficas .t-xl, .t-l, .t-m, .t-b, .t-s, .t-xs
const type = {};
for (const m of css.matchAll(/\.t-(xl|l|m|b|s|xs)\{([^}]*)\}/g)) {
  const decl = Object.fromEntries(
    m[2].split(';').filter(Boolean).map((d) => {
      const i = d.indexOf(':');
      return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
    }),
  );
  const fontSize = parseFloat(decl['font-size']);
  const lh = decl['line-height'] ? parseFloat(decl['line-height']) : 1.4;
  const ls = decl['letter-spacing'] ? parseFloat(decl['letter-spacing']) : 0;
  type[m[1]] = {
    family: (decl['font-family'] ?? '').includes('Space Grotesk') ? 'display' : 'body',
    fontSize,
    lineHeight: Math.round(fontSize * lh),
    fontWeight: decl['font-weight'] ?? '400',
    letterSpacing: Math.round(ls * fontSize * 100) / 100,
    uppercase: decl['text-transform'] === 'uppercase',
  };
}

const out = `// GENERADO por scripts/gen.mjs desde docs/design/project/sp.css. No editar a mano.
export const colors = ${JSON.stringify(colors, null, 2)} as const;

export const space = ${JSON.stringify(space, null, 2)} as const;

export const radius = ${JSON.stringify(radius, null, 2)} as const;

/** Sombras CSS originales (referencia; en RN se traducen a elevation). */
export const shadowCss = ${JSON.stringify(shadow, null, 2)} as const;

export const type = ${JSON.stringify(type, null, 2)} as const;

export type ColorToken = keyof typeof colors;
export type TypeToken = keyof typeof type;
`;
writeFileSync(resolve(here, '../src/tokens.ts'), out);
console.log('tokens.ts:', Object.keys(colors).length, 'colores,', Object.keys(type).length, 'estilos de texto');
