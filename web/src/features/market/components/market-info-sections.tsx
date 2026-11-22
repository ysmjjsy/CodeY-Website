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
import { useTranslation } from 'react-i18next'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

export function MarketSteps() {
  const { t } = useTranslation()
  const steps = [
    {
      index: '01',
      title: t('Complete real-name verification'),
      body: t('Complete real-name verification before buying.'),
    },
    {
      index: '02',
      title: t('Choose a package and credit'),
      body: t(
        'Compare models, multipliers, price, credit, and validity. Degraded packages are marked and require confirmation.'
      ),
    },
    {
      index: '03',
      title: t('Pay from wallet balance'),
      body: t('Pay from wallet balance and quota is credited instantly.'),
    },
  ]

  return (
    <div className='ledger-flow'>
      {steps.map((step) => (
        <div key={step.index} className='ledger-flow-step'>
          <span className='ledger-flow-index'>
            {step.index} / {step.title}
          </span>
          <div>
            <strong>{step.title}</strong>
            <p>{step.body}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

const defaultOpenRules = ['deduction']

export function MarketRules() {
  const { t } = useTranslation()
  const items = [
    {
      value: 'deduction',
      question: t('How is package quota deducted?'),
      answer: t(
        'Package quota is deducted at the multiplier of each supported model, separately from wallet balance and subscription quota. When the package runs out, requests do not fall back to your wallet.'
      ),
    },
    {
      value: 'degraded',
      question: t('What does partially degraded mean?'),
      answer: t(
        'When some models are unavailable, the platform marks the whole package as degraded. Degraded packages can still be bought after you acknowledge the risk.'
      ),
    },
    {
      value: 'refund',
      question: t('Can unused quota be refunded after expiry?'),
      answer: t(
        'Unused quota is not refunded at normal expiry. If the seller or the platform ends the service, the unused portion is refunded.'
      ),
    },
    {
      value: 'delist',
      question: t('Can a seller delist a package at any time?'),
      answer: t(
        'Yes. Sold quota keeps working until its validity ends, even if the seller loses eligibility.'
      ),
    },
  ]

  return (
    <Accordion className='ledger-faq' defaultValue={defaultOpenRules}>
      {items.map((item) => (
        <AccordionItem key={item.value} value={item.value}>
          <AccordionTrigger>{item.question}</AccordionTrigger>
          <AccordionContent>{item.answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
