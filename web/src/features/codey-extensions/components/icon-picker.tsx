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
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import {
  MARKET_ICON_NAMES,
  marketIcon,
} from '../../codey-market/lib/market-icons'

export function IconPicker(props: {
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const names =
    props.value && !MARKET_ICON_NAMES.includes(props.value)
      ? [props.value, ...MARKET_ICON_NAMES]
      : MARKET_ICON_NAMES
  return (
    <div
      role='group'
      aria-label={t('Icon')}
      className='grid grid-cols-8 gap-1.5 sm:grid-cols-10'
    >
      {names.map((name) => {
        const selected = props.value === name
        return (
          <Button
            key={name}
            type='button'
            size='icon'
            variant={selected ? 'secondary' : 'outline'}
            className='size-9'
            aria-label={name}
            aria-pressed={selected}
            title={name}
            onClick={() => props.onChange(name)}
          >
            <HugeiconsIcon icon={marketIcon(name)} className='size-4' />
          </Button>
        )
      })}
    </div>
  )
}
