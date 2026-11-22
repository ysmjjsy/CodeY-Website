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
import { useNavigate } from '@tanstack/react-router'
import {
  CircleUserRound,
  LayoutDashboard,
  LogOut,
  MoreVertical,
  Settings,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SignOutDialog } from '@/components/sign-out-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { UserAvatar } from '@/components/user-avatar'
import useDialogState from '@/hooks/use-dialog'
import { useUserDisplay } from '@/hooks/use-user-display'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

type ProfileDropdownProps = {
  variant?: 'compact' | 'sidebar'
}

export function ProfileDropdown(props: ProfileDropdownProps = {}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useDialogState()
  const user = useAuthStore((state) => state.auth.user)
  const { displayName, roleLabel } = useUserDisplay(user)
  const isSuperAdmin = user?.role === ROLE.SUPER_ADMIN
  const isSidebar = props.variant === 'sidebar'

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              aria-label={t('Account menu')}
              className={
                isSidebar
                  ? 'h-12 w-full justify-start gap-2 px-2 text-start group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0'
                  : 'relative size-6 p-0'
              }
            />
          }
        >
          <UserAvatar
            user={user}
            className={isSidebar ? 'size-8' : 'size-6'}
            fallbackClassName='text-[11px] font-semibold'
          />
          {isSidebar && (
            <span className='min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden'>
              <span className='text-foreground block truncate text-sm font-medium'>
                {displayName}
              </span>
              <span className='text-muted-foreground block truncate text-xs'>
                {roleLabel}
              </span>
            </span>
          )}
          {isSidebar && (
            <MoreVertical
              aria-hidden='true'
              className='text-muted-foreground size-4 shrink-0 group-data-[collapsible=icon]:hidden'
            />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align={isSidebar ? 'start' : 'end'}
          side={isSidebar ? 'top' : 'bottom'}
          sideOffset={8}
          className='w-56'
        >
          <div className='flex items-center gap-2 px-1.5 py-1.5'>
            <UserAvatar
              user={user}
              className='size-8'
              fallbackClassName='text-xs font-semibold'
            />
            <div className='flex flex-1 flex-col gap-0.5 overflow-hidden'>
              <p className='text-foreground truncate text-sm font-medium'>
                {displayName}
              </p>
              <div className='flex items-center gap-1.5'>
                <span className='text-muted-foreground text-xs'>
                  {roleLabel}
                </span>
                {user?.group && (
                  <>
                    <span className='text-muted-foreground text-xs'>·</span>
                    <span className='text-muted-foreground truncate text-xs'>
                      {String(user.group)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() =>
              navigate({
                to: '/account/$section',
                params: { section: 'profile' },
              })
            }
          >
            <CircleUserRound className='size-4' />
            {t('Account Information')}
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => navigate({ to: '/dashboard' })}>
            <LayoutDashboard className='size-4' />
            {t('Console')}
          </DropdownMenuItem>

          {isSuperAdmin && (
            <DropdownMenuItem
              onClick={() =>
                navigate({
                  to: '/system-settings/site/$section',
                  params: { section: 'system-info' },
                })
              }
            >
              <Settings className='size-4' />
              {t('System Settings')}
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem variant='destructive' onClick={() => setOpen(true)}>
            <LogOut className='size-4' />
            {t('Sign out')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SignOutDialog open={!!open} onOpenChange={setOpen} />
    </>
  )
}
