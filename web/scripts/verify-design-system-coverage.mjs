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
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const webRoot = resolve(process.cwd())
const repoRoot = resolve(webRoot, '..')
const designSystemPath = join(repoRoot, 'CODEY-UI-UX-DESIGN-SYSTEM.html')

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

function getSourceComponents() {
  return ['components', 'assets', 'features']
    .flatMap((directory) => walk(join(webRoot, 'src', directory)))
    .filter(
      (path) =>
        path.endsWith('.tsx') &&
        !path.includes('__tests__') &&
        !path.endsWith('.test.tsx')
    )
    .map((path) => relative(repoRoot, path))
    .sort()
}

function getDesignComponents() {
  const html = readFileSync(designSystemPath, 'utf8')
  return [
    ...html.matchAll(
      /"p":"(web\/src\/(?:components|assets|features)\/[^"\\]+\.tsx)"/g
    ),
  ]
    .map((match) => match[1])
    .sort()
}

function getRouteCount() {
  return walk(join(webRoot, 'src', 'routes')).filter((path) =>
    path.endsWith('.tsx')
  ).length
}

function getDuplicates(values) {
  const seen = new Set()
  const duplicates = new Set()
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value)
    seen.add(value)
  }
  return [...duplicates].sort()
}

function getPageBoundaryErrors() {
  const errors = []
  const publicLayout = readFileSync(
    join(
      webRoot,
      'src',
      'components',
      'layout',
      'components',
      'public-layout.tsx'
    ),
    'utf8'
  )
  const authenticatedLayout = readFileSync(
    join(
      webRoot,
      'src',
      'components',
      'layout',
      'components',
      'authenticated-layout.tsx'
    ),
    'utf8'
  )

  if (
    !publicLayout.includes('const isHome') ||
    !publicLayout.includes("'codey-public bg-background")
  ) {
    errors.push(
      'PublicLayout no longer isolates the homepage from codey-public.'
    )
  }
  if (!authenticatedLayout.includes('consoleMode')) {
    errors.push('AuthenticatedLayout no longer opts into consoleMode.')
  }
  return errors
}

function getDesignTokenErrors() {
  const css = readFileSync(
    join(webRoot, 'src', 'styles', 'console-design.css'),
    'utf8'
  )
  const requiredTokens = [
    '--surface-container-lowest: #ffffff;',
    '--surface-container-low: #f8f9fb;',
    '--surface-container: #eff1f5;',
    '--surface-container-high: #e4e7ee;',
    '--surface-container-highest: #dadde6;',
    '--outline: rgb(29 29 31 / 16%);',
    '--state-hover: rgb(29 29 31 / 5%);',
    '--surface-container-lowest: #12151c;',
    '--surface-container-low: #161a23;',
    '--surface-container: #1d222e;',
    '--surface-container-high: #252c3a;',
    '--surface-container-highest: #2e3646;',
    '--outline: rgb(255 255 255 / 16%);',
    '--state-hover: rgb(255 255 255 / 6%);',
  ]
  return requiredTokens.filter((token) => !css.includes(token))
}

function getPageBlueprintErrors() {
  const errors = []
  const html = readFileSync(designSystemPath, 'utf8')
  const blueprintTabs = ['market', 'keys', 'playground']
  const routeFiles = [
    'src/routes/market/index.tsx',
    'src/routes/_authenticated/keys/index.tsx',
    'src/routes/_authenticated/playground/index.tsx',
  ]
  const sourceMarkers = [
    ['market page', 'src/features/market/index.tsx', 'ledger-page'],
    ['API keys page', 'src/features/keys/index.tsx', 'SectionPageLayout'],
    ['Playground page', 'src/features/playground/index.tsx', 'Playground'],
  ]

  for (const blueprint of blueprintTabs) {
    if (!html.includes(`data-bp-tab="${blueprint}"`)) {
      errors.push(`missing page blueprint tab: ${blueprint}`)
    }
    if (!html.includes(`${blueprint}:`)) {
      errors.push(`missing page blueprint scene: ${blueprint}`)
    }
  }

  for (const routeFile of routeFiles) {
    if (!existsSync(join(webRoot, routeFile))) {
      errors.push(`missing blueprint route file: ${routeFile}`)
    }
  }

  for (const [label, sourceFile, marker] of sourceMarkers) {
    if (!readFileSync(join(webRoot, sourceFile), 'utf8').includes(marker)) {
      errors.push(`${label} is missing design marker: ${marker}`)
    }
  }

  return errors
}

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
    const source = readFileSync(join(webRoot, sourceFile), 'utf8')
    if (!source.includes(marker)) {
      errors.push(`${label} is missing design surface marker: ${marker}`)
    }
  }

  return errors
}

