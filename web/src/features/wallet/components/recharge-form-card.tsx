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
 * Recharge card — quartz port of the purchase prototype's 充值 block:
 * selectable tier chips (aria-pressed ink fill), payment-method chips
 * that only SELECT, an inline 实付/到账 sum, and one brand pay button
 * that dispatches directly. The old flow's click-method → confirm
 * dialog → confirm-again chain is gone: the sum row is always visible,
 * so the dialog added no information.
 *
 * Copy constraint: copy.test.tsx locks the per-tier pricing strings
 * ('Pay {{amount}} • Save {{saved}}') at server precision, so the
 * compact '¥200 · 省¥6' chip copy from the prototype is deliberately
 * NOT used — precision is the contract.
 */
import { ExternalLink, Loader2, Receipt, WalletCards } from 'lucide-react'
import { useState, useEffect, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TitledCard } from '@/components/ui/titled-card'
import { formatLocalCurrencyAmount } from '@/lib/currency'
import { formatNumber } from '@/lib/format'

import {
  formatCurrency,
  getDiscountLabel,
  getPaymentIcon,
  getMinTopupAmount,
  calculatePresetPricing,
  isWaffoPayment,
} from '../lib'
import type {
  PaymentMethod,
  PresetAmount,
  TopupInfo,
  CreemProduct,
  WaffoPayMethod,
} from '../types'
import { CreemProductsSection } from './creem-products-section'

interface RechargeFormCardProps {
  topupInfo: TopupInfo | null
  presetAmounts: PresetAmount[]
  selectedPreset: number | null
  onSelectPreset: (preset: PresetAmount) => void
  topupAmount: number
  onTopupAmountChange: (amount: number) => void
  paymentAmount: number
  calculating: boolean
  /** Currently selected method (pressed chip), if any is selectable. */
  selectedPaymentMethod?: PaymentMethod
  selectedWaffoMethodIndex: number | null
  /** Selection only — never starts a payment. */
  onPaymentMethodSelect: (method: PaymentMethod) => void
  onWaffoMethodSelect?: (method: WaffoPayMethod, index: number) => void
  /** The one conversion action: calculate happened live, this dispatches. */
  onPay: () => void
  paying: boolean
  redemptionCode: string
  onRedemptionCodeChange: (code: string) => void
  onRedeem: () => void
  redeeming: boolean
  topupLink?: string
  loading?: boolean
  priceRatio?: number
  usdExchangeRate?: number
  onOpenBilling?: () => void
  creemProducts?: CreemProduct[]
  enableCreemTopup?: boolean
  onCreemProductSelect?: (product: CreemProduct) => void
  enableWaffoTopup?: boolean
  waffoPayMethods?: WaffoPayMethod[]
  waffoMinTopup?: number
  enableWaffoPancakeTopup?: boolean
}

