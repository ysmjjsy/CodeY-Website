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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/stores/auth-store'

import { cancelOrder, refreshBalance } from '../api'

export function CancelOrder(props: { id: number; onCanceled?: () => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const client = useQueryClient()
  const userId = useAuthStore((s) => s.auth.user?.id)
  const cancel = useMutation({
    mutationFn: () => cancelOrder(props.id),
    onSuccess: () => {
      setOpen(false)
      void refreshBalance(userId)
      props.onCanceled?.()
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['cloud'] }),
  })
  return (
    <>
      <Button size='sm' variant='outline' onClick={() => setOpen(true)}>
        {t('Cancel order')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('Cancel order')}
        desc={t(
          'Cancel this queued order? Any payment will be refunded in full.'
        )}
        confirmText={t('Confirm')}
        destructive
        isLoading={cancel.isPending}
        handleConfirm={() => cancel.mutate()}
      />
    </>
  )
}
