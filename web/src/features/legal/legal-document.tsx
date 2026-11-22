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
import { FileWarning } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  PublicAmbientGlow,
  PublicLayout,
  PublicSiteFooter,
} from '@/components/layout'
import { RichContent } from '@/components/rich-content'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { isHttpUrl, isLikelyHtml } from '@/lib/content-format'

import type { LegalDocumentResponse } from './types'

type LegalDocumentProps = {
  title: string
  queryKey: string
  fetchDocument: () => Promise<LegalDocumentResponse>
  emptyMessage: string
}

export function LegalDocument({
  title,
  queryKey,
  fetchDocument,
  emptyMessage,
}: LegalDocumentProps) {
  const { t } = useTranslation()
  const { data, isLoading } = useQuery({
    queryKey: [queryKey],
    queryFn: fetchDocument,
    staleTime: 10 * 60 * 1000,
  })

  const rawContent = data?.data?.trim() ?? ''
  const hasContent = rawContent.length > 0
  const isUrl = hasContent && isHttpUrl(rawContent)
  const contentIsHtml = hasContent && isLikelyHtml(rawContent)
  const success = data?.success ?? false

  if (isLoading) {
    return (
      <PublicLayout showMainContainer={false}>
        <div className='relative flex min-h-svh flex-col'>
          <PublicAmbientGlow />
          <main className='relative mx-auto w-full max-w-4xl flex-1 px-6 pt-24 pb-16 sm:pt-28'>
            <div className='flex flex-col gap-4'>
              <Skeleton className='h-8 w-[45%]' />
              <Skeleton className='h-4 w-full' />
              <Skeleton className='h-4 w-[90%]' />
              <Skeleton className='h-4 w-[80%]' />
            </div>
          </main>
          <PublicSiteFooter />
        </div>
      </PublicLayout>
    )
  }

  if (!success || !hasContent) {
    return (
      <PublicLayout showMainContainer={false}>
        <div className='relative flex min-h-svh flex-col'>
          <PublicAmbientGlow />
          <main className='relative mx-auto w-full max-w-2xl flex-1 px-6 pt-24 pb-16 sm:pt-28'>
            <Card className='border-dashed'>
              <CardHeader className='flex flex-row items-center gap-4'>
                <div className='bg-muted border-border rounded-md border p-2'>
                  <FileWarning className='text-muted-foreground h-5 w-5' />
                </div>
                <div className='space-y-1'>
                  <CardTitle as='h1' className='text-base font-semibold'>
                    {title}
                  </CardTitle>
                  <p className='text-muted-foreground text-sm'>
                    {data?.message || emptyMessage}
                  </p>
                </div>
              </CardHeader>
            </Card>
          </main>
          <PublicSiteFooter />
        </div>
      </PublicLayout>
    )
  }

  if (isUrl) {
    return (
      <PublicLayout showMainContainer={false}>
        <div className='relative flex min-h-svh flex-col'>
          <PublicAmbientGlow />
          <main className='relative mx-auto w-full max-w-2xl flex-1 px-6 pt-24 pb-16 sm:pt-28'>
            <Card>
              <CardHeader>
                <CardTitle as='h1'>{title}</CardTitle>
              </CardHeader>
              <CardContent className='space-y-4'>
                <p className='text-muted-foreground text-sm'>
                  {t(
                    'The administrator configured an external link for this document.'
                  )}
                </p>
                <Button
                  render={
                    <a
                      href={rawContent}
                      target='_blank'
                      rel='noopener noreferrer'
                    />
                  }
                >
                  {t('View document')}
                </Button>
              </CardContent>
            </Card>
          </main>
          <PublicSiteFooter />
        </div>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout showMainContainer={false}>
      {contentIsHtml ? (
        <RichContent mode='html' htmlVariant='isolated' content={rawContent} />
      ) : (
        <div className='relative flex min-h-svh flex-col'>
          <PublicAmbientGlow />
          <main className='relative mx-auto w-full max-w-4xl flex-1 px-6 pt-24 pb-16 sm:pt-28'>
            <div className='border-border mb-8 border-b pb-6'>
              <h1 className='text-3xl font-semibold tracking-[-0.03em]'>
                {title}
              </h1>
            </div>

            <RichContent
              mode='markdown'
              content={rawContent}
              className='prose-neutral dark:prose-invert max-w-none'
            />
          </main>
          <PublicSiteFooter />
        </div>
      )}
    </PublicLayout>
  )
}
