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
 * 第一次调用长这样 — the inverse terminal card from the onboarding
 * prototype's landing hero. The snippet is real, not a prop: it uses
 * this deployment's own origin and, when pricing data has loaded, a
 * model that is actually on sale.
 */
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'

function buildCurl(origin: string, model: string): string {
  return `curl ${origin}/v1/chat/completions \\
  -H "Authorization: Bearer $CODEGUYS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${model}","messages":[{"role":"user","content":"Hello"}]}'`
}

export function TerminalCard(props: { model: string }) {
  const { t } = useTranslation()
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const snippet = buildCurl(origin, props.model)

  return (
    <div className='cg-term'>
      <div className='cg-term-head'>
        <i aria-hidden='true' />
        <i aria-hidden='true' />
        <i aria-hidden='true' />
        <span className='cg-term-label'>
          {t('What the first call looks like')}
        </span>
        <CopyButton
          value={snippet}
          size='icon-xs'
          variant='ghost'
          aria-label={t('Copy')}
        />
      </div>
      <pre>
        <span className='tk-k'>curl</span>
        {` ${origin}/v1/chat/completions \\
  -H `}
        <span className='tk-k'>"Authorization: Bearer $CODEGUYS_KEY"</span>
        {` \\
  -H `}
        <span className='tk-k'>"Content-Type: application/json"</span>
        {` \\
  -d `}
        <span className='tk-k'>{`'{"model":"${props.model}","messages":[{"role":"user","content":"Hello"}]}'`}</span>
      </pre>
    </div>
  )
}
