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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { isHttpUrl } from '@/lib/content-format'
import { handleServerError } from '@/lib/handle-server-error'

import {
  MARKET_ERROR_MARKET_OFFLINE,
  MARKET_ERROR_RELEASE_REVOKED,
  MARKET_ERROR_RELEASE_UNAVAILABLE,
  marketErrorCode,
  requestMarketDownload,
} from '../api'
import type { MarketDistribution, MarketKind, MarketRelease } from '../types'

interface MarketDownloadActionProps {
  release: MarketRelease | undefined
  distribution?: MarketDistribution
  kind: MarketKind
}

/**
 * The one network action on the detail page. Bundled extensions ship inside
 * the desktop app itself, so there is nothing to download — the guidance is
 * to update CodeY. Market distributions exchange a POST for a short-lived
 * URL and hand it to the browser; the file itself never passes through this
 * page. There is deliberately no "installed" state: the website knows
 * nothing about the visitor's machine.
 */
export function MarketDownloadAction(props: MarketDownloadActionProps) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const [state, setState] = useState<
    'idle' | 'revoked' | 'unavailable' | 'offline'
  >('idle')

  if (props.distribution === 'bundled') {
    return (
      <p className='text-muted-foreground text-sm leading-relaxed'>
        {t('This extension ships inside CodeY. Update CodeY to get it.')}
      </p>
    )
  }

  // MCP templates are not files to download — the desktop reads the template
  // from the catalog and pre-fills its own connection form.
  if (props.kind === 'mcp') return null

  const release = props.release
  if (!release) return null

  const download = async () => {
    if (pending) return
    setPending(true)
    setState('idle')
    try {
      const result = await requestMarketDownload(release.releaseId)
      if (!isHttpUrl(result.url)) {
        setState('unavailable')
        return
      }
      window.open(result.url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      const code = marketErrorCode(error)
      if (code === MARKET_ERROR_RELEASE_REVOKED) setState('revoked')
      else if (code === MARKET_ERROR_RELEASE_UNAVAILABLE) {
        setState('unavailable')
      } else if (code === MARKET_ERROR_MARKET_OFFLINE) setState('offline')
      else handleServerError(error)
    } finally {
      setPending(false)
    }
  }

  if (state === 'revoked') {
    return (
      <p className='text-destructive text-sm leading-relaxed'>
        {t('This release has been revoked.')}
      </p>
    )
  }

  return (
    <div className='flex flex-col gap-1.5'>
      <Button
        onClick={() => void download()}
        disabled={pending}
        className='w-fit'
      >
        {pending ? t('Preparing download…') : t('Download package')}
      </Button>
      {state === 'unavailable' && (
        <p className='text-destructive text-xs'>
          {t('This release is unavailable. Refresh the page.')}
        </p>
      )}
      {state === 'offline' && (
        <p className='text-destructive text-xs'>
          {t('The marketplace is temporarily offline. Try again later.')}
        </p>
      )}
      {state === 'idle' && (
        <p className='text-muted-foreground text-xs'>
          {t('Open the downloaded package in CodeY.')}
        </p>
      )}
    </div>
  )
}
