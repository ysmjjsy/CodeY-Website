/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useTranslation } from 'react-i18next'

import type { MarketKind } from '../types'

interface MarketInstallGuideProps {
  kind: MarketKind
  extensionId: string
  releaseId?: string
}

/**
 * Where this extension is installed: inside the desktop app, never on this
 * website. The exact path depends on the kind, matching the desktop
 * settings navigation. Internal catalog and release IDs are deliberately not
 * shown to visitors.
 */
export function MarketInstallGuide(props: MarketInstallGuideProps) {
  const { t } = useTranslation()

  const desktopPath =
    props.kind === 'plugin'
      ? t('CodeY → Settings → Plugins → Explore')
      : t('CodeY → Settings → Skills & MCP → Market')

  return (
    <div className='space-y-3'>
      <p className='text-muted-foreground text-sm leading-relaxed'>
        {t('Install in the CodeY desktop app')}
      </p>
      <p className='border-border bg-muted/40 w-fit rounded-md border px-3 py-2 font-mono text-xs sm:text-sm'>
        {desktopPath}
      </p>
    </div>
  )
}