export function RechargeFormCard(props: RechargeFormCardProps) {
  const { t } = useTranslation()
  const priceRatio = props.priceRatio ?? 1
  const usdExchangeRate = props.usdExchangeRate ?? 1
  const [localAmount, setLocalAmount] = useState(props.topupAmount.toString())

  useEffect(() => {
    // Empty string must survive, otherwise the field can never be cleared
    setLocalAmount((prev) =>
      prev === '' && props.topupAmount === 0
        ? prev
        : props.topupAmount.toString()
    )
  }, [props.topupAmount])

  const handleAmountChange = (value: string) => {
    setLocalAmount(value)
    const numValue = Number.parseInt(value) || 0
    if (numValue >= 0) {
      props.onTopupAmountChange(numValue)
    }
  }

  const hasConfigurableTopup =
    props.topupInfo?.enable_online_topup ||
    props.topupInfo?.enable_stripe_topup ||
    props.enableWaffoTopup ||
    props.enableWaffoPancakeTopup
  const hasAnyTopup = hasConfigurableTopup || props.enableCreemTopup
  const hasStandardPaymentMethods =
    Array.isArray(props.topupInfo?.pay_methods) &&
    props.topupInfo.pay_methods.length > 0
  const hasWaffoPaymentMethods =
    Array.isArray(props.waffoPayMethods) && props.waffoPayMethods.length > 0
  const minTopup = getMinTopupAmount(props.topupInfo)
  const redemptionEnabled = props.topupInfo?.enable_redemption !== false

  const belowGlobalMin = props.topupAmount < minTopup

  // Minimum a method requires at the current global floor — mirrors the
  // pay-time guard in the wallet container.
  const standardMethodMin = (method: PaymentMethod) =>
    Math.max(method.min_topup || 0, minTopup)
  const waffoMethodMin = Math.max(props.waffoMinTopup || 0, minTopup)

  const selectedType = props.selectedPaymentMethod?.type
  const selectedMethodMin = (() => {
    if (!selectedType) return null
    if (isWaffoPayment(selectedType)) return waffoMethodMin
    const entry = props.topupInfo?.pay_methods?.find(
      (method) => method.type === selectedType
    )
    if (!entry) return null
    return standardMethodMin(entry)
  })()

  const canPay =
    !props.paying &&
    !props.calculating &&
    !belowGlobalMin &&
    props.paymentAmount > 0 &&
    selectedType !== undefined &&
    selectedMethodMin !== null &&
    props.topupAmount >= selectedMethodMin

  if (props.loading) {
    return (
      <Card data-card-hover='false' className='gap-0 overflow-hidden py-0'>
        <CardHeader className='border-b p-3 !pb-3 sm:p-5 sm:!pb-5'>
          <Skeleton className='h-6 w-32' />
          <Skeleton className='mt-2 h-4 w-48' />
        </CardHeader>
        <CardContent className='space-y-4 p-3 sm:space-y-6 sm:p-5'>
          <div className='space-y-4 sm:space-y-6'>
            {/* Tier chips skeleton */}
            <div className='space-y-3'>
              <Skeleton className='h-3 w-16' />
              <div className='flex flex-wrap gap-2'>
                {Array.from({ length: 6 }, (_, index) => `preset-${index}`).map(
                  (key) => (
                    <Skeleton key={key} className='h-12 w-24 rounded-xl' />
                  )
                )}
              </div>
            </div>

            {/* Custom amount skeleton */}
            <div className='space-y-3'>
              <Skeleton className='h-3 w-28' />
              <Skeleton className='h-9 w-full sm:h-10' />
            </div>

            {/* Payment method chips skeleton */}
            <div className='space-y-3'>
              <Skeleton className='h-3 w-32' />
              <div className='flex flex-wrap gap-2'>
                {['primary', 'secondary', 'tertiary'].map((key) => (
                  <Skeleton key={key} className='h-8 w-24 rounded-full' />
                ))}
              </div>
            </div>

            <Skeleton className='h-10 w-40 rounded-lg' />
          </div>

          {/* Redemption skeleton */}
          <div className='space-y-3 border-t pt-8'>
            <div className='flex gap-2'>
              <Skeleton className='h-9 flex-1' />
              <Skeleton className='h-9 w-20' />
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  const creditDisplay = formatLocalCurrencyAmount(
    props.topupAmount * usdExchangeRate,
    { digitsLarge: 2, digitsSmall: 2, abbreviate: false }
  )

  let sumContent: ReactNode
  if (props.calculating) {
    sumContent = <Skeleton className='inline-block h-4 w-32' />
  } else if (belowGlobalMin) {
    sumContent = t('Minimum {{amount}}', { amount: minTopup })
  } else {
    sumContent = (
      <Trans
        t={t}
        i18nKey='You pay <pay>{{amount}}</pay> · <credit>{{credit}}</credit> credited'
        values={{
          amount: formatCurrency(props.paymentAmount),
          credit: creditDisplay,
        }}
        components={{ pay: <b />, credit: <b /> }}
      />
    )
  }

  return (
    <TitledCard
      title={t('Add Funds')}
      description={t('Choose an amount and payment method')}
      icon={<WalletCards className='h-4 w-4' />}
      iconTone='success'
      disableHoverEffect
      action={
        props.onOpenBilling ? (
          <Button
            variant='outline'
            size='sm'
            onClick={props.onOpenBilling}
            className='w-full gap-2 sm:w-auto'
          >
            <Receipt className='h-4 w-4' />
            {t('Order History')}
          </Button>
        ) : null
      }
      contentClassName='space-y-4 sm:space-y-6'
    >
      {hasAnyTopup ? (
        <div className='space-y-4 sm:space-y-6'>
          {hasConfigurableTopup && (
            <>
              {props.presetAmounts.length > 0 && (
                <div className='space-y-2.5 sm:space-y-3'>
                  <Label className='text-muted-foreground text-xs font-medium tracking-wider uppercase'>
                    {t('Amount')}
                  </Label>
                  <div
                    className='cg-rc-tiers'
                    role='group'
                    aria-label={t('Amount')}
                  >
                    {props.presetAmounts.map((preset) => {
                      const discount =
                        preset.discount ||
                        props.topupInfo?.discount?.[preset.value] ||
                        1.0
                      const {
                        displayValue,
                        actualPrice,
                        savedAmount,
                        hasDiscount,
                      } = calculatePresetPricing(
                        preset.value,
                        priceRatio,
                        discount,
                        usdExchangeRate
                      )
                      const pressed = props.selectedPreset === preset.value
                      return (
                        <button
                          key={preset.value}
                          type='button'
                          className='cg-tier'
                          aria-pressed={pressed}
                          onClick={() => props.onSelectPreset(preset)}
                        >
                          {/* Keep this exact element order and div structure:
                              the copy test locks both the accessible name
                              (div boundaries become spaces) and the raw
                              textContent concatenation at server precision. */}
                          <div className='flex w-full items-center justify-between gap-2'>
                            <div className='text-sm font-semibold'>
                              {formatNumber(displayValue)}
                            </div>
                            {hasDiscount && (
                              <div className='cg-tier-save text-success-strong text-xs font-medium'>
                                {getDiscountLabel(discount, t)}
                              </div>
                            )}
                          </div>
                          <div className='text-xs opacity-80'>
                            {hasDiscount && savedAmount > 0 ? (
                              <Trans
                                t={t}
                                i18nKey='Pay {{amount}} <savings>• Save {{saved}}</savings>'
                                values={{
                                  amount: formatCurrency(actualPrice),
                                  saved: formatCurrency(savedAmount),
                                }}
                                components={{
                                  savings: (
                                    <span className='cg-tier-save text-success-strong' />
                                  ),
                                }}
                              />
                            ) : (
                              t('Pay {{amount}}', {
                                amount: formatCurrency(actualPrice),
                              })
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className='space-y-2.5 sm:space-y-3'>
                <Label
                  htmlFor='topup-amount'
                  className='text-muted-foreground text-xs font-medium tracking-wider uppercase'
                >
                  {t('Custom Amount')}
                </Label>
                <Input
                  id='topup-amount'
                  type='number'
                  value={localAmount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  min={minTopup}
                  placeholder={t('Minimum {{amount}}', { amount: minTopup })}
                  className='h-9 text-base sm:h-10 sm:max-w-72'
                />
              </div>

              <div className='space-y-2.5 sm:space-y-3'>
                <Label className='text-muted-foreground text-xs font-medium tracking-wider uppercase'>
                  {t('Payment Method')}
                </Label>
                {hasStandardPaymentMethods || hasWaffoPaymentMethods ? (
                  <div
                    className='cg-pay-row'
                    role='group'
                    aria-label={t('Payment Method')}
                  >
                    {props.topupInfo?.pay_methods?.map((method) => {
                      const methodMin = standardMethodMin(method)
                      const disabled = methodMin > props.topupAmount
                      const disabledReason = disabled
                        ? t('Minimum topup amount: {{amount}}', {
                            amount: methodMin,
                          })
                        : undefined

                      // aria-disabled (not disabled) keeps the chip focusable
                      // and hoverable, so the native title explaining the
                      // minimum stays reachable on every input modality.
                      return (
                        <button
                          key={method.type}
                          type='button'
                          className='cg-tag'
                          data-pick
                          aria-pressed={selectedType === method.type}
                          aria-disabled={disabled || undefined}
                          onClick={() => {
                            if (!disabled) props.onPaymentMethodSelect(method)
                          }}
                          title={disabledReason}
                          aria-label={
                            disabledReason
                              ? `${method.name}. ${disabledReason}`
                              : method.name
                          }
                        >
                          {getPaymentIcon(
                            method.type,
                            'h-3.5 w-3.5',
                            method.icon,
                            method.name
                          )}
                          <span className='max-w-32 truncate'>
                            {method.name}
                          </span>
                        </button>
                      )
                    })}

                    {props.enableWaffoTopup &&
                      hasWaffoPaymentMethods &&
                      props.onWaffoMethodSelect &&
                      props.waffoPayMethods?.map((method, index) => {
                        const belowMin = waffoMethodMin > props.topupAmount
                        const disabledReason = belowMin
                          ? t('Minimum topup amount: {{amount}}', {
                              amount: waffoMethodMin,
                            })
                          : undefined
                        const pressed =
                          isWaffoPayment(selectedType ?? '') &&
                          props.selectedWaffoMethodIndex === index
                        const methodKey = `${method.payMethodType ?? 'unknown'}-${method.payMethodName ?? method.name}`

                        return (
                          <button
                            key={methodKey}
                            type='button'
                            className='cg-tag'
                            data-pick
                            aria-pressed={pressed}
                            aria-disabled={belowMin || undefined}
                            onClick={() => {
                              if (!belowMin) {
                                props.onWaffoMethodSelect?.(method, index)
                              }
                            }}
                            title={disabledReason}
                            aria-label={
                              disabledReason
                                ? `${method.name}. ${disabledReason}`
                                : method.name
                            }
                          >
                            {method.icon ? (
                              <img
                                src={method.icon}
                                alt=''
                                aria-hidden='true'
                                className='h-3.5 w-3.5 object-contain'
                              />
                            ) : (
                              getPaymentIcon('waffo', 'h-3.5 w-3.5')
                            )}
                            <span className='max-w-32 truncate'>
                              {method.name}
                            </span>
                          </button>
                        )
                      })}

                    <span className='cg-rc-sum' aria-live='polite'>
                      {sumContent}
                    </span>
                  </div>
                ) : (
                  <Alert>
                    <AlertDescription>
                      {t(
                        'No payment methods available. Please contact administrator.'
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                {(hasStandardPaymentMethods || hasWaffoPaymentMethods) && (
                  <div className='cg-rc-foot'>
                    {/* The wallet screen's one conversion red. */}
                    <Button
                      onClick={props.onPay}
                      disabled={!canPay}
                      className='cg-btn-brand min-w-36'
                    >
                      {props.paying && (
                        <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                      )}
                      {props.paymentAmount > 0 && !belowGlobalMin
                        ? t('Pay {{amount}}', {
                            amount: formatCurrency(props.paymentAmount),
                          })
                        : t('Pay')}
                    </Button>
                    <span className='text-muted-foreground text-xs'>
                      {t(
                        'You will be redirected to the payment provider; your balance is credited automatically once the payment completes.'
                      )}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <Alert>
          <AlertDescription>
            {t(
              'Online topup is not enabled. Please use redemption code or contact administrator.'
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Creem Products Section */}
      {props.enableCreemTopup &&
        Array.isArray(props.creemProducts) &&
        props.creemProducts.length > 0 &&
        props.onCreemProductSelect && (
          <div className='space-y-2.5 border-t pt-4 sm:space-y-3 sm:pt-6'>
            <Label className='text-muted-foreground text-xs font-medium tracking-wider uppercase'>
              {t('Creem Payment')}
            </Label>
            <CreemProductsSection
              products={props.creemProducts}
              onProductSelect={props.onCreemProductSelect}
            />
          </div>
        )}

      {/* Redemption strip — the wireframe's one-line 有兑换码？ row */}
      {redemptionEnabled ? (
        <div className='space-y-2 border-t pt-4 sm:pt-5'>
          <div className='cg-rc-redeem'>
            <Label
              htmlFor='redemption-code'
              className='text-muted-foreground shrink-0 text-xs font-medium'
            >
              {t('Have a Code?')}
            </Label>
            <Input
              id='redemption-code'
              value={props.redemptionCode}
              onChange={(e) => props.onRedemptionCodeChange(e.target.value)}
              placeholder={t('Enter your redemption code')}
              className='h-8 min-w-0 flex-1'
            />
            <Button
              onClick={props.onRedeem}
              disabled={props.redeeming}
              variant='outline'
              size='sm'
              className='h-8'
            >
              {props.redeeming && (
                <Loader2 className='mr-2 h-4 w-4 animate-spin' />
              )}
              {t('Redeem')}
            </Button>
          </div>
          {props.topupLink && (
            <p className='text-muted-foreground text-xs'>
              {t('Need a redemption code?')}{' '}
              <a
                href={props.topupLink}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex items-center gap-1 underline-offset-4 hover:underline'
              >
                {t('Get one here')}
                <ExternalLink className='h-3 w-3' />
              </a>
            </p>
          )}
        </div>
      ) : (
        <Alert className='border-t'>
          <AlertDescription>
            {t(
              'Redemption codes are disabled until the administrator confirms compliance terms.'
            )}
          </AlertDescription>
        </Alert>
      )}
    </TitledCard>
  )
}
