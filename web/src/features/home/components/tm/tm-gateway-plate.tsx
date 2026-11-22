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

import { TmPlateImage } from './tm-plate-image'

export function TmGatewayPlate() {
  const { t } = useTranslation()

  return (
    <section
      className='tm-gateway-plate'
      aria-labelledby='tm-gateway-plate-title'
    >
      <TmPlateImage plate='gateway' className='tm-gateway-plate-bg' />
      <div className='tm-shell'>
        <div className='tm-gateway-plate-copy'>
          <p className='tm-label'>{t('CodeGuys · Unified API gateway')}</p>
          <h2 id='tm-gateway-plate-title'>
            {t('One protocol, many providers')}
          </h2>
          <p>
            {t(
              'CodeGuys is a market for model tokens. Browse providers side by side, compare prices, top up once, and call them all through one API.'
            )}
          </p>
          <div className='tm-gateway-plate-meta'>
            <span>{t('Every call recorded')}</span>
            <span>{t('Full ledger')}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
