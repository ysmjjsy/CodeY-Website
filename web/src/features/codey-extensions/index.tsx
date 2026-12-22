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
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { hasPermission } from '@/lib/admin-permissions'
import { useAuthStore } from '@/stores/auth-store'

import { listAdminExtensions } from './api'
import { AdminToolbar } from './components/admin-toolbar'
import { AuditList } from './components/audit-list'
import { ExtensionsTable } from './components/extensions-table'
import { PublishDialog } from './components/publish-dialog'
import { ADMIN_PAGE_SIZE } from './constants'

const route = getRouteApi('/_authenticated/codey-extensions/')

/**
 * Admin console home for the CodeY marketplace. Filters live in the URL so a
 * triage view is shareable; adding an extension is one dialog that publishes
 * straight to the public catalog.
 */
export function CodeyExtensions() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const search = route.useSearch()
  const routeNavigate = route.useNavigate()
  const [publishOpen, setPublishOpen] = useState(false)
  const [tab, setTab] = useState('inventory')

  const user = useAuthStore((state) => state.auth.user)
  const canEdit = hasPermission(user, 'codey_market', 'edit')
  const canPublish = hasPermission(user, 'codey_market', 'publish')
  const pageSize = search.pageSize ?? ADMIN_PAGE_SIZE
  const page = search.page ?? 1
  const extensionsQuery = useQuery({
    queryKey: [
      'codey-admin-extensions',
      search.kind ?? '',
      search.status ?? '',
      search.q ?? '',
      page,
      pageSize,
    ],
    queryFn: () =>
      listAdminExtensions({
        kind: search.kind,
        status: search.status,
        q: search.q,
        page,
        pageSize,
      }),
    placeholderData: (previous) => previous,
  })
  const patchSearch = (patch: Partial<typeof search>) =>
    void routeNavigate({
      replace: true,
      search: (previous) => ({
        ...previous,
        page: undefined,
        ...patch,
      }),
    })

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>
          {t('CodeY extensions')}
        </SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          {canPublish && (
            <Button size='sm' onClick={() => setPublishOpen(true)}>
              <Plus className='size-4' />
              {t('New extension')}
            </Button>
          )}
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <div className='space-y-4'>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value='inventory'>{t('Extensions')}</TabsTrigger>
                <TabsTrigger value='audit'>{t('Audit trail')}</TabsTrigger>
              </TabsList>
              <TabsContent value='inventory' className='mt-3'>
                {extensionsQuery.isError ? (
                  <ErrorState
                    title={t('The extension inventory failed to load')}
                    description={t(
                      'Check the marketplace configuration and retry.'
                    )}
                    onRetry={() => void extensionsQuery.refetch()}
                  />
                ) : (
                  <ExtensionsTable
                    canEdit={canEdit}
                    canPublish={canPublish}
                    data={extensionsQuery.data}
                    isLoading={extensionsQuery.isLoading}
                    isFetching={extensionsQuery.isFetching}
                    pagination={{
                      pageIndex: page - 1,
                      pageSize,
                    }}
                    onPaginationChange={(next) =>
                      void routeNavigate({
                        replace: true,
                        search: (previous) => ({
                          ...previous,
                          page: next.pageIndex + 1,
                          pageSize: next.pageSize,
                        }),
                      })
                    }
                    searchSlot={
                      <AdminToolbar
                        kind={search.kind}
                        status={search.status}
                        q={search.q}
                        onKindChange={(kind) => patchSearch({ kind })}
                        onStatusChange={(status) => patchSearch({ status })}
                        onQueryChange={(q) => patchSearch({ q })}
                      />
                    }
                  />
                )}
              </TabsContent>
              <TabsContent value='audit' className='mt-3'>
                <AuditList />
              </TabsContent>
            </Tabs>
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>
      {publishOpen && (
        <PublishDialog
          open
          mode='create'
          onOpenChange={setPublishOpen}
          onPublished={(result) => {
            setPublishOpen(false)
            void navigate({
              to: '/codey-extensions/$extensionId',
              params: { extensionId: result.extension.extensionId },
            })
          }}
        />
      )}
    </>
  )
}
