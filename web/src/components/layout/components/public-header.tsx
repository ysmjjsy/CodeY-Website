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
import { Link, useRouterState } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { AuthDialogs } from '@/features/auth/components/auth-dialogs'
import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { cn } from '@/lib/utils'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import type { TopNavLink } from '../types'
import { HeaderLogo } from './header-logo'

/* Hover intent on capsule submenus: fine-pointer users open them by
   resting 150ms and the menu lingers 200ms after the pointer leaves —
   the diagonal-path grace. Base UI's openOnHover applies to mouse input
   only, so click, keyboard, and touch behaviour is exactly as before:
   hover is additive, never a replacement. */
const HOVER_OPEN_MS = 150
const HOVER_CLOSE_MS = 200

export interface PublicHeaderProps {
  navLinks?: TopNavLink[]
  mobileLinks?: TopNavLink[]
  navContent?: React.ReactNode
  showThemeSwitch?: boolean
  showLanguageSwitcher?: boolean
  logo?: React.ReactNode
  siteName?: string
  homeUrl?: string
  leftContent?: React.ReactNode
  rightContent?: React.ReactNode
  showNavigation?: boolean
  showAuthButtons?: boolean
  showNotifications?: boolean
  className?: string
}

/**
 * Public site header — one shell, three endpoints.
 *
 * Desktop (≥1024px): the primary navigation floats as a centered glass
 * capsule; brand on the left, utilities and auth on the right.
 * Tablet keeps the capsule; mobile (<768px) collapses it into the
 * menu-morph button whose glass dropdown carries the same links — the
 * menu-morph pattern from the design spec replaces the old full-screen
 * overlay.
 */
