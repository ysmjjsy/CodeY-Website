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
import { cn } from '@/lib/utils'

interface PublicAmbientGlowProps {
  className?: string
}

/**
 * Shared top-edge ambient radial wash for public discovery pages, aligned with
 * the CodeGuys vermilion primary and CodeY electric-cyan accent tokens.
 */
export function PublicAmbientGlow({ className }: PublicAmbientGlowProps) {
  return (
    <div
      aria-hidden='true'
      className={cn(
        'pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-45 dark:opacity-35',
        className
      )}
      style={{
        background: [
          'radial-gradient(ellipse 52% 40% at 16% 10%, color-mix(in oklch, var(--primary) 9%, transparent) 0%, transparent 72%)',
          'radial-gradient(ellipse 40% 34% at 84% 12%, color-mix(in oklch, var(--brand-accent) 7%, transparent) 0%, transparent 70%)',
        ].join(', '),
        maskImage: 'linear-gradient(to bottom, black 30%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, black 30%, transparent 100%)',
      }}
    />
  )
}
