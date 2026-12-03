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
/*
 * Market model filter — 全部 + top catalog models as tag chips, the rest
 * behind a 更多… pick dialog (morphing bottom sheet on mobile). The catalog
 * order comes from the public pricing data (platform display order); the
 * server filters packages by exact model name.
 *
 * Deviation from the prototype, recorded in the acceptance notes: the pick
 * rows carry no per-model package counts — the market API only counts
 * filtered totals, so honest counts would cost one query per model.
 */
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { cn } from '@/lib/utils'

import { usePricingData } from '../../pricing/hooks'

const LEAD_TAGS = 3

interface ModelFilterProps {
  /** '' means unfiltered (全部). */
  value: string
  onChange: (model: string) => void
}

export function ModelFilter(props: ModelFilterProps) {
  const { t } = useTranslation()
  const { models } = usePricingData()
  const [pickerOpen, setPickerOpen] = useState(false)

  const names = useMemo(
    () => models.map((model) => model.model_name as string),
    [models]
  )
  const lead = names.slice(0, LEAD_TAGS)
  const rest = names.slice(LEAD_TAGS)
  const restSelected = props.value !== '' && rest.includes(props.value)

  const pick = (model: string) => {
    /* Pressing the active chip again clears the filter — except 全部, which
       is already the cleared state. */
    props.onChange(props.value === model && model !== '' ? '' : model)
  }

  return (
    <div className='cg-mk-tags' role='group' aria-label={t('Filter by model')}>
      <span className='text-muted-foreground text-xs'>{t('By model')}</span>
      <button
        type='button'
        className='cg-tag'
        data-pick
        aria-pressed={props.value === ''}
        onClick={() => props.onChange('')}
      >
        {t('All')}
      </button>
      {lead.map((model) => (
        <button
          key={model}
          type='button'
          className='cg-tag'
          data-pick
          aria-pressed={props.value === model}
          onClick={() => pick(model)}
        >
          {model}
        </button>
      ))}
      {rest.length > 0 && (
        <>
          <button
            type='button'
            className='cg-tag'
            data-pick
            aria-pressed={restSelected}
            aria-haspopup='dialog'
            onClick={() => setPickerOpen(true)}
          >
            {restSelected ? props.value : t('More…')}
          </button>
          <Dialog
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            contentClassName='cg-morph sm:max-w-[340px]'
            title={t('Filter by model')}
          >
            <span className='cg-morph-grab' aria-hidden='true' />
            <div className='flex flex-wrap gap-1.5'>
              {rest.map((model) => (
                <button
                  key={model}
                  type='button'
                  className={cn('cg-tag')}
                  data-pick
                  aria-pressed={props.value === model}
                  onClick={() => {
                    pick(model)
                    setPickerOpen(false)
                  }}
                >
                  {model}
                </button>
              ))}
            </div>
          </Dialog>
        </>
      )}
    </div>
  )
}
