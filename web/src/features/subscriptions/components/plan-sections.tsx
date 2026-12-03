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

export function PlanSteps() {
  const { t } = useTranslation()
  const steps = [
    {
      index: '01',
      title: t('Choose a plan'),
      body: t('Pick a plan by billing cycle and quota.'),
    },
    {
      index: '02',
      title: t('Pay'),
      body: t(
        'Wallet balance is charged instantly. Online payment credits quota when it completes.'
      ),
    },
    {
      index: '03',
      title: t('Call models'),
      body: t(
        'Quota is deducted at model prices. Usage is visible in the console.'
      ),
    },
  ]

  return (
    <div className='cg-tray'>
      {steps.map((step) => (
        <div key={step.index} className='cg-row-card items-start'>
          <span className='text-muted-foreground flex-none pt-0.5 text-xs font-semibold tabular-nums'>
            {step.index}
          </span>
          <div className='min-w-0'>
            <strong className='text-sm font-medium'>{step.title}</strong>
            <p className='text-muted-foreground mt-0.5 text-xs'>{step.body}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

const defaultOpenFaq = ['quota-difference']

export function PlanFaq() {
  const { t } = useTranslation()
  const items = [
    {
      value: 'quota-difference',
      question: t('How is subscription quota different from a token package?'),
      answer: t(
        'Subscription quota is granted per cycle. A token package is a seller’s separate credit. Both are tracked separately and never move into your wallet balance.'
      ),
    },
    {
      value: 'quota-reset',
      question: t('When does quota reset?'),
      answer: t(
        'Each plan states No reset or resets every month. Reset plans grant quota again at the start of each cycle.'
      ),
    },
    {
      value: 'multiple-plans',
      question: t('Can I buy more than one plan?'),
      answer: t(
        'Yes. Each plan has a per-user purchase limit. Each purchase is tracked as its own order and quota stacks.'
      ),
    },
    {
      value: 'payment-methods',
      question: t('Which payment methods are supported?'),
      answer: t(
        'Wallet balance and online payment. Quota is credited as soon as payment completes.'
      ),
    },
    {
      value: 'expiry',
      question: t('What happens when a subscription expires?'),
      answer: t(
        'Unused quota expires and there is no auto-renewal or automatic charge. You can renew manually before expiry.'
      ),
    },
    {
      value: 'refunds',
      question: t('Can a subscription be refunded?'),
      answer: t(
        'Granted subscription quota is non-refundable. If the platform ends the service, the unused portion is handled per policy.'
      ),
    },
  ]

  return (
    <div className='cg-tray'>
      <Accordion className='cg-table-soft' defaultValue={defaultOpenFaq}>
        {items.map((item) => (
          <AccordionItem key={item.value} value={item.value}>
            <AccordionTrigger>{item.question}</AccordionTrigger>
            <AccordionContent>{item.answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  )
}
