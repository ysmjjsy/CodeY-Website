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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { toIntlLocale } from '@/i18n/languages'
import { hasPermission } from '@/lib/admin-permissions'
import { formatNumber } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'
import { useAuthStore } from '@/stores/auth-store'

import {
  invalidateMarket,
  getAdminExtension,
  relistAdminExtension,
  unlistAdminExtension,
} from './api'
import { EditExtensionDialog } from './components/edit-extension-dialog'
import { PublishDialog } from './components/publish-dialog'
import { ValidationReport } from './components/validation-report'
import {
  ADMIN_STATUS_LABELS,
  KIND_LABEL_KEYS,
  RELEASE_STATUS_LABELS,
} from './constants'
import { adminText } from './lib/extension-text'
import type { AdminExtension } from './types'

function formatDate(
  value: string | undefined,
  locale: string | undefined
): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function ExtensionDetail(props: { extensionId: string }) {
  const { t, i18n } = useTranslation()
  const user = useAuthStore((state) => state.auth.user)
  const canEdit = hasPermission(user, 'codey_market', 'edit')
  const canPublish = hasPermission(user, 'codey_market', 'publish')
  const [form, setForm] = useState<'edit' | 'version' | null>(null)
  const [visConfirm, setVisConfirm] = useState(false)
  const client = useQueryClient()
  const id = props.extensionId
  const query = useQuery({
    queryKey: ['codey-admin-extensions', 'detail', id],
    queryFn: () => getAdminExtension(id),
    refetchOnWindowFocus: false,
  })
  const ext = query.data
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const visibility = useMutation({
    mutationFn: (extension: AdminExtension) =>
      extension.status === 'unlisted'
        ? relistAdminExtension(extension.extensionId, extension.editRevision)
        : unlistAdminExtension(extension.extensionId, extension.editRevision),
    onSuccess: (_, extension) => {
      toast.success(
        extension.status === 'unlisted'
          ? t('Extension relisted')
          : t('Extension unlisted')
      )
      setVisConfirm(false)
      invalidateMarket(client)
    },
    onError: (error) => {
      setVisConfirm(false)
      invalidateMarket(client)
      handleServerError(
        error,
        t('The visibility change failed. Reload and try again.')
      )
    },
  })
  const status = ext ? ADMIN_STATUS_LABELS[ext.status] : undefined
  const releases = [...(ext?.releases ?? [])].sort((a, b) =>
    a.createdAt && b.createdAt ? b.createdAt.localeCompare(a.createdAt) : 0
  )
  const editable = canEdit && ext?.distribution !== 'bundled'
  const publishable = canPublish && ext?.distribution !== 'bundled'
  const unlisting = ext?.status === 'listed'

  return (
    <SectionPageLayout>
      <SectionPageLayout.Breadcrumb>
        <Link
          className='text-muted-foreground text-sm hover:underline'
          to='/codey-extensions'
        >
          {t('CodeY extensions')}
        </Link>
      </SectionPageLayout.Breadcrumb>
      <SectionPageLayout.Title>
        {adminText(ext?.displayName, i18n.language, ext?.slug ?? id)}
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        {ext && editable && (
          <Button variant='outline' onClick={() => setForm('edit')}>
            {t('Edit')}
          </Button>
        )}
        {ext && publishable && (
          <Button onClick={() => setForm('version')}>
            {t('Publish new version')}
          </Button>
        )}
        {ext &&
          canPublish &&
          (ext.status === 'listed' || ext.status === 'unlisted') && (
            <Button variant='outline' onClick={() => setVisConfirm(true)}>
              {unlisting ? t('Unlist') : t('Relist')}
            </Button>
          )}
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        {query.isLoading && <LoadingState />}
        {query.isError && (
          <ErrorState
            title={t('This extension could not be loaded')}
            onRetry={() => void query.refetch()}
          />
        )}
        {ext && (
          <div className='max-w-5xl space-y-5 wrap-anywhere'>
            <div className='flex flex-wrap items-center gap-2 text-sm'>
              <Badge variant='outline'>{t(KIND_LABEL_KEYS[ext.kind])}</Badge>
              {status && (
                <Badge variant={status.variant}>{t(status.labelKey)}</Badge>
              )}
              {ext.featured ? (
                <Badge variant='secondary'>{t('Featured')}</Badge>
              ) : null}
            </div>
            <p>{adminText(ext.summary, i18n.language)}</p>
            <p className='text-muted-foreground text-sm'>
              {[
                adminText(ext.publisher, i18n.language),
                ext.category,
                ...(ext.tags ?? []),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {ext.description ? (
              <p className='text-sm whitespace-pre-wrap'>
                {adminText(ext.description, i18n.language)}
              </p>
            ) : null}
            <h2 className='text-lg font-semibold'>{t('Versions')}</h2>
            {!releases.length && (
              <EmptyState
                title={t('No versions yet')}
                description={t(
                  'Publish a version to make this extension available.'
                )}
              />
            )}
            {releases.map((release) => {
              const meta = RELEASE_STATUS_LABELS[release.status]
              return (
                <div
                  key={`${release.releaseId}-${release.editRevision}`}
                  className='space-y-2 rounded-lg border p-3'
                >
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='font-mono text-sm font-medium'>
                      v{release.version}
                    </span>
                    <Badge variant={meta?.variant ?? 'outline'}>
                      {meta ? t(meta.labelKey) : release.status}
                    </Badge>
                    <span className='text-muted-foreground ms-auto text-xs'>
                      {formatDate(
                        release.publishedAt ?? release.updatedAt,
                        locale
                      )}
                    </span>
                  </div>
                  {release.changelog ? (
                    <p className='text-sm whitespace-pre-wrap'>
                      {adminText(release.changelog, i18n.language)}
                    </p>
                  ) : null}
                  {release.validation &&
                  (!release.validation.valid ||
                    (release.validation.warnings?.length ?? 0) > 0) ? (
                    <ValidationReport report={release.validation} />
                  ) : null}
                </div>
              )
            })}
            <Collapsible>
              <CollapsibleTrigger className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium'>
                <ChevronDown className='size-4' aria-hidden='true' />
                {t('Technical details')}
              </CollapsibleTrigger>
              <CollapsibleContent className='mt-3 space-y-3 text-xs'>
                <dl className='grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]'>
                  <dt className='text-muted-foreground'>{t('Extension ID')}</dt>
                  <dd className='flex items-center gap-1 font-mono'>
                    {ext.extensionId}
                    <CopyButton
                      value={ext.extensionId}
                      size='icon-xs'
                      aria-label={t('Copy extension ID')}
                    />
                  </dd>
                  <dt className='text-muted-foreground'>{t('Slug')}</dt>
                  <dd className='font-mono'>{ext.slug}</dd>
                  {ext.runtimeKey ? (
                    <>
                      <dt className='text-muted-foreground'>
                        {t('Runtime key')}
                      </dt>
                      <dd className='font-mono'>{ext.runtimeKey}</dd>
                    </>
                  ) : null}
                  <dt className='text-muted-foreground'>{t('Revision')}</dt>
                  <dd className='font-mono'>{ext.editRevision}</dd>
                  {ext.distribution ? (
                    <>
                      <dt className='text-muted-foreground'>
                        {t('Distribution')}
                      </dt>
                      <dd className='font-mono'>{ext.distribution}</dd>
                    </>
                  ) : null}
                </dl>
                {releases.map((release) => (
                  <div
                    key={`tech-${release.releaseId}-${release.editRevision}`}
                    className='space-y-1 border-t pt-2 font-mono'
                  >
                    <div>
                      v{release.version} · {release.releaseId} ·{' '}
                      {release.status} · rev {release.editRevision}
                    </div>
                    {release.payloadSha256 ? (
                      <div className='break-all'>
                        SHA-256 {release.payloadSha256}
                      </div>
                    ) : null}
                    {release.payloadSizeBytes != null ? (
                      <div>
                        {t('Size')}{' '}
                        {formatNumber(release.payloadSizeBytes, locale)} B
                        {release.catalogRevision != null
                          ? ` · ${t('Catalog revision')} ${release.catalogRevision}`
                          : ''}
                      </div>
                    ) : null}
                    {ext.kind === 'plugin' && release.targets?.length ? (
                      <div className='break-all'>
                        {t('Desktop targets')} {release.targets.join(', ')}
                      </div>
                    ) : null}
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
            {form === 'edit' && (
              <EditExtensionDialog
                open
                extension={ext}
                onOpenChange={(open) => {
                  if (!open) setForm(null)
                }}
                onSaved={() => setForm(null)}
              />
            )}
            {form === 'version' && (
              <PublishDialog
                open
                mode='version'
                extension={ext}
                onOpenChange={(open) => {
                  if (!open) setForm(null)
                }}
                onPublished={() => setForm(null)}
              />
            )}
            <ConfirmDialog
              open={visConfirm}
              onOpenChange={setVisConfirm}
              title={
                unlisting
                  ? t('Unlist this extension?')
                  : t('Relist this extension?')
              }
              desc={
                unlisting
                  ? t('New installs stop. Existing copies are unaffected.')
                  : t('The extension returns to the public catalog.')
              }
              destructive={unlisting}
              confirmText={unlisting ? t('Unlist') : t('Relist')}
              isLoading={visibility.isPending}
              handleConfirm={() => {
                if (ext) visibility.mutate(ext)
              }}
            />
          </div>
        )}
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
