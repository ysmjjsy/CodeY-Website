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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  DataTablePage,
  DataTableRowActionMenu,
  useDataTable,
} from '@/components/data-table'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { handleServerError } from '@/lib/handle-server-error'

import {
  invalidateMarket,
  relistAdminExtension,
  unlistAdminExtension,
} from '../api'
import type { AdminExtension } from '../types'
import { EditExtensionDialog } from './edit-extension-dialog'
import { useExtensionColumns } from './extensions-columns'
import { PublishDialog } from './publish-dialog'

interface ExtensionsTableProps {
  data: { items: AdminExtension[]; total: number } | undefined
  isLoading: boolean
  isFetching: boolean
  pagination: { pageIndex: number; pageSize: number }
  onPaginationChange: (next: { pageIndex: number; pageSize: number }) => void
  searchSlot: React.ReactNode
  canEdit: boolean
  canPublish: boolean
}

/**
 * Server-driven list of all extensions. Metadata edits and new versions go
 * straight to the public catalog; unlist/relist stay revision-bearing so a
 * stale row surfaces a toast instead of clobbering a peer's edit.
 */
export function ExtensionsTable(props: ExtensionsTableProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const columns = useExtensionColumns()
  const [pendingAction, setPendingAction] = useState<{
    extension: AdminExtension
    action: 'unlist' | 'relist'
  } | null>(null)
  const [editing, setEditing] = useState<AdminExtension | null>(null)
  const [publishing, setPublishing] = useState<AdminExtension | null>(null)

  const visibilityMutation = useMutation({
    mutationFn: async (target: {
      extension: AdminExtension
      action: 'unlist' | 'relist'
    }) => {
      if (target.action === 'unlist') {
        return unlistAdminExtension(
          target.extension.extensionId,
          target.extension.editRevision
        )
      }
      return relistAdminExtension(
        target.extension.extensionId,
        target.extension.editRevision
      )
    },
    onSuccess: (_, target) => {
      toast.success(
        target.action === 'unlist'
          ? t('Extension unlisted')
          : t('Extension relisted')
      )
      setPendingAction(null)
      invalidateMarket(queryClient)
    },
    onError: (error) => {
      setPendingAction(null)
      invalidateMarket(queryClient)
      handleServerError(
        error,
        t('The visibility change failed. Reload and try again.')
      )
    },
  })

  const columnsWithActions = [
    ...columns,
    {
      id: 'actions',
      header: '',
      size: 130,
      cell: ({ row }: { row: { original: AdminExtension } }) => {
        const ext = row.original
        const editable = ext.distribution !== 'bundled'
        const action = ext.status === 'unlisted' ? 'relist' : 'unlist'
        return (
          <div className='flex justify-end'>
            <DataTableRowActionMenu ariaLabel={t('Open menu')} modal={false}>
              <DropdownMenuItem
                onClick={() =>
                  void navigate({
                    to: '/codey-extensions/$extensionId',
                    params: { extensionId: ext.extensionId },
                  })
                }
              >
                {t('Details')}
              </DropdownMenuItem>
              {editable && props.canEdit && (
                <DropdownMenuItem onClick={() => setEditing(ext)}>
                  {t('Edit')}
                </DropdownMenuItem>
              )}
              {editable && props.canPublish && (
                <DropdownMenuItem onClick={() => setPublishing(ext)}>
                  {t('Publish new version')}
                </DropdownMenuItem>
              )}
              {props.canPublish &&
                (ext.status === 'listed' || ext.status === 'unlisted') && (
                  <DropdownMenuItem
                    onClick={() => setPendingAction({ extension: ext, action })}
                  >
                    {action === 'unlist' ? t('Unlist') : t('Relist')}
                  </DropdownMenuItem>
                )}
            </DataTableRowActionMenu>
          </div>
        )
      },
      enableSorting: false,
      enableHiding: false,
    },
  ]

  const { table } = useDataTable({
    data: props.data?.items ?? [],
    columns: columnsWithActions,
    pagination: props.pagination,
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(props.pagination) : updater
      props.onPaginationChange(next)
    },
    manualPagination: true,
    totalCount: props.data?.total ?? 0,
  })

  return (
    <>
      <DataTablePage
        variant='continuous'
        table={table}
        columns={columnsWithActions}
        isLoading={props.isLoading}
        isFetching={props.isFetching}
        emptyTitle={t('No extensions yet')}
        emptyDescription={t('Add the first extension to start publishing.')}
        skeletonKeyPrefix='codey-ext-skeleton'
        toolbar={props.searchSlot}
        fixedHeight={false}
        paginationInFooter={false}
        applyHeaderSize
      />
      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null)
        }}
        title={
          pendingAction?.action === 'unlist'
            ? t('Unlist this extension?')
            : t('Relist this extension?')
        }
        desc={
          pendingAction?.action === 'unlist'
            ? t('New installs stop. Existing copies are unaffected.')
            : t('The extension returns to the public catalog.')
        }
        destructive={pendingAction?.action === 'unlist'}
        confirmText={
          pendingAction?.action === 'unlist' ? t('Unlist') : t('Relist')
        }
        isLoading={visibilityMutation.isPending}
        handleConfirm={() => {
          if (pendingAction) visibilityMutation.mutate(pendingAction)
        }}
      />
      {editing && (
        <EditExtensionDialog
          open
          extension={editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
          onSaved={() => setEditing(null)}
        />
      )}
      {publishing && (
        <PublishDialog
          open
          mode='version'
          extension={publishing}
          onOpenChange={(open) => {
            if (!open) setPublishing(null)
          }}
          onPublished={() => setPublishing(null)}
        />
      )}
    </>
  )
}
