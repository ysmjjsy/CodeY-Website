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
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import {
  SideDrawerSection,
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerFooterClassName,
  sideDrawerHeaderClassName,
  sideDrawerSwitchItemClassName,
} from '@/components/drawer-layout'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import type { CloudPlan } from '@/features/cloud/types'
import { formatQuota } from '@/lib/format'

import { saveNode, savePlan } from '../api'
import { planStatuses, nodeStatuses } from '../constants'
import { useAdminAction } from '../hooks/use-admin-action'
import {
  nodeSchema,
  planDefaults,
  planSchema,
  planInput,
  type PlanValues,
  type NodeValues,
} from '../lib/forms'
import type { CloudNode } from '../types'

function Editor(props: {
  title: string
  busy: boolean
  close: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !props.busy) props.close()
      }}
    >
      <SheetContent className={sideDrawerContentClassName('sm:max-w-[560px]')}>
        <SheetHeader className={sideDrawerHeaderClassName()}>
          <SheetTitle>{props.title}</SheetTitle>
        </SheetHeader>
        {props.children}
        <SheetFooter className={sideDrawerFooterClassName()}>
          <Button disabled={props.busy} variant='outline' onClick={props.close}>
            {t('Cancel')}
          </Button>
          <Button disabled={props.busy} type='submit' form='cloud-editor'>
            {t('Save changes')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
type FieldProps = {
  name: keyof NodeValues | keyof PlanValues
  label: string
  type?: 'decimal' | 'integer' | 'text' | 'multiline'
  choices?: Record<string, string>
}
function ResourceField(props: FieldProps) {
  const { t } = useTranslation()
  const options = Object.entries(props.choices ?? {}).map(
    ([value, labelKey]) => ({ value, label: t(labelKey) })
  )
  return (
    <FormField
      name={props.name}
      render={({ field }) => {
        let input = (
          <FormControl>
            <Input {...field} />
          </FormControl>
        )
        if (props.type === 'integer' || props.type === 'decimal') {
          input = (
            <FormControl>
              <Input
                {...field}
                type='number'
                step={props.type === 'integer' ? 1 : 'any'}
                value={Number.isNaN(field.value) ? '' : field.value}
                onChange={(event) => field.onChange(event.target.valueAsNumber)}
              />
            </FormControl>
          )
        }
        if (props.type === 'multiline') {
          input = (
            <FormControl>
              <Textarea {...field} />
            </FormControl>
          )
        }
        if (options.length) {
          input = (
            <Select
              items={options}
              value={field.value}
              onValueChange={field.onChange}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent alignItemWithTrigger={false}>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
        return (
          <FormItem>
            <FormLabel>{props.label}</FormLabel>
            {input}
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}
export function PlanEditor(props: { plan?: CloudPlan; close: () => void }) {
  const { t } = useTranslation()
  const form = useForm<PlanValues>({
    defaultValues: planDefaults(props.plan),
    resolver: zodResolver(planSchema(t)),
  })
  const save = useAdminAction(
    (values: PlanValues) => savePlan(planInput(values), props.plan?.id),
    props.close
  )
  const paid = form.watch('billing_type') === 'paid'
  const quota = form.watch('price_quota')
  return (
    <Editor
      title={props.plan ? t('Edit Plan') : t('Create Plan')}
      busy={save.isPending}
      close={props.close}
    >
      <Form {...form}>
        <form
          noValidate
          className={sideDrawerFormClassName()}
          id='cloud-editor'
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <SideDrawerSection>
            <ResourceField name='name' label={t('Name')} />
            <ResourceField
              name='description'
              label={t('Description')}
              type='multiline'
            />
            <ResourceField name='cover' label={t('Cover URL')} />
          </SideDrawerSection>
          <SideDrawerSection>
            <h3 className='font-medium'>
              {t('Cloud computer')} · cloud_computer
            </h3>
            <div className='grid grid-cols-2 gap-3'>
              <ResourceField
                name='cpu_cores'
                label={t('CPU cores')}
                type='decimal'
              />
              <ResourceField
                name='memory_gb'
                label={t('Memory (GiB)')}
                type='decimal'
              />
            </div>
            <ResourceField name='disk' label={t('Disk description')} />
            <ResourceField name='image' label={t('Image version')} />
          </SideDrawerSection>
          <SideDrawerSection>
            <ResourceField
              name='billing_type'
              label={t('Billing type')}
              choices={{ free: 'Free', paid: 'Paid' }}
            />
            {paid && (
              <div className='space-y-1'>
                <ResourceField
                  name='price_quota'
                  type='integer'
                  label={t('Price (quota units)')}
                />
                <output className='text-sm'>{formatQuota(quota || 0)}</output>
              </div>
            )}
            <div className='grid grid-cols-2 gap-3'>
              <ResourceField
                name='duration'
                type='integer'
                label={t('Duration (0 = unlimited)')}
              />
              <ResourceField
                name='unit'
                label={t('Duration Unit')}
                choices={{ days: 'Days', hours: 'Hours', seconds: 'Seconds' }}
              />
            </div>
            <FormField
              control={form.control}
              name='review_required'
              render={({ field }) => (
                <FormItem className={sideDrawerSwitchItemClassName()}>
                  <FormLabel>{t('Review required')}</FormLabel>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <div className='grid grid-cols-2 gap-3'>
              <ResourceField
                name='retention_days'
                type='integer'
                label={t('Retention (days)')}
              />
              <ResourceField
                name='sort_order'
                type='integer'
                label={t('Priority')}
              />
            </div>
            <ResourceField
              name='status'
              label={t('Status')}
              choices={planStatuses}
            />
          </SideDrawerSection>
        </form>
      </Form>
    </Editor>
  )
}
export function NodeEditor(props: { node?: CloudNode; close: () => void }) {
  const { t } = useTranslation()
  const node = props.node
  const form = useForm<NodeValues>({
    defaultValues: {
      name: node?.name ?? '',
      api_url: node?.api_url ?? '',
      capacity: node?.capacity ?? 1,
      status: node?.status ?? 'disabled',
    },
    resolver: zodResolver(nodeSchema(t)),
  })
  const save = useAdminAction(
    (values: NodeValues) => saveNode(values, node?.id),
    props.close
  )
  return (
    <Editor
      title={node ? t('Edit node') : t('Add node')}
      busy={save.isPending}
      close={props.close}
    >
      <Form {...form}>
        <form
          noValidate
          className={sideDrawerFormClassName()}
          id='cloud-editor'
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <ResourceField name='name' label={t('Name')} />
          <ResourceField name='api_url' label={t('API URL')} />
          <ResourceField name='capacity' label={t('Capacity')} type='integer' />
          <ResourceField
            name='status'
            label={t('Status')}
            choices={nodeStatuses}
          />
        </form>
      </Form>
    </Editor>
  )
}
