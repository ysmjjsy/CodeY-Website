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
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Checkbox } from '@/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

import { CATEGORY_LABEL_KEYS, CATEGORY_OPTIONS } from '../constants'
import type { MetadataFormValues } from '../lib/extension-form'
import { IconPicker } from './icon-picker'

export function ExtensionMetadataFields(props: { extraCategory?: string }) {
  const { t } = useTranslation()
  const form = useFormContext<MetadataFormValues>()
  const [open, setOpen] = useState(false)
  const extraCategory = props.extraCategory
  const errors = form.formState.errors
  const hasError = Boolean(errors.description || errors.tags)
  return (
    <div className='grid gap-4 sm:grid-cols-2'>
      <FormField
        control={form.control}
        name='name'
        render={({ field }) => (
          <FormItem className='sm:col-span-2'>
            <FormLabel>{t('Name')}</FormLabel>
            <FormControl>
              <Input {...field} autoComplete='off' />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='summary'
        render={({ field }) => (
          <FormItem className='sm:col-span-2'>
            <FormLabel>{t('Summary')}</FormLabel>
            <FormControl>
              <Textarea rows={2} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='publisher'
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('Publisher')}</FormLabel>
            <FormControl>
              <Input {...field} autoComplete='off' />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='category'
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('Category')}</FormLabel>
            <FormControl>
              <NativeSelect {...field}>
                {extraCategory && !CATEGORY_LABEL_KEYS[extraCategory] && (
                  <NativeSelectOption value={extraCategory}>
                    {extraCategory}
                  </NativeSelectOption>
                )}
                {CATEGORY_OPTIONS.map((category) => (
                  <NativeSelectOption key={category} value={category}>
                    {t(CATEGORY_LABEL_KEYS[category])}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='icon'
        render={({ field }) => (
          <FormItem className='sm:col-span-2'>
            <FormLabel>{t('Icon')}</FormLabel>
            <FormControl>
              <IconPicker value={field.value} onChange={field.onChange} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='featured'
        render={({ field }) => (
          <FormItem className='flex items-center gap-2 py-2'>
            <FormControl>
              <Checkbox
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            </FormControl>
            <FormLabel>{t('Featured')}</FormLabel>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name='rank'
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('Rank')}</FormLabel>
            <FormControl>
              <Input
                type='number'
                {...field}
                value={Number.isNaN(field.value) ? '' : field.value}
                onChange={(event) => field.onChange(event.target.valueAsNumber)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <Collapsible
        className='sm:col-span-2'
        open={open || hasError}
        onOpenChange={setOpen}
      >
        <CollapsibleTrigger className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium'>
          <ChevronDown className='size-4' aria-hidden='true' />
          {t('More details')}
        </CollapsibleTrigger>
        <CollapsibleContent className='mt-3 grid gap-4 sm:grid-cols-2'>
          <FormField
            control={form.control}
            name='description'
            render={({ field }) => (
              <FormItem className='sm:col-span-2'>
                <FormLabel>{t('Description')}</FormLabel>
                <FormControl>
                  <Textarea rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='tags'
            render={({ field }) => (
              <FormItem className='sm:col-span-2'>
                <FormLabel>{t('Tags (comma-separated)')}</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
