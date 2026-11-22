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
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { formatQuota } from '@/lib/format'

import type { PackageSKU, PublicTokenPackage } from '../../token-package/types'

type MarketTradeDialogProps = {
  pkg: PublicTokenPackage | null
  skus: PackageSKU[]
  selectedSKU: string
  balance: number
  signedIn: boolean
  checkingVerification: boolean
  continueLabel: string
  onSKUChange: (value: string) => void
  onContinue: () => void
  onOpenChange: (open: boolean) => void
}

export function MarketTradeDialog(props: MarketTradeDialogProps) {
  const { t } = useTranslation()
  const selectedSKUData = props.skus.find(
    (sku) => sku.sku_key === props.selectedSKU
  )
  const models = props.pkg?.active_version?.models || []

  return (
    <Dialog open={props.pkg !== null} onOpenChange={props.onOpenChange}>
      <DialogContent className='ledger-dialog gap-0 p-0 sm:max-w-4xl'>
        <div className='ledger-dialog-head'>
          <p className='ledger-kicker'>{t('Trade ticket')}</p>
          <DialogTitle className='ledger-dialog-title'>
            {props.pkg?.title}
          </DialogTitle>
          <DialogDescription className='ledger-dialog-sub'>
            {props.pkg?.subtitle ||
              props.pkg?.description ||
              t('Choose credit and confirm the trade.')}
          </DialogDescription>
        </div>
        <div className='ledger-dialog-body'>
          <div className='ledger-trade-grid'>
            <div className='ledger-trade-left'>
              {props.pkg?.description && (
                <p className='ledger-trade-desc'>{props.pkg.description}</p>
              )}
              <section className='ledger-trade-section'>
                <h3>{t('Supported models')}</h3>
                <div className='ledger-trade-models'>
                  <div className='ledger-trade-model-row is-head'>
                    <span>{t('Model')}</span>
                    <span>{t('Multiplier')}</span>
                  </div>
                  {models.map((spec) => (
                    <div key={spec.model} className='ledger-trade-model-row'>
                      <span>{spec.model}</span>
                      <span className='mult'>
                        {Number.isFinite(spec.multiplier) && spec.multiplier > 0
                          ? t('{{percent}}% of the platform price', {
                              percent: Math.round(spec.multiplier * 100),
                            })
                          : t('Platform price')}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              {props.pkg?.degraded && (
                <div className='ledger-risk-banner'>
                  <TriangleAlert aria-hidden='true' />
                  <span>
                    {t(
                      'Some models are unavailable. The remaining models can still be called.'
                    )}
                  </span>
                </div>
              )}
            </div>

            <div>
              <div className='ledger-ticket'>
                <div className='ledger-ticket-head'>
                  <span>{t('Seller')}</span>
                  <span>{props.pkg?.seller_name}</span>
                </div>
                <div className='ledger-ticket-body'>
                  <RadioGroup
                    value={props.selectedSKU}
                    onValueChange={props.onSKUChange}
                    className='ledger-sku-list'
                    aria-label={t('Choose a package')}
                  >
                    {props.skus.map((sku) => (
                      <Label key={sku.sku_key} className='ledger-sku-option'>
                        <RadioGroupItem value={sku.sku_key} />
                        <span className='ledger-sku-body'>
                          <strong>{sku.title}</strong>
                          <span>
                            {t('Included credit')}{' '}
                            {formatQuota(sku.credit_quota)}
                            {' · '}
                            {t('{{days}} days', { days: sku.valid_days })}
                          </span>
                        </span>
                        <span className='ledger-sku-price'>
                          {formatQuota(sku.price_quota)}
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>

                  <div className='ledger-total'>
                    <div>
                      <small>{t('Total')}</small>
                      <strong>
                        {selectedSKUData
                          ? formatQuota(selectedSKUData.price_quota)
                          : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {props.signedIn && (
                <div className='ledger-wallet-row mt-3'>
                  <span>{t('Wallet balance')}</span>
                  <strong>{formatQuota(props.balance)}</strong>
                </div>
              )}

              <div className='ledger-ticket-actions'>
                <Button
                  className='h-10 w-full'
                  disabled={
                    props.selectedSKU === '' || props.checkingVerification
                  }
                  onClick={props.onContinue}
                  aria-label={
                    selectedSKUData && !props.checkingVerification
                      ? `${props.continueLabel} ${formatQuota(
                          selectedSKUData.price_quota
                        )}`
                      : props.continueLabel
                  }
                >
                  {props.continueLabel}
                  {selectedSKUData && !props.checkingVerification && (
                    <span aria-hidden='true' className='tabular-nums'>
                      {formatQuota(selectedSKUData.price_quota)}
                    </span>
                  )}
                </Button>
                <p className='ledger-ticket-note'>
                  {t('Quota is credited instantly and tracked separately.')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
