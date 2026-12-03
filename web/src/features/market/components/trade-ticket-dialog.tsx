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
 * Trade ticket — the purchase prototype's 交易票 as a morphing dialog
 * (centered modal on desktop, bottom sheet on coarse/mobile via .cg-morph).
 *
 * Contract carried over from the reference implementation:
 *  - supply column (models × multiplier) left, bill column right; on mobile
 *    the supply detail collapses behind one expandable row;
 *  - SKU radio rows, wallet balance + total, and the balance-short preemption
 *    row: a buyer who cannot cover the total is sent to the wallet BEFORE
 *    the slide is enabled, never after a half-payment;
 *  - the two consent lines are the exact product-ruling copy (zh) with
 *    English source keys that render the same meaning; the slide stays
 *    disabled until both are checked;
 *  - payment confirmation is the brand slide-confirm — the ONLY vermilion
 *    fill moment of the whole purchase flow.
 */
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { SlideConfirm } from '@/components/slide-confirm'
import { Checkbox } from '@/components/ui/checkbox'
import { formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { PublicTokenPackage } from '../../token-package/types'

interface TradeTicketDialogProps {
  pkg: PublicTokenPackage
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Currently selected SKU key — the host owns selection so a pending
      purchase intent can survive the wallet detour. */
  selectedSKUKey: string
  onSKUChange: (key: string) => void
  /** Wallet balance in raw quota units. */
  balance: number
  /** Fires after the slide flip choreography — the host runs the purchase. */
  onConfirm: () => void
  /** Passed through to the slide so the host can reset a failed attempt. */
  slideResetKey: string | number
  /** Balance-short link: the host saves the intent, closes, navigates. */
  onGoWallet: () => void
}

function multiplierLabel(
  multiplier: number,
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  const percent = Math.round(multiplier * 100)
  if (percent === 100) return t('Platform price')
  return t('{{percent}}% of the platform price', { percent })
}

export function TradeTicketDialog(props: TradeTicketDialogProps) {
  const { t } = useTranslation()
  const [supplyOpen, setSupplyOpen] = useState(false)
  const [consentSpend, setConsentSpend] = useState(false)
  const [consentRefund, setConsentRefund] = useState(false)

  const models = props.pkg.active_version?.models || []
  const skus = useMemo(
    () =>
      [...(props.pkg.active_version?.skus || [])].sort(
        (a, b) => a.price_quota - b.price_quota
      ),
    [props.pkg]
  )
  const sku =
    skus.find((candidate) => candidate.sku_key === props.selectedSKUKey) ||
    skus[0]

  const balanceShort = sku ? props.balance < sku.price_quota : false
  const allConsent = consentSpend && consentRefund
  const slideDisabled = !sku || balanceShort || !allConsent

  let hint = t('Hold and slide right to pay {{amount}}', {
    amount: sku ? formatQuota(sku.price_quota) : '',
  })
  if (balanceShort) {
    hint = t('Insufficient balance — top up first')
  } else if (!allConsent) {
    hint = t('Check the two rules above first')
  }

  /* Reset the consents whenever the dialog is reopened for a fresh ticket. */
  const [wasOpen, setWasOpen] = useState(props.open)
  if (props.open !== wasOpen) {
    setWasOpen(props.open)
    if (props.open) {
      setConsentSpend(false)
      setConsentRefund(false)
      setSupplyOpen(false)
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      contentClassName='cg-morph sm:max-w-[620px]'
      title={
        <span className='flex flex-col gap-0.5'>
          <span className='text-muted-foreground text-xs font-semibold tracking-wide uppercase'>
            {t('Trade ticket')}
          </span>
          <span>{props.pkg.title}</span>
        </span>
      }
      description={t('{{seller}} · {{models}} · Pay as you go', {
        seller: props.pkg.seller_name,
        models: t('{{count}} models', { count: models.length }),
      })}
    >
      <span className='cg-morph-grab' aria-hidden='true' />
      <div className='cg-tk-cols'>
        <div className='cg-tk-supply'>
          <div className='flex items-center gap-2'>
            <span className='text-muted-foreground flex-1 text-xs font-medium'>
              {t('Supported models')} · {t('Multiplier')}
            </span>
            <button
              type='button'
              className='cg-tk-supply-toggle'
              aria-expanded={supplyOpen}
              onClick={() => setSupplyOpen((open) => !open)}
            >
              {supplyOpen ? t('Collapse') : t('Expand')}
            </button>
          </div>
          <div className={cn('cg-tk-supply-detail', supplyOpen && 'open')}>
            <div className='cg-table-soft text-xs'>
              <table>
                <thead>
                  <tr>
                    <th>{t('Model')}</th>
                    <th className='num'>{t('Billing multiplier')}</th>
                  </tr>
                </thead>
                <tbody>
                  {models.map((spec) => (
                    <tr key={spec.model}>
                      <td className='break-all'>{spec.model}</td>
                      <td className='num'>
                        {multiplierLabel(spec.multiplier, t)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className='text-muted-foreground mt-1 text-xs'>
              {t(
                'Multipliers are relative to the platform reference price; user group discounts do not apply.'
              )}
            </p>
          </div>
        </div>

        <div className='cg-tk-bill'>
          <span className='text-muted-foreground text-xs font-medium'>
            {t('Choose a tier')}
          </span>
          <div role='radiogroup' aria-label={t('Choose a tier')}>
            {skus.map((candidate) => {
              const on = sku?.sku_key === candidate.sku_key
              return (
                <button
                  key={candidate.sku_key}
                  type='button'
                  role='radio'
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  className={cn('cg-sku-opt', on && 'on')}
                  onClick={() => props.onSKUChange(candidate.sku_key)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
                      return
                    }
                    event.preventDefault()
                    const index = skus.findIndex(
                      (item) => item.sku_key === candidate.sku_key
                    )
                    const next =
                      event.key === 'ArrowDown'
                        ? Math.min(skus.length - 1, index + 1)
                        : Math.max(0, index - 1)
                    props.onSKUChange(skus[next].sku_key)
                  }}
                >
                  <span className='cg-sku-body'>
                    <b>{candidate.title}</b>
                    <span>
                      {formatQuota(candidate.credit_quota)} ·{' '}
                      {t('{{days}} days', { days: candidate.valid_days })}
                    </span>
                  </span>
                  <span className='cg-sku-price'>
                    {formatQuota(candidate.price_quota)}
                  </span>
                </button>
              )
            })}
          </div>

          <div className='cg-ticket'>
            <div className='cg-tk-row'>
              <span className='k'>{t('Wallet balance')}</span>
              <span className='v'>{formatQuota(props.balance)}</span>
            </div>
            <div className='cg-tk-row total'>
              <span className='k'>{t('Total')}</span>
              <span className='v'>
                {sku ? formatQuota(sku.price_quota) : '—'}
              </span>
            </div>
          </div>

          {balanceShort && (
            <div className='cg-balance-short'>
              <svg
                width='13'
                height='13'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='2'
                strokeLinecap='round'
                strokeLinejoin='round'
                aria-hidden='true'
                className='flex-none'
              >
                <path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' />
                <path d='M12 9v4' />
                <path d='M12 17h.01' />
              </svg>
              <span className='flex-1'>
                {t('Insufficient balance — top up before paying')}
              </span>
              <a
                href='/account/wallet'
                onClick={(event) => {
                  event.preventDefault()
                  props.onGoWallet()
                }}
              >
                {t('Top up')}
              </a>
            </div>
          )}

          <div className='cg-consent-list'>
            <label>
              <Checkbox
                checked={consentSpend}
                onCheckedChange={(checked) => setConsentSpend(checked === true)}
              />
              <span>
                {t(
                  'I understand the price is charged from my wallet and the credit is spent only on this package, accounted separately from my balance.'
                )}
              </span>
            </label>
            <label>
              <Checkbox
                checked={consentRefund}
                onCheckedChange={(checked) =>
                  setConsentRefund(checked === true)
                }
              />
              <span>
                {t(
                  'I understand unused credit is not refunded when the package expires; if the package is terminated, the unused portion is refunded pro rata.'
                )}
              </span>
            </label>
          </div>

          <SlideConfirm
            kind='brand'
            disabled={slideDisabled}
            hint={hint}
            doneHint={t('Purchasing...')}
            sliderLabel={t('Slide to confirm payment')}
            valueTextUnconfirmed={t('Not confirmed')}
            valueTextConfirmed={t('Confirmed')}
            resetKey={props.slideResetKey}
            onConfirm={props.onConfirm}
          />
        </div>
      </div>
    </Dialog>
  )
}
