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
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { handleServerError } from '@/lib/handle-server-error'

import {
  adminErrorCode,
  adminValidationReport,
  invalidateMarket,
  publishAdminDirect,
  type DirectPublishInput,
  type DirectPublishResult,
} from '../api'
import {
  KIND_LABEL_KEYS,
  TARGET_OPTIONS,
  UPLOAD_LIMIT_BYTES,
} from '../constants'
import {
  defaultPublishValues,
  parseTags,
  publishFormSchema,
  type PublishFormValues,
} from '../lib/extension-form'
import { formLocale, singleLocalized } from '../lib/extension-text'
import { buildMcpTemplate } from '../lib/mcp-template'
import type { AdminExtension, AdminKind } from '../types'
import { ExtensionMetadataFields } from './extension-metadata-fields'
import { ValidationReport } from './validation-report'

interface PublishDialogProps {
  open: boolean
  mode: 'create' | 'version'
  extension?: AdminExtension
  onOpenChange: (open: boolean) => void
  onPublished?: (result: DirectPublishResult) => void
}

function initialValues(
  mode: 'create' | 'version',
  extension?: AdminExtension
): PublishFormValues {
  const values = defaultPublishValues(mode, extension?.kind ?? 'skill')
  if (!extension) return values
  return {
    ...values,
    mcpName: extension.runtimeKey ?? '',
  }
}

function fileAccept(kind: AdminKind): string {
  if (kind === 'skill') return '.zip,application/zip'
  return '.tgz,.tar.gz,application/gzip,application/x-gzip'
}