function getRouteSurfaceSummary() {
  const routeFiles = walk(join(webRoot, 'src', 'routes'))
    .filter((path) => path.endsWith('.tsx'))
    .map((path) => relative(webRoot, path))
  const summary = {
    public: 0,
    console: 0,
    auth: 0,
    error: 0,
    setup: 0,
    root: 0,
  }

  for (const routeFile of routeFiles) {
    if (routeFile.endsWith('routes/__root.tsx')) {
      summary.root += 1
    } else if (routeFile.includes('routes/(auth)/')) {
      summary.auth += 1
    } else if (routeFile.includes('routes/(errors)/')) {
      summary.error += 1
    } else if (routeFile.includes('routes/_authenticated/')) {
      summary.console += 1
    } else if (routeFile.includes('routes/setup/')) {
      summary.setup += 1
    } else {
      summary.public += 1
    }
  }

  return summary
}

function getSourceCategoryCounts(sourceComponents) {
  const categories = {
    ui: (path) => path.startsWith('web/src/components/ui/'),
    shared: (path) =>
      path.startsWith('web/src/components/') &&
      !path.startsWith('web/src/components/ui/') &&
      !path.startsWith('web/src/components/ai-elements/') &&
      !path.startsWith('web/src/components/data-table/') &&
      !path.startsWith('web/src/components/layout/'),
    ai: (path) => path.startsWith('web/src/components/ai-elements/'),
    table: (path) => path.startsWith('web/src/components/data-table/'),
    layout: (path) => path.startsWith('web/src/components/layout/'),
    assets: (path) => path.startsWith('web/src/assets/'),
    features: (path) => path.startsWith('web/src/features/'),
  }

  return Object.fromEntries(
    Object.entries(categories).map(([name, matches]) => [
      name,
      sourceComponents.filter(matches).length,
    ])
  )
}

const sourceComponents = getSourceComponents()
const designComponents = getDesignComponents()
const sourceSet = new Set(sourceComponents)
const designSet = new Set(designComponents)
const missing = sourceComponents.filter((path) => !designSet.has(path))
const extra = designComponents.filter((path) => !sourceSet.has(path))
const duplicateDesignComponents = getDuplicates(designComponents)
const pageBoundaryErrors = getPageBoundaryErrors()
const designTokenErrors = getDesignTokenErrors()
const pageBlueprintErrors = getPageBlueprintErrors()
const pageSurfaceErrors = getPageSurfaceErrors()
const routeSurfaceSummary = getRouteSurfaceSummary()
const routeCount = getRouteCount()
const expectedRouteCount = 76
const routeCountErrors =
  routeCount === expectedRouteCount
    ? []
    : [`expected ${expectedRouteCount} routes, found ${routeCount}`]
const categoryCounts = getSourceCategoryCounts(sourceComponents)
const expectedCategoryCounts = {
  ui: 60,
  shared: 51,
  ai: 39,
  table: 24,
  layout: 26,
  assets: 24,
  features: 574,
}
const categoryErrors = Object.entries(expectedCategoryCounts)
  .filter(([name, expected]) => categoryCounts[name] !== expected)
  .map(
    ([name, expected]) =>
      `${name}: expected ${expected}, found ${categoryCounts[name]}`
  )

if (
  missing.length > 0 ||
  extra.length > 0 ||
  duplicateDesignComponents.length > 0 ||
  pageBoundaryErrors.length > 0 ||
  pageBlueprintErrors.length > 0 ||
  pageSurfaceErrors.length > 0 ||
  categoryErrors.length > 0 ||
  designTokenErrors.length > 0 ||
  routeCountErrors.length > 0
) {
  console.error('Design system coverage mismatch.')
  if (missing.length > 0) {
    console.error(`Missing from design system (${missing.length}):`)
    console.error(missing.join('\n'))
  }
  if (extra.length > 0) {
    console.error(`Missing from source (${extra.length}):`)
    console.error(extra.join('\n'))
  }
  if (duplicateDesignComponents.length > 0) {
    console.error(
      `Duplicate design entries (${duplicateDesignComponents.length}):`
    )
    console.error(duplicateDesignComponents.join('\n'))
  }
  if (pageBoundaryErrors.length > 0) {
    console.error('Page boundary errors:')
    console.error(pageBoundaryErrors.join('\n'))
  }
  if (pageBlueprintErrors.length > 0) {
    console.error('Page blueprint errors:')
    console.error(pageBlueprintErrors.join('\n'))
  }
  if (pageSurfaceErrors.length > 0) {
    console.error('Page surface errors:')
    console.error(pageSurfaceErrors.join('\n'))
  }
  if (categoryErrors.length > 0) {
    console.error('Category count errors:')
    console.error(categoryErrors.join('\n'))
  }
  if (designTokenErrors.length > 0) {
    console.error('Design token errors:')
    console.error(designTokenErrors.join('\n'))
  }
  if (routeCountErrors.length > 0) {
    console.error('Route count errors:')
    console.error(routeCountErrors.join('\n'))
  }
  process.exit(1)
}

console.log(
  `Design system coverage verified: ${sourceComponents.length} components across ${routeCount} routes; categories ${JSON.stringify(categoryCounts)}; surfaces ${JSON.stringify(routeSurfaceSummary)}; page boundaries, page surfaces, and core page blueprints passed.`
)
