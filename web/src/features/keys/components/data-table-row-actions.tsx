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
import {
  ArrowDataTransferHorizontalIcon,
  Copy01Icon,
  Delete02Icon,
  Link01Icon,
  PencilEdit01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { Row } from '@tanstack/react-table'
import { Power, PowerOff, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { RingMenu, type RingMenuAction } from '@/components/ring-menu'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { encodeChannelConnectionInfo } from '@/lib/channel-connection-info'
import { copyToClipboard } from '@/lib/copy-to-clipboard'
import { handleServerError } from '@/lib/handle-server-error'

import { updateApiKeyStatus } from '../api'
import { API_KEY_STATUS, ERROR_MESSAGES, SUCCESS_MESSAGES } from '../constants'
import { apiKeySchema } from '../types'
import { useApiKeys } from './api-keys-provider'

function getServerAddress(): string {
  try {
    const raw = localStorage.getItem('status')
    if (raw) {
      const status = JSON.parse(raw)
      if (status.server_address) return status.server_address as string
    }
  } catch {
    /* empty */
  }
  return window.location.origin
}

type DataTableRowActionsProps<TData> = {
  row: Row<TData>
}

export function DataTableRowActions<TData>({
  row,
}: DataTableRowActionsProps<TData>) {
  const { t } = useTranslation()
  const apiKey = apiKeySchema.parse(row.original)
  const {
    setOpen,
    setCurrentRow,
    triggerRefresh,
    setResolvedKey,
    resolveRealKey,
    loadingKeys,
  } = useApiKeys()
  const isEnabled = apiKey.status === API_KEY_STATUS.ENABLED
  const [isTogglingStatus, setIsTogglingStatus] = useState(false)
  const isRealKeyLoading = Boolean(loadingKeys[apiKey.id])

  const toggleLabel = isEnabled ? t('Disable') : t('Enable')

  const handleToggleStatus = async (
    event?: React.MouseEvent<HTMLButtonElement>
  ) => {
    event?.stopPropagation()
    const newStatus = isEnabled
      ? API_KEY_STATUS.DISABLED
      : API_KEY_STATUS.ENABLED

    setIsTogglingStatus(true)
    try {
      const result = await updateApiKeyStatus(apiKey.id, newStatus)
      if (result.success) {
        const message = isEnabled
          ? t(SUCCESS_MESSAGES.API_KEY_DISABLED)
          : t(SUCCESS_MESSAGES.API_KEY_ENABLED)
        toast.success(message)
        triggerRefresh()
      } else {
        handleServerError(result, t(ERROR_MESSAGES.STATUS_UPDATE_FAILED))
      }
    } catch (error) {
      handleServerError(error, t(ERROR_MESSAGES.UNEXPECTED))
    } finally {
      setIsTogglingStatus(false)
    }
  }

  const handleCopyKey = async () => {
    if (isRealKeyLoading) return
    const realKey = await resolveRealKey(apiKey.id)
    if (!realKey) return
    const ok = await copyToClipboard(realKey)
    if (ok) toast.success(t('Copied'))
  }

  const handleCopyConnectionInfo = async () => {
    if (isRealKeyLoading) return
    const realKey = await resolveRealKey(apiKey.id)
    if (!realKey) return
    const connStr = encodeChannelConnectionInfo(realKey, getServerAddress())
    const ok = await copyToClipboard(connStr)
    if (ok) toast.success(t('Copied'))
  }

  const handleOpenCcSwitch = async () => {
    const realKey = await resolveRealKey(apiKey.id)
    if (!realKey) return
    setResolvedKey(realKey)
    setCurrentRow(apiKey)
    setOpen('cc-switch')
  }

  // The fan spreads ±74px horizontally from its center at rest (more while
  // the spring overshoots); its center sits ~104px in from the row's right
  // edge thanks to this trailing padding, so the outermost 32px actions
  // stay inside the pinned cell instead of clipping against the scroll
  // container's right edge.
  const fanActions: RingMenuAction[] = [
    {
      key: 'copy-key',
      icon: <HugeiconsIcon icon={Copy01Icon} size={15} />,
      label: t('Copy Key'),
      disabled: isRealKeyLoading,
      onSelect: () => {
        void handleCopyKey()
      },
    },
    {
      key: 'copy-connection-info',
      icon: <HugeiconsIcon icon={Link01Icon} size={15} />,
      label: t('Copy Connection Info'),
      disabled: isRealKeyLoading,
      onSelect: () => {
        void handleCopyConnectionInfo()
      },
    },
    {
      key: 'cc-switch',
      icon: <HugeiconsIcon icon={ArrowDataTransferHorizontalIcon} size={15} />,
      label: t('CC Switch'),
      onSelect: () => {
        void handleOpenCcSwitch()
      },
    },
    {
      key: 'edit',
      icon: <HugeiconsIcon icon={PencilEdit01Icon} size={15} />,
      label: t('Edit'),
      onSelect: () => {
        setCurrentRow(apiKey)
        setOpen('update')
      },
    },
    {
      key: 'delete',
      icon: <HugeiconsIcon icon={Delete02Icon} size={15} />,
      label: t('Delete'),
      danger: true,
      onSelect: () => {
        setCurrentRow(apiKey)
        setOpen('delete')
      },
    },
  ]

  let statusIcon = <Power className='size-4' />
  if (isTogglingStatus) {
    statusIcon = <Loader2 className='size-4 animate-spin' />
  } else if (isEnabled) {
    statusIcon = <PowerOff className='size-4' />
  }

  return (
    <div className='flex items-center gap-1 pr-10'>
      <RingMenu actions={fanActions} ariaLabel={t('Quick actions')} />

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant='ghost'
              size='icon-sm'
              onClick={handleToggleStatus}
              disabled={isTogglingStatus}
              aria-label={toggleLabel}
              className={
                isEnabled
                  ? 'text-destructive hover:text-destructive'
                  : 'text-success-strong hover:text-success-strong'
              }
            />
          }
        >
          {statusIcon}
        </TooltipTrigger>
        <TooltipContent>{toggleLabel}</TooltipContent>
      </Tooltip>
    </div>
  )
}
