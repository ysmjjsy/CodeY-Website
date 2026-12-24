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
import { Home01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { useNotifications } from '@/hooks/use-notifications'
import { useSidebarView } from '@/hooks/use-sidebar-view'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'

import { defaultTopNavLinks } from '../config/top-nav.config'
import type { TopNavLink } from '../types'
import { Header } from './header'
import { SystemBrand } from './system-brand'
import { TopNav } from './top-nav'

/**
 * General application Header component
 * Integrates navigation bar, search, configuration and profile functions
 *
 * @example
 * // Basic usage
 * <AppHeader />
 *
 * @example
 * // Custom navigation links
 * <AppHeader navLinks={customLinks} />
 *
 * @example
 * // Hide navigation bar and search box
 * <AppHeader showTopNav={false} showSearch={false} />
 *
 * @example
 * // Fully customize left and right content
 * <AppHeader
 *   leftContent={<CustomLeft />}
 *   rightContent={<CustomRight />}
 * />
 */
type AppHeaderProps = {
  /**
   * Custom navigation links, uses default global navigation or dynamically generated from backend if not provided
   */
  navLinks?: TopNavLink[]
  /**
   * Whether to show top navigation bar
   * @default true
   */
  showTopNav?: boolean
  /**
   * Left content, overrides TopNav if provided
   */
  leftContent?: React.ReactNode
  /**
   * Whether to show search box
   * @default true
   */
  showSearch?: boolean
  /**
   * Custom right content, overrides default right content if provided
   */
  rightContent?: React.ReactNode
  /**
   * Whether to show notification button
   * @default true
   */
  showNotifications?: boolean
  /**
   * Whether to show profile dropdown
   * @default true
   */
  showProfileDropdown?: boolean
  /**
   * Whether to show the brand mark in the top bar.
   * @default true
   */
  showBrand?: boolean
  /**
   * Use the dense console top bar instead of the public navigation.
   * @default false
   */
  consoleMode?: boolean
  /**
   * Whether to show the button that collapses the sidebar. Hidden on pages
   * that render without a sidebar.
   * @default true
   */
  showSidebarTrigger?: boolean
}

function getConsoleBreadcrumbTitle(
  pathname: string,
  t: (key: string) => string
) {
  const sectionTitles: Record<string, string> = {
    profile: t('Profile'),
    wallet: t('Wallet'),
    security: t('Security & Access'),
    keys: t('API Keys'),
    verification: t('Real-name verification'),
  }
  const accountSection = pathname.match(/^\/account\/([^/]+)/)?.[1]

  if (accountSection && sectionTitles[accountSection]) {
    return sectionTitles[accountSection]
  }
  if (pathname === '/keys') return t('API Keys')
  return undefined
}

export function AppHeader({
  navLinks = defaultTopNavLinks,
  showTopNav = true,
  leftContent,
  showSearch = true,
  rightContent,
  showNotifications = true,
  showProfileDropdown = true,
  showSidebarTrigger = true,
  consoleMode = false,
  showBrand = true,
}: AppHeaderProps) {
  const { t } = useTranslation()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const sidebarView = useSidebarView()
  const breadcrumbTitle = sidebarView.navGroups.reduce<string | undefined>(
    (current, group) => {
      if (current) return current
      for (const item of group.items) {
        if ('url' in item && item.url === pathname) return item.title
        if (item.items) {
          const child = item.items.find((subItem) => subItem.url === pathname)
          if (child) return child.title
        }
      }
      return undefined
    },
    undefined
  )
  const resolvedBreadcrumbTitle =
    breadcrumbTitle ?? getConsoleBreadcrumbTitle(pathname, t)
  // Prioritize dynamically generated links from backend
  const dynamicLinks = useTopNavLinks()
  const links = dynamicLinks.length > 0 ? dynamicLinks : navLinks

  // Notifications hook
  const notifications = useNotifications()

  return (
    <Header showSidebarTrigger={showSidebarTrigger}>
      <div className='flex min-w-0 flex-1 items-center gap-1'>
        {showBrand && <SystemBrand variant='inline' />}
        {consoleMode ? (
          <div
            data-slot='console-breadcrumb'
            className='ms-3 hidden items-center gap-2 text-xs sm:flex'
          >
            <span className='text-muted-foreground font-mono tracking-[0.08em] uppercase'>
              {t('Console')}
            </span>
            <span aria-hidden='true' className='text-border'>
              /
            </span>
            <span className='text-foreground max-w-48 truncate font-medium'>
              {resolvedBreadcrumbTitle ||
                (pathname === '/dashboard/overview'
                  ? t('Overview')
                  : pathname
                      .split('/')
                      .reverse()
                      .find((segment) => segment) || t('Overview'))}
            </span>
          </div>
        ) : (
          showTopNav && (
            <div className='ms-2 min-w-0'>
              <TopNav links={links} />
            </div>
          )
        )}
      </div>

      {leftContent ? (
        <div className='ms-2 flex items-center'>{leftContent}</div>
      ) : null}

      {rightContent ?? (
        <div className='ms-auto flex shrink-0 items-center gap-1 sm:gap-2'>
          {showSearch && (
            <Search className='w-8 flex-none [&>span]:hidden sm:[&>span]:inline' />
          )}
          {showNotifications && (
            <NotificationPopover
              open={notifications.popoverOpen}
              onOpenChange={notifications.setPopoverOpen}
              unreadCount={notifications.unreadCount}
              activeTab={notifications.activeTab}
              onTabChange={notifications.setActiveTab}
              notice={notifications.notice}
              announcements={notifications.announcements}
              loading={notifications.loading}
            />
          )}
          <LanguageSwitcher />
          <ThemeSwitch />
          {showProfileDropdown && <ProfileDropdown />}
          {consoleMode && (
            <Button
              variant='ghost'
              size='icon'
              className='h-9 w-9'
              role='link'
              render={<Link to='/' />}
              title={t('Official site')}
            >
              <HugeiconsIcon
                icon={Home01Icon}
                className='size-[1.2rem]'
                aria-hidden='true'
              />
              <span className='sr-only'>{t('Official site')}</span>
            </Button>
          )}
        </div>
      )}
    </Header>
  )
}