export function PublicHeader(props: PublicHeaderProps) {
  const {
    navLinks = defaultTopNavLinks,
    showThemeSwitch = true,
    showLanguageSwitcher = true,
    logo: customLogo,
    siteName: customSiteName,
    homeUrl = '/',
    showAuthButtons = true,
    showNotifications = true,
  } = props

  const { t } = useTranslation()
  const [scrollProgress, setScrollProgress] = useState(0)
  /* Condensed chrome: past 120px of scroll the bar densifies — stronger
     glass, hairline shadow — so it stays legible over long light pages
     without ever hiding. Hiding the nav on scroll-down was rejected: this
     is a catalog product, the reader's scroll intent is reading, and the
     reading-progress bar needs a permanent home anyway. */
  const [condensed, setCondensed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  // The user, not the whole store: selecting `auth` returns a fresh object on
  // every write, so the header would miss a sign-in that happens after mount.
  const user = useAuthStore((state) => state.auth.user)
  const {
    systemName,
    logo: systemLogo,
    loading,
    logoLoaded,
  } = useSystemConfig()
  const dynamicLinks = useTopNavLinks()
  const notifications = useNotifications()
  const routerState = useRouterState()
  const pathname = routerState.location.pathname
  const morphRef = useRef<HTMLDivElement>(null)

  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName
  const links = dynamicLinks.length > 0 ? dynamicLinks : navLinks

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      loading={loading}
      logoLoaded={logoLoaded}
      className='size-full rounded-lg object-contain'
    />
  )
  if (customLogo) logoContent = customLogo
  if (loading) logoContent = <Skeleton className='size-full rounded-lg' />

  let authContent = (
    <Button
      size='sm'
      className='h-8 px-3.5 text-xs font-semibold'
      onClick={() => openAuthDialog('sign-in')}
    >
      {t('Sign in')}
    </Button>
  )
  if (isAuthenticated) {
    authContent = <ProfileDropdown />
  }
  if (loading) authContent = <Skeleton className='h-8 w-20 rounded-lg' />

  useEffect(() => {
    const onScroll = () => {
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight
      setScrollProgress(
        scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0
      )
      setCondensed(window.scrollY > 120)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // menu-morph open state: close on Escape, outside press, and navigation.
  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (
        morphRef.current &&
        event.target instanceof Node &&
        !morphRef.current.contains(event.target)
      ) {
        setMobileOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [mobileOpen])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  // A menu entry is current when the page sits under any of its children.
  const isCurrent = useCallback(
    (link: TopNavLink) => {
      if (link.children) {
        return link.children.some(
          (child) =>
            pathname === child.href || pathname.startsWith(`${child.href}/`)
        )
      }
      return pathname === link.href
    },
    [pathname]
  )

  /* One child is active at a time. Sibling entries can share a prefix —
     `/products/codey` is a prefix of `/products/codey/market` — so the
     longest matching href wins and shorter ones stay quiet. */
  const activeChildHref = useCallback(
    (link: TopNavLink) => {
      if (!link.children) return undefined
      const matches = link.children
        .filter(
          (child) =>
            pathname === child.href || pathname.startsWith(`${child.href}/`)
        )
        .sort((left, right) => right.href.length - left.href.length)
      return matches[0]?.href
    },
    [pathname]
  )

  const handleNavLinkClick = useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      link: TopNavLink,
      closeMobile = false
    ) => {
      if (link.disabled) {
        event.preventDefault()
        return
      }

      if (link.requiresAuth) {
        event.preventDefault()
        if (closeMobile) {
          setMobileOpen(false)
        }
        openAuthDialog('sign-in', link.href)
        return
      }

      if (closeMobile) {
        setMobileOpen(false)
      }
    },
    [openAuthDialog]
  )

  const capsuleLinks = (
    <>
      {links.map((link) => {
        const current = isCurrent(link)
        if (link.children) {
          return (
            <DropdownMenu key={link.title}>
              <DropdownMenuTrigger
                className='cg-pn-link'
                data-current={current || undefined}
                aria-label={link.title}
                openOnHover
                delay={HOVER_OPEN_MS}
                closeDelay={HOVER_CLOSE_MS}
              >
                {link.title}
                <ChevronDown className='size-3.5' aria-hidden='true' />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='start' className='w-72 p-1.5'>
                {link.children.map((child) => (
                  <DropdownMenuItem
                    key={child.href}
                    className='items-start gap-3 p-2.5'
                    render={
                      <Link to={child.href} activeOptions={{ exact: true }} />
                    }
                    aria-current={
                      activeChildHref(link) === child.href ? 'page' : undefined
                    }
                  >
                    <span
                      aria-hidden='true'
                      className={cn(
                        'mt-1.5 size-1.5 shrink-0 rounded-full',
                        child.accent ? 'bg-brand-accent' : 'bg-primary'
                      )}
                    />
                    <span className='flex min-w-0 flex-col gap-0.5'>
                      <span className='text-sm font-medium'>{child.title}</span>
                      {child.description && (
                        <span className='text-muted-foreground text-xs leading-relaxed'>
                          {child.description}
                        </span>
                      )}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
        if (link.external) {
          return (
            <a
              key={`${link.title}:${link.href}`}
              href={link.href}
              title={link.title}
              target='_blank'
              rel='noopener noreferrer'
              data-disabled={link.disabled || undefined}
              tabIndex={link.disabled ? -1 : undefined}
              onClick={(event) => handleNavLinkClick(event, link)}
              className='cg-pn-link'
            >
              {link.title}
            </a>
          )
        }
        return (
          <Link
            key={`${link.title}:${link.href}`}
            to={link.href}
            title={link.title}
            disabled={link.disabled}
            aria-current={current ? 'page' : undefined}
            onClick={(event) => handleNavLinkClick(event, link)}
            className='cg-pn-link'
          >
            {link.title}
          </Link>
        )
      })}
    </>
  )

  const morphItems = (
    <>
      {links.map((link) => {
        const current = isCurrent(link)
        if (link.children) {
          const active = activeChildHref(link)
          return (
            <div key={link.title}>
              <div className='cg-mm-group-label'>{link.title}</div>
              {link.children.map((child) => (
                <Link
                  key={child.href}
                  to={child.href}
                  activeOptions={{ exact: true }}
                  className='cg-mm-item'
                  aria-current={active === child.href ? 'page' : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  <span className='dot' aria-hidden='true' />
                  {child.title}
                </Link>
              ))}
            </div>
          )
        }
        if (link.external) {
          return (
            <a
              key={`${link.title}:${link.href}`}
              href={link.href}
              target='_blank'
              rel='noopener noreferrer'
              data-disabled={link.disabled || undefined}
              tabIndex={link.disabled ? -1 : undefined}
              onClick={(event) => handleNavLinkClick(event, link, true)}
              className='cg-mm-item'
            >
              <span className='dot' aria-hidden='true' />
              {link.title}
            </a>
          )
        }
        return (
          <Link
            key={`${link.title}:${link.href}`}
            to={link.href}
            disabled={link.disabled}
            aria-current={current ? 'page' : undefined}
            onClick={(event) => handleNavLinkClick(event, link, true)}
            className='cg-mm-item'
          >
            <span className='dot' aria-hidden='true' />
            {link.title}
          </Link>
        )
      })}
      {showAuthButtons && !isAuthenticated && !loading && (
        <button
          type='button'
          className='cg-mm-item'
          onClick={() => {
            setMobileOpen(false)
            openAuthDialog('sign-in')
          }}
        >
          <span className='dot' aria-hidden='true' />
          {t('Sign in')}
        </button>
      )}
    </>
  )

  return (
    <>
      <header
        data-slot='public-topbar'
        className={cn(
          'cg-topbar fixed inset-x-0 top-0 z-50',
          condensed && 'cg-topbar-condensed'
        )}
      >
        {/* Reading progress. Two pixels of brand red, drawn as the page
            scrolls, so the bar never has to move to show where you are. */}
        <div
          aria-hidden='true'
          className='bg-primary absolute inset-x-0 top-0 h-0.5 origin-left'
          style={{ transform: `scaleX(${scrollProgress})` }}
        />

        {/* Centered glass capsule nav — desktop and tablet */}
        {links.length > 0 && (
          <nav className='cg-pubnav-wrap' aria-label={t('Site navigation')}>
            <div className='cg-pubnav'>{capsuleLinks}</div>
          </nav>
        )}

        <div className='relative mx-auto flex h-full max-w-[1440px] items-center gap-2 px-3 sm:px-6 lg:px-10'>
          {/* Brand */}
          <div className='flex min-w-0 items-center gap-1'>
            <Link
              to={homeUrl}
              className='group flex min-w-0 items-center gap-2.5'
            >
              <div className='flex size-7 shrink-0 items-center justify-center transition-all duration-300 group-hover:scale-105'>
                {logoContent}
              </div>
              <span
                className='max-w-48 truncate text-sm font-semibold tracking-tight'
                title={displaySiteName}
              >
                {loading ? <Skeleton className='h-4 w-16' /> : displaySiteName}
              </span>
            </Link>
          </div>

          {/* Spacer — pushes the right cluster to the content edge */}
          <div className='flex-1' />

          {/* Desktop right cluster */}
          <div className='hidden min-w-0 items-center gap-0.5 md:flex'>
            {showLanguageSwitcher && <LanguageSwitcher />}
            {showThemeSwitch && <ThemeSwitch />}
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

            {showAuthButtons && (
              <>
                <div aria-hidden='true' className='bg-border mx-2 h-4 w-px' />
                <div className='flex items-center gap-2.5'>{authContent}</div>
              </>
            )}
          </div>

          {/* Mobile: compact actions + menu-morph */}
          <div className='flex shrink-0 items-center gap-2 md:hidden'>
            {showThemeSwitch && <ThemeSwitch />}
            {showAuthButtons && !loading && isAuthenticated && (
              <ProfileDropdown />
            )}
            <div className='cg-mm-wrap' ref={morphRef}>
              <button
                type='button'
                className='cg-mm-btn'
                onClick={() => setMobileOpen((v) => !v)}
                aria-label={t('Toggle navigation menu')}
                aria-expanded={mobileOpen}
                aria-controls='public-mobile-menu'
              >
                <svg
                  className='cg-mm-icon'
                  viewBox='0 0 18 18'
                  aria-hidden='true'
                >
                  <line
                    className='cg-mm-line top'
                    x1='2'
                    y1='4'
                    x2='16'
                    y2='4'
                  />
                  <line
                    className='cg-mm-line mid'
                    x1='2'
                    y1='9'
                    x2='16'
                    y2='9'
                  />
                  <line
                    className='cg-mm-line bot'
                    x1='2'
                    y1='14'
                    x2='16'
                    y2='14'
                  />
                </svg>
              </button>
              {mobileOpen && (
                <div
                  id='public-mobile-menu'
                  data-slot='public-mobile-menu'
                  className='cg-mm-menu'
                >
                  {morphItems}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <AuthDialogs />
    </>
  )
}