export function PublishDialog(props: PublishDialogProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const language = i18n.resolvedLanguage || i18n.language
  const locale = formLocale(language)
  const ext = props.extension
  const [values] = useState(() => initialValues(props.mode, ext))
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [report, setReport] =
    useState<ReturnType<typeof adminValidationReport>>()
  const [advancedOpen, setAdvancedOpen] = useState(false)

  const form = useForm<PublishFormValues>({
    resolver: zodResolver(publishFormSchema),
    defaultValues: values,
  })
  const kind = form.watch('kind')
  const creating = props.mode === 'create'
  const errors = form.formState.errors
  const advancedHasError = Boolean(
    errors.headerNames || errors.secretNames || errors.targets
  )

  const mutation = useMutation({
    mutationFn: (input: { payload: DirectPublishInput; file?: File }) =>
      publishAdminDirect(input.payload, input.file),
    onSuccess: (result) => {
      const warnings = result.release.validation?.warnings?.length ?? 0
      toast.success(
        props.mode === 'create'
          ? t('Extension published')
          : t('New version published'),
        warnings > 0
          ? {
              description: t(
                'Validation passed with warnings; review them in the version details.'
              ),
            }
          : undefined
      )
      invalidateMarket(queryClient)
      props.onOpenChange(false)
      props.onPublished?.(result)
    },
    onError: (error) => {
      const validation = adminValidationReport(error)
      if (validation) {
        setReport(validation)
        return
      }
      const code = adminErrorCode(error)
      if (code === 'identity-conflict' || code === 'revision-conflict') {
        handleServerError(
          error,
          t(
            'This version conflicts with an existing extension. Reload and try again.'
          )
        )
        return
      }
      handleServerError(error, t('The extension could not be published'))
    },
  })

  const close = () => {
    if (mutation.isPending) return
    props.onOpenChange(false)
  }

  const submit = async (formValues: PublishFormValues) => {
    setReport(undefined)
    setFileError(null)
    const publishKind = creating
      ? formValues.kind
      : (ext?.kind ?? formValues.kind)
    if (publishKind !== 'mcp') {
      if (!file) {
        setFileError(t('Choose a file to upload'))
        return
      }
      if (file.size > UPLOAD_LIMIT_BYTES[publishKind]) {
        setFileError(t('The file exceeds the size limit'))
        return
      }
    }
    const payload: DirectPublishInput = {
      release: {
        version:
          publishKind === 'plugin' ? undefined : formValues.version.trim(),
        changelog: singleLocalized(formValues.changelog, locale),
        ...(publishKind === 'plugin' ? { targets: formValues.targets } : {}),
      },
    }
    if (creating) {
      payload.extension = {
        kind: publishKind,
        displayName: singleLocalized(formValues.name, locale),
        summary: singleLocalized(formValues.summary, locale),
        publisher: singleLocalized(formValues.publisher, locale),
        description: singleLocalized(formValues.description, locale),
        category: formValues.category,
        icon: formValues.icon,
        tags: parseTags(formValues.tags),
        rank: formValues.rank,
        featured: formValues.featured,
      }
    } else {
      payload.extensionId = ext?.extensionId
    }
    if (publishKind === 'mcp') {
      payload.mcpTemplate = buildMcpTemplate({
        name: creating
          ? formValues.mcpName
          : (ext?.runtimeKey ?? formValues.mcpName),
        url: formValues.mcpUrl,
        authMethod: formValues.authMethod,
        headerNames: formValues.headerNames,
        secretNames: formValues.secretNames,
      })
    }
    try {
      await mutation.mutateAsync({
        payload,
        file: publishKind === 'mcp' ? undefined : (file ?? undefined),
      })
    } catch {
      // onError already surfaced the failure in the dialog.
    }
  }

  const pending = mutation.isPending

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      title={creating ? t('New extension') : t('Publish new version')}
      description={
        creating
          ? t(
              'Upload a package or connection template. It goes live as soon as validation passes.'
            )
          : t('Published versions cannot be edited.')
      }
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
          <Button
            form='publish-extension-form'
            type='submit'
            disabled={pending}
          >
            {creating ? t('Publish') : t('Publish new version')}
          </Button>
        </>
      }
    >
      <Form {...form}>
        <form
          id='publish-extension-form'
          className='space-y-4 py-1'
          onSubmit={form.handleSubmit(submit)}
        >
          {creating && (
            <FormField
              control={form.control}
              name='kind'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Kind')}</FormLabel>
                  <FormControl>
                    <NativeSelect
                      {...field}
                      onChange={(event) => {
                        field.onChange(event)
                        setFile(null)
                        setFileError(null)
                        setReport(undefined)
                      }}
                    >
                      {(['skill', 'mcp', 'plugin'] as const).map((entry) => (
                        <NativeSelectOption key={entry} value={entry}>
                          {t(KIND_LABEL_KEYS[entry])}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          {creating && <ExtensionMetadataFields />}
          {kind !== 'mcp' && (
            <div className='grid gap-2'>
              <label
                className='text-sm leading-none font-medium'
                htmlFor='publish-extension-file'
              >
                {kind === 'skill'
                  ? t('Skill package (.zip)')
                  : t('Plugin package (.tgz)')}
              </label>
              <Input
                id='publish-extension-file'
                key={kind}
                type='file'
                accept={fileAccept(kind)}
                disabled={pending}
                aria-invalid={fileError ? true : undefined}
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null)
                  setFileError(null)
                  setReport(undefined)
                }}
              />
              {fileError ? (
                <p role='alert' className='text-destructive text-sm'>
                  {fileError}
                </p>
              ) : null}
              {kind === 'plugin' ? (
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'The plugin ID and version are read from package.json in the archive.'
                  )}
                </p>
              ) : null}
            </div>
          )}
          {kind === 'mcp' && (
            <div className='grid gap-4 sm:grid-cols-2'>
              {creating && (
                <FormField
                  control={form.control}
                  name='mcpName'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Connection name')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder='demo-search'
                          autoComplete='off'
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <FormField
                control={form.control}
                name='mcpUrl'
                render={({ field }) => (
                  <FormItem className={creating ? '' : 'sm:col-span-2'}>
                    <FormLabel>{t('Endpoint URL')}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder='https://mcp.example.com/mcp'
                        autoComplete='off'
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='authMethod'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Authorization')}</FormLabel>
                    <FormControl>
                      <NativeSelect {...field} className='w-full'>
                        <NativeSelectOption value='header'>
                          {t('Header credentials')}
                        </NativeSelectOption>
                        <NativeSelectOption value='oauth'>
                          OAuth
                        </NativeSelectOption>
                      </NativeSelect>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          )}
          {kind !== 'plugin' && (
            <FormField
              control={form.control}
              name='version'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Version')}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder='1.0.0' autoComplete='off' />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          <FormField
            control={form.control}
            name='changelog'
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {creating
                    ? t('Changelog (optional)')
                    : t("What's new (optional)")}
                </FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {(kind === 'plugin' || kind === 'mcp') && (
            <Collapsible
              open={advancedOpen || advancedHasError}
              onOpenChange={setAdvancedOpen}
            >
              <CollapsibleTrigger className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium'>
                <ChevronDown className='size-4' aria-hidden='true' />
                {t('Advanced settings')}
              </CollapsibleTrigger>
              <CollapsibleContent className='mt-3 grid gap-4 sm:grid-cols-2'>
                {kind === 'plugin' && (
                  <FormField
                    control={form.control}
                    name='targets'
                    render={({ field }) => (
                      <FormItem className='sm:col-span-2'>
                        <FormLabel>{t('Desktop targets')}</FormLabel>
                        <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
                          {TARGET_OPTIONS.map((target) => (
                            <label
                              key={target}
                              className='flex items-center gap-2 text-sm'
                            >
                              <Checkbox
                                checked={field.value.includes(target)}
                                onCheckedChange={(next) => {
                                  if (next === true) {
                                    field.onChange([...field.value, target])
                                  } else {
                                    field.onChange(
                                      field.value.filter(
                                        (item) => item !== target
                                      )
                                    )
                                  }
                                }}
                              />
                              <span className='font-mono text-xs'>
                                {target}
                              </span>
                            </label>
                          ))}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                {kind === 'mcp' && (
                  <>
                    <FormField
                      control={form.control}
                      name='headerNames'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t('Header names (comma-separated)')}
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder='Authorization'
                              autoComplete='off'
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name='secretNames'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t('Secret names (comma-separated)')}
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder='DEMO_SEARCH_API_KEY'
                              autoComplete='off'
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <p className='text-muted-foreground text-xs sm:col-span-2'>
                      {t(
                        'Enter names only. Keep secret values on the desktop.'
                      )}
                    </p>
                  </>
                )}
              </CollapsibleContent>
            </Collapsible>
          )}
          {report ? <ValidationReport report={report} /> : null}
        </form>
      </Form>
    </Dialog>
  )
}
