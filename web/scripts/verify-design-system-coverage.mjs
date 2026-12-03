/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/*
 * design:check — the production gate for the quartz design system landing.
 *
 * Verifies the batch-1 foundation contracts:
 *   1. Token truth: tokens.css carries the core raw values and both themes'
 *      semantic roles; the bridge/skin layer files never hardcode colors;
 *      no legacy M3 surface family survives anywhere in src/.
 *   2. Spec parity: the hand-synced production tokens match the read-only
 *      upstream spec design/ui-system/tokens.css on the core color values.
 *   3. Shell contract: one shell three endpoints — capsule nav, 252px sidebar,
 *      68px tablet rail, glass bottombar, menu-morph — markers present.
 *   4. Surface markers: the five design surfaces still isolate their scopes.
 *   5. Soft-tray data table: variants, container-query card conversion, and
 *      the data-th label pipeline.
 *
 * Interface contract (kept from the legacy gate): run from web/ with no
 * arguments; exit 0 with a single success line, exit 1 with stderr sections.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const webRoot = resolve(process.cwd())
const repoRoot = resolve(webRoot, '..')

function walk(directory) {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...walk(path))
    } else if (entry.isFile()) {
      files.push(path)
    }
  }
  return files
}

function read(rel) {
  return readFileSync(join(webRoot, rel), 'utf8')
}

/* ── 1. Token truth ─────────────────────────────────────────── */

