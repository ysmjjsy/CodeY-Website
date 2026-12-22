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
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import { handleServerError } from '@/lib/handle-server-error'

import {
  adminErrorCode,
  invalidateMarket,
  patchAdminExtension,
  type AdminExtensionPatch,
} from '../api'
import {
  metadataFormSchema,
  parseTags,
  type MetadataFormValues,
} from '../lib/extension-form'
import {
  adminText,
  formLocale,
  localizedField,
  mergeLocalized,
} from '../lib/extension-text'
import type { AdminExtension, AdminLocalizedText } from '../types'
import { ExtensionMetadataFields } from './extension-metadata-fields'

interface EditExtensionDialogProps {
  open: boolean
  extension: AdminExtension
  onOpenChange: (open: boolean) => void
  onSaved?: (extension: AdminExtension) => void
}

function readLocalized(
  value: AdminLocalizedText | undefined,
  locale: string,
  language: string
): string {
  return localizedField(value, locale) || adminText(value, language, '')
}

export function EditExtensionDialog(props: EditExtensionDialogProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const language = i18n.resolvedLanguage || i18n.language
  const locale = formLocale(language)
  const ext = props.extension
  const [values] = useState<MetadataFormValues>(() => ({
    name: readLocalized(ext.displayName, locale, language),
    summary: readLocalized(ext.summary, locale, language),
    publisher: readLocalized(ext.publisher, locale, language),
    category: ext.category || 'productivity',
    icon: ext.icon || 'puzzle',
    rank: ext.rank ?? 0,
    featured: Boolean(ext.featured),
    description: readLocalized(ext.description, locale, language),
    tags: ext.tags?.join(', ') ?? '',
  }))
  const form = useForm<MetadataFormValues>({
    resolver: zodResolver(metadataFormSchema),
    defaultValues: values,
  })

  const mutation = useMutation({
    mutationFn: (patch: AdminExtensionPatch) =>
      patchAdminExtension(ext.extensionId, patch),
    onSuccess: (result) => {
      toast.success(t('Changes saved'))
      invalidateMarket(queryClient)
      props.onOpenChange(false)
      props.onSaved?.(result.extension)
    },
    onError: (error) => {
      if (adminErrorCode(error) === 'revision-conflict') {
        invalidateMarket(queryClient)
        handleServerError(
          error,
          t('This extension changed elsewhere. Reload and try again.')
        )
        return
      }
      handleServerError(error, t('The extension could not be updated'))
    },
  })

  const close = () => {
    if (mutation.isPending) return
    props.onOpenChange(false)
  }

  const submit = (formValues: MetadataFormValues) => {
    mutation.mutate({
      expectedRevision: ext.editRevision,
      displayName: mergeLocalized(ext.displayName, formValues.name, locale),
      summary: mergeLocalized(ext.summary, formValues.summary, locale),
      publisher: mergeLocalized(ext.publisher, formValues.publisher, locale),
      description: mergeLocalized(
        ext.description,
        formValues.description,
        locale
      ),
      category: formValues.category,
      icon: formValues.icon,
      tags: parseTags(formValues.tags),
      rank: formValues.rank,
      featured: formValues.featured,
    })
  }

  const pending = mutation.isPending
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      title={t('Edit extension')}
      description={t('Changes take effect on the marketplace right away.')}
      contentClassName='sm:max-w-2xl'
      footer={
        <>
          <Button
            variant='outline'
            type='button'
            onClick={close}
            disabled={pending}
          >
            {t('Cancel')}
          </Button>
          <Button form='edit-extension-form' type='submit' disabled={pending}>
            {t('Save')}
          </Button>
        </>
      }
    >
      <Form {...form}>
        <form
          id='edit-extension-form'
          className='py-1'
          onSubmit={form.handleSubmit(submit)}
        >
          <ExtensionMetadataFields extraCategory={ext.category} />
        </form>
      </Form>
    </Dialog>
  )
}
