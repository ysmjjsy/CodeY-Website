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
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '@/hooks/use-media-query'

const PROOF_STEPS = [
  { key: 'Read source notes', detail: 'source-notes.md', done: true },
  { key: 'Update the report', detail: 'quarterly-report.xlsx', done: true },
  { key: 'Deliver a spreadsheet', detail: 'quarterly-report.xlsx', done: true },
  {
    key: 'Waiting for your approval',
    detail: 'Send the quarterly report by email',
    done: false,
  },
] as const

const STEP_MS = 900

function useStepPlayback(): number {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [shown, setShown] = useState(reduceMotion ? PROOF_STEPS.length : 1)

  useEffect(() => {
    if (reduceMotion) return
    if (shown >= PROOF_STEPS.length) return
    const timer = setTimeout(() => setShown((count) => count + 1), STEP_MS)
    return () => clearTimeout(timer)
  }, [reduceMotion, shown])

  return reduceMotion ? PROOF_STEPS.length : shown
}

export function CodeyProof() {
  const { t } = useTranslation()
  const shown = useStepPlayback()
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const list = listRef.current
    const latest = list?.querySelector('li:last-child')
    if (!list || !(latest instanceof HTMLElement)) return
    const room = list.getBoundingClientRect().bottom
    const edge = latest.getBoundingClientRect().bottom
    if (edge > room) list.scrollTop += edge - room
  }, [shown])

  return (
    <div className='mt-10 grid gap-4 lg:grid-cols-2'>
      <section className='bg-card border-border flex h-80 flex-col rounded-lg border p-6 shadow-[var(--surface-shadow)] md:p-7'>
        <h3 className='border-border/70 flex shrink-0 items-baseline justify-between gap-4 border-b pb-3.5 text-sm font-semibold'>
          <span>{t('Conversation')}</span>
          <span className='text-muted-foreground font-mono text-xs'>
            {t('Conversation')}
          </span>
        </h3>
        <ol
          ref={listRef}
          aria-label={t('Conversation')}
          className='hover-scrollbar mt-4 min-h-0 flex-1 overflow-y-auto'
        >
          {PROOF_STEPS.slice(0, shown).map((step) => (
            <li
              key={step.key}
              className='flex gap-3 motion-safe:animate-[task-step-in_0.45s_cubic-bezier(0.16,1,0.3,1)_both]'
            >
              <div className='flex flex-col items-center'>
                <span
                  aria-hidden='true'
                  className={
                    step.done
                      ? 'mt-1.5 size-2 shrink-0 rounded-full bg-(--product)'
                      : 'mt-1.5 size-2 shrink-0 rounded-full border border-(--warning)'
                  }
                />
                <span aria-hidden='true' className='bg-border w-px flex-1' />
              </div>
              <div className='pb-4'>
                <p className='text-sm font-semibold'>{t(step.key)}</p>
                <p className='text-muted-foreground mt-0.5 font-mono text-xs leading-relaxed'>
                  {t(step.detail)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className='bg-card border-border flex h-80 flex-col gap-4 rounded-lg border p-6 shadow-[var(--surface-shadow)] md:p-7'>
        <div>
          <h3 className='text-sm font-semibold'>{t('Outputs')}</h3>
          <div className='mt-3 grid grid-cols-2 gap-3'>
            <figure className='bg-muted/50 border-border/60 overflow-hidden rounded-md border'>
              <img
                src='/images/codey/codey-main.png'
                alt={t('CodeY conversation with the artifact stage open')}
                className='h-24 w-full object-cover object-top'
              />
              <figcaption className='text-muted-foreground truncate px-2 py-1.5 font-mono text-[11px]'>
                {t('Conversation')}
              </figcaption>
            </figure>
            <figure className='bg-muted/50 border-border/60 overflow-hidden rounded-md border'>
              <img
                src='/images/codey/codey-inspector.png'
                alt={t('CodeY artifact stage with a versioned spreadsheet')}
                className='h-24 w-full object-cover object-top'
              />
              <figcaption className='text-muted-foreground truncate px-2 py-1.5 font-mono text-[11px]'>
                {t('Outputs')}
              </figcaption>
            </figure>
          </div>
        </div>
        <div className='border-border/70 border-t pt-3'>
          <h3 className='text-sm font-semibold'>{t('Trace')}</h3>
          <ul className='text-muted-foreground mt-2 space-y-1 text-xs'>
            <li>{t('Search the resource library')}</li>
            <li>{t('Prepare the deliverable')}</li>
          </ul>
        </div>
        <div className='bg-muted/60 border-warning/40 mt-auto rounded-lg border p-3'>
          <p className='text-warning text-xs font-semibold'>
            {t('Waiting for your approval')}
          </p>
          <p className='text-muted-foreground mt-1 font-mono text-[11px]'>
            {t('Send the quarterly report by email')}
          </p>
        </div>
      </section>
    </div>
  )
}