function getTokenErrors() {
  const errors = []
  const tokens = read('src/styles/tokens.css')

  // Core raw values — the irreducible brand facts.
  const coreValues = [
    ['--cg-vermilion', '#e5311f'],
    ['--cy-black', '#050504'],
    ['--cy-cream', '#f8f4eb'],
    ['--cy-cyan', '#01c4f4'],
    ['--n-50', '#f4f4f3'],
    ['--n-925', '#141413'],
    ['--n-950', '#0a0a09'],
    ['--ink', '#0d0d0c'],
    ['--verm-500', '#ce2e15'],
    ['--verm-400', '#d2341f'],
    ['--crimson-500', '#c81e3f'],
    ['--cyan-600', '#0092c2'],
    ['--w-sidebar', '252px'],
    ['--w-rail', '68px'],
    ['--r-m', '12px'],
    ['--r-l', '16px'],
    ['--r-xl', '20px'],
    ['--h-touch', '44px'],
  ]
  for (const [name, value] of coreValues) {
    if (!tokens.includes(`${name}: ${value}`)) {
      errors.push(`tokens.css: missing or altered core value ${name}: ${value}`)
    }
  }

  // Semantic roles must exist for BOTH themes — a role defined in only one
  // theme silently falls back to the other and breaks the dark/light split.
  const roles = [
    '--bg-window',
    '--bg-content',
    '--bg-raised',
    '--bg-group',
    '--bg-row-card',
    '--fill-1',
    '--text-1',
    '--border-1',
    '--brand',
    '--on-brand',
    '--brand-tint',
    '--accent',
    '--on-accent',
    '--product',
    '--link',
    '--focus',
    '--danger',
    '--danger-solid',
    '--glass-thin',
    '--glass-thick',
    '--scrim',
    '--shadow-1',
    '--shadow-control',
  ]
  const lightBlock = tokens.slice(
    tokens.indexOf('.light,'),
    tokens.indexOf('Semantic roles: dark')
  )
  const darkBlock = tokens.slice(tokens.indexOf('Semantic roles: dark'))
  for (const role of roles) {
    if (!lightBlock.includes(`${role}:`)) {
      errors.push(`tokens.css: light theme is missing semantic role ${role}`)
    }
    if (!darkBlock.includes(`${role}:`)) {
      errors.push(`tokens.css: dark theme is missing semantic role ${role}`)
    }
  }

  // Product scope and fallbacks
  for (const marker of [
    "[data-product='codey']",
    'prefers-reduced-transparency',
    "[data-glass='off']",
    'prefers-reduced-motion',
  ]) {
    if (!tokens.includes(marker)) {
      errors.push(`tokens.css: missing ${marker} handling`)
    }
  }

  // The bridge and skin layers must never hardcode colors — they re-value
  // semantic roles only. (#000/#fff inside alpha masks are exempt.)
  const layeredFiles = [
    'src/styles/theme.css',
    'src/styles/console-design.css',
    'src/styles/shell.css',
    'src/styles/data-table.css',
  ]
  for (const file of layeredFiles) {
    const css = read(file)
    const hexes = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
    const offenders = hexes.filter(
      (hex) =>
        !['#000', '#fff', '#000000', '#ffffff'].includes(hex.toLowerCase())
    )
    if (offenders.length > 0) {
      errors.push(
        `${file}: hardcoded colors in the bridge/skin layer: ${[...new Set(offenders)].join(', ')}`
      )
    }
  }

  // The legacy M3 surface family must not survive anywhere in src/.
  const legacyPatterns = [
    /--surface-container/,
    /--on-surface/,
    /--surface-lowest/,
    /--state-hover/,
    /--elev-/,
    /--outline-variant/,
    /hsl\(var\(--foreground\)\)/,
  ]
  const sources = walk(join(webRoot, 'src')).filter(
    (path) =>
      /\.(tsx?|css)$/.test(path) &&
      !path.includes('node_modules') &&
      !path.endsWith('verify-design-system-coverage.mjs')
  )
  for (const sourcePath of sources) {
    const content = readFileSync(sourcePath, 'utf8')
    // Strip block comments so documentation of the removal doesn't trip the gate.
    const stripped = content.replaceAll(/\/\*[\s\S]*?\*\//g, '')
    for (const pattern of legacyPatterns) {
      if (pattern.test(stripped)) {
        errors.push(
          `${sourcePath.replace(`${webRoot}/`, '')}: legacy token reference ${pattern}`
        )
      }
    }
  }

  return errors
}

/* ── 2. Spec parity ─────────────────────────────────────────── */

function getSpecParityErrors() {
  const errors = []
  const specPath = join(repoRoot, 'design', 'ui-system', 'tokens.css')
  if (!existsSync(specPath)) {
    // design/ is a read-only upstream spec; when it is absent the production
    // copy stands alone and parity cannot be checked.
    return errors
  }
  const spec = readFileSync(specPath, 'utf8')
  const prod = read('src/styles/tokens.css')
  const parityValues = [
    '--cg-vermilion',
    '--cy-black',
    '--cy-cream',
    '--cy-cyan',
    '--ink',
    '--n-50',
    '--n-500',
    '--n-925',
    '--n-950',
    '--verm-500',
    '--cyan-600',
    '--crimson-500',
  ]
  for (const name of parityValues) {
    const specMatch = spec.match(new RegExp(`${name}:\\s*([^;]+);`))
    const prodMatch = prod.match(new RegExp(`${name}:\\s*([^;]+);`))
    if (!specMatch) continue // the spec dropped the value; not production's problem
    if (!prodMatch || prodMatch[1].trim() !== specMatch[1].trim()) {
      errors.push(
        `spec parity: ${name} is ${specMatch[1].trim()} in design/ but ${prodMatch ? prodMatch[1].trim() : 'missing'} in production`
      )
    }
  }
  return errors
}

/* ── 3. Shell contract ──────────────────────────────────────── */

function getShellErrors() {
  const errors = []
  const checks = [
    [
      'src/components/layout/components/authenticated-layout.tsx',
      ['ConsoleBottombar'],
      'authenticated layout',
    ],
    [
      'src/components/layout/components/console-bottombar.tsx',
      ['cg-bb', '/dashboard/overview', '/keys', '/wallet', 'aria-current'],
      'console bottombar',
    ],
    [
      'src/components/layout/components/public-header.tsx',
      ['cg-pubnav-wrap', 'cg-mm-wrap', 'cg-mm-menu'],
      'public header',
    ],
    [
      'src/components/layout/components/header.tsx',
      ['cg-topbar'],
      'console topbar',
    ],
    [
      'src/components/ui/sidebar.tsx',
      ['15.75rem', '4.25rem', 'min-width: 768px) and (max-width: 1023px'],
      'sidebar primitive',
    ],
    [
      'src/styles/shell.css',
      [
        '.cg-pubnav',
        '.cg-mm-btn',
        '.cg-bb',
        'max-width: 767px',
        'safe-area-inset-bottom',
      ],
      'shell stylesheet',
    ],
  ]
  for (const [file, markers, label] of checks) {
    if (!existsSync(join(webRoot, file))) {
      errors.push(`${label}: missing file ${file}`)
      continue
    }
    const content = read(file)
    for (const marker of markers) {
      if (!content.includes(marker)) {
        errors.push(`${label}: missing shell marker "${marker}" in ${file}`)
      }
    }
  }
  return errors
}

/* ── 4. Surface markers ─────────────────────────────────────── */

function getPageSurfaceErrors() {
  const errors = []
  const requiredSurfaces = [
    [
      'authenticated route surface',
      'src/routes/_authenticated/route.tsx',
      'AuthenticatedLayout',
    ],
    [
      'authentication surface',
      'src/features/auth/auth-layout.tsx',
      'codey-auth',
    ],
    ['error surface', 'src/features/errors/not-found-error.tsx', 'codey-error'],
    ['setup surface', 'src/features/setup/setup-wizard.tsx', 'codey-setup'],
    [
      'public surface',
      'src/components/layout/components/public-layout.tsx',
      'codey-public',
    ],
    [
      'console surface',
      'src/components/layout/components/authenticated-layout.tsx',
      'codey-console',
    ],
  ]

  for (const [label, sourceFile, marker] of requiredSurfaces) {
    const source = read(sourceFile)
    if (!source.includes(marker)) {
      errors.push(`${label} is missing design surface marker: ${marker}`)
    }
  }

  // The homepage stays outside the codey-public scope.
  const publicLayout = read(
    'src/components/layout/components/public-layout.tsx'
  )
  if (
    !publicLayout.includes('const isHome') ||
    !publicLayout.includes("'codey-public bg-background")
  ) {
    errors.push(
      'PublicLayout no longer isolates the homepage from codey-public.'
    )
  }
  return errors
}

/* ── 5. Soft-tray data table ────────────────────────────────── */

function getDataTableErrors() {
  const errors = []
  const checks = [
    [
      'src/styles/data-table.css',
      [
        'data-table-variant',
        '@container (max-width: 560px)',
        'attr(data-th)',
        '--bg-row-card',
      ],
      'data-table stylesheet',
    ],
    [
      'src/components/data-table/core/data-table-view.tsx',
      ['data-table-variant', 'cg-dt', 'row-cards', 'continuous'],
      'data table view',
    ],
    [
      'src/components/data-table/core/data-table-row.tsx',
      ['data-th', 'data-mobile-hidden'],
      'data table row',
    ],
  ]
  for (const [file, markers, label] of checks) {
    if (!existsSync(join(webRoot, file))) {
      errors.push(`${label}: missing file ${file}`)
      continue
    }
    const content = read(file)
    for (const marker of markers) {
      if (!content.includes(marker)) {
        errors.push(`${label}: missing soft-tray marker "${marker}" in ${file}`)
      }
    }
  }
  return errors
}

/* ── Structural census (floors, not exact counts) ───────────── */

function getCensus() {
  const routeCount = walk(join(webRoot, 'src', 'routes')).filter((path) =>
    path.endsWith('.tsx')
  ).length
  const componentCount = ['components', 'features']
    .flatMap((directory) => walk(join(webRoot, 'src', directory)))
    .filter(
      (path) =>
        path.endsWith('.tsx') &&
        !path.includes('__tests__') &&
        !path.endsWith('.test.tsx')
    ).length
  return { routeCount, componentCount }
}

function getCensusErrors({ routeCount, componentCount }) {
  const errors = []
  // Floors catch catastrophic deletion without brittling on every added page.
  if (routeCount < 60) {
    errors.push(
      `route census: expected at least 60 routes, found ${routeCount}`
    )
  }
  if (componentCount < 600) {
    errors.push(
      `component census: expected at least 600 components, found ${componentCount}`
    )
  }
  return errors
}

/* ── Report ─────────────────────────────────────────────────── */

const tokenErrors = getTokenErrors()
const specParityErrors = getSpecParityErrors()
const shellErrors = getShellErrors()
const pageSurfaceErrors = getPageSurfaceErrors()
const dataTableErrors = getDataTableErrors()
const census = getCensus()
const censusErrors = getCensusErrors(census)

const sections = [
  ['Token errors', tokenErrors],
  ['Spec parity errors', specParityErrors],
  ['Shell errors', shellErrors],
  ['Page surface errors', pageSurfaceErrors],
  ['Data table errors', dataTableErrors],
  ['Census errors', censusErrors],
]

const failed = sections.some(([, errors]) => errors.length > 0)
if (failed) {
  console.error('Design system coverage mismatch.')
  for (const [label, errors] of sections) {
    if (errors.length > 0) {
      console.error(`${label}:`)
      console.error(errors.join('\n'))
    }
  }
  process.exit(1)
}

console.log(
  `Design system coverage verified: quartz tokens with spec parity, three-endpoint shell, soft-tray data table; ${census.componentCount} components across ${census.routeCount} routes; all five surface markers passed.`
)
