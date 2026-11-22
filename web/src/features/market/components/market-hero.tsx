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

export function MarketHero() {
  const { t } = useTranslation()

  return (
    <section className='ledger-hero'>
      <div>
        <p className='ledger-kicker'>{t('Token market')}</p>
        <h1 className='ledger-display'>{t('Token market')}</h1>
        <p className='ledger-lead'>
          {t(
            'Browse token packages listed by sellers. Model, multiplier, price, and validity are shown on each card. Purchased quota is tracked separately.'
          )}
        </p>
        <div className='ledger-meta'>
          <span>
            <span className='ledger-live-dot' aria-hidden='true' />
            {t('Live listings')}
          </span>
          <span>·</span>
          <span>{t('Real-name verification required to buy')}</span>
          <span>·</span>
          <span>{t('Platform escrow settlement')}</span>
        </div>
      </div>
    </section>
  )
}
