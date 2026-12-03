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
 * Real-name gate — the wireframe's inserted verification step, opened in
 * place instead of routing away when a buyer without verification clicks
 * buy. An unverified (or rejected) buyer gets the bare verification form
 * inline; a pending buyer gets the 审核中 tray. After submission the same
 * dialog flips to the tray — the purchase intent stays in sessionStorage
 * and resumes on return.
 */
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'

import { VerificationForm } from '../../token-package/components/verification-panel'
import { useMyVerification } from '../../token-package/hooks/use-my-verification'

interface RealnameGateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RealnameGateDialog(props: RealnameGateDialogProps) {
  const { t } = useTranslation()
  const verificationQuery = useMyVerification(props.open)
  const status = verificationQuery.data?.status ?? 'unverified'

  if (status === 'pending') {
    return (
      <Dialog
        open={props.open}
        onOpenChange={props.onOpenChange}
        contentClassName='cg-morph sm:max-w-[400px]'
        title={t('Real-name verification is under review')}
        description={t(
          'Your submission was received. You cannot buy token packages until the review is done.'
        )}
      >
        <span className='cg-morph-grab' aria-hidden='true' />
        <div className='cg-tray flex items-center gap-2.5 p-4'>
          <svg
            width='16'
            height='16'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden='true'
            className='flex-none text-amber-600 dark:text-amber-400'
          >
            <circle cx='12' cy='12' r='10' />
            <polyline points='12 6 12 12 16 14' />
          </svg>
          <div className='min-w-0 flex-1'>
            <div className='text-sm font-medium'>
              {t('Real-name verification is under review')}
            </div>
            <div className='text-muted-foreground text-xs'>
              {t(
                'An administrator is reviewing your submission. You will be notified when it is done.'
              )}
            </div>
          </div>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      contentClassName='cg-morph sm:max-w-[400px]'
      title={t('Complete real-name verification first')}
      description={t(
        'Buying token packages requires real-name verification (a one-time regulatory requirement). Your information is used only for transaction compliance and is shown masked.'
      )}
    >
      <span className='cg-morph-grab' aria-hidden='true' />
      {status === 'rejected' && (
        <p className='text-destructive mb-3 text-xs'>
          {verificationQuery.data?.review_note ||
            t('Correct your details and submit again.')}
        </p>
      )}
      <VerificationForm bare />
    </Dialog>
  )
}
