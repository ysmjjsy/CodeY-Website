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
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

export function NotFoundError() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='codey-error bg-background text-foreground flex min-h-svh w-full items-center justify-center px-4 py-12'>
      <div className='bg-card border-border flex w-full max-w-md flex-col items-center rounded-lg border px-6 py-10 text-center shadow-[var(--surface-shadow)] sm:px-8'>
        <h1 className='text-foreground font-mono text-6xl leading-none font-semibold tracking-tight tabular-nums sm:text-7xl'>
          404
        </h1>
        <span
          aria-hidden='true'
          className='bg-primary/80 my-5 h-0.5 w-8 rounded-full'
        />
        <span className='text-base font-semibold tracking-tight'>
          {t('Oops! Page Not Found!')}
        </span>
        <p className='text-muted-foreground mt-2 text-center text-sm leading-relaxed'>
          {t("It seems like the page you're looking for")} <br />
          {t('does not exist or might have been removed.')}
        </p>
        <div className='mt-6 flex flex-wrap justify-center gap-2.5'>
          <Button variant='outline' onClick={() => history.go(-1)}>
            {t('Go Back')}
          </Button>
          <Button onClick={() => navigate({ to: '/' })}>
            {t('Back to Home')}
          </Button>
        </div>
      </div>
    </div>
  )
}
