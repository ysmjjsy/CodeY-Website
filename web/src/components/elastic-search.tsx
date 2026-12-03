import { animate } from 'motion'
import { useReducedMotion } from 'motion/react'
/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.
For commercial licensing, please contact support@quantumnous.com
*/
/*
 * elastic-search — magnifier circle expanding into a capsule input.
 *
 * Production port of the reference implementation
 * (design/ui-component/elastic-search.html via design/prototypes/shared/proto.js).
 * Contracts kept verbatim:
 *  - 36px-circle ↔ 264px-capsule geometry; scaleX + origin-right is the ONLY
 *    expansion path, the text layer cross-fades to mask the transform;
 *  - spring expansion is fire-and-forget — spring promises resolve only at
 *    physical rest, so orchestration waits a visual duration (300ms), never
 *    the animation promise itself (reference trap);
 *  - Esc collapses and returns focus to the button; the focus ring lives on
 *    the capsule, not the transparent input;
 *  - aria-expanded mirrors state; the input leaves the Tab order while
 *    collapsed;
 *  - result lists are NOT part of this component — hosts render their own
 *    menu under the capsule.
 */
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const SPRING_TOGGLE = {
  type: 'spring',
  visualDuration: 0.5,
  bounce: 0.35,
} as const
const EASE_ENTER = [0.16, 1, 0.3, 1] as const
const EASE_EXIT = [0.4, 0, 1, 1] as const
const COLLAPSED = 36 / 264

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })

interface ElasticSearchProps {
  value: string
  onValueChange: (value: string) => void
  onSubmit?: (value: string) => void
  placeholder: string
  /** Accessible name of the input itself (falls back to the placeholder). */
  inputLabel?: string
  /** aria-label of the toggle button while collapsed ("Search") */
  expandLabel: string
  /** aria-label while expanded ("Collapse search") */
  collapseLabel: string
  className?: string
}

export function ElasticSearch(props: ElasticSearchProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const capsuleRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const icSearchRef = useRef<HTMLSpanElement>(null)
  const icXRef = useRef<HTMLSpanElement>(null)

  const [open, setOpen] = useState(false)
  const openRef = useRef(false)

  const [animating, setAnimating] = useState(false)
  const animatingRef = useRef(false)

  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  function swapIcons(toOpen: boolean, instant: boolean) {
    const show = (toOpen ? icXRef : icSearchRef).current
    const hide = (toOpen ? icSearchRef : icXRef).current
    if (!show || !hide) return
    if (instant) {
      show.style.opacity = '1'
      show.style.transform = ''
      hide.style.opacity = '0'
      hide.style.transform = `rotate(${toOpen ? '90deg' : '-90deg'}) scale(0.6)`
      return
    }
    animate(
      show,
      { opacity: [0, 1], rotate: [toOpen ? 90 : -90, 0], scale: [0.6, 1] },
      { duration: 0.22, ease: EASE_ENTER }
    )
    animate(
      hide,
      { opacity: [1, 0], rotate: [0, toOpen ? -90 : 90], scale: [1, 0.6] },
      { duration: 0.15, ease: EASE_EXIT }
    )
  }

  async function expand() {
    const capsule = capsuleRef.current
    const field = fieldRef.current
    const input = inputRef.current
    if (!capsule || !field || !input) return
    setAnimating(true)
    animatingRef.current = true
    openRef.current = true
    setOpen(true)
    input.removeAttribute('tabindex')
    if (reducedRef.current) {
      capsule.style.transform = 'scaleX(1)'
      capsule.style.opacity = '1'
      field.style.opacity = '1'
      swapIcons(true, true)
      input.focus()
      setAnimating(false)
      animatingRef.current = false
      return
    }
    swapIcons(true, false)
    animate(
      capsule,
      { scaleX: [COLLAPSED, 1], opacity: [0, 1] },
      { ...SPRING_TOGGLE, opacity: { duration: 0.15, ease: 'easeOut' } }
    )
    animate(
      field,
      { opacity: [0, 1], x: [6, 0] },
      { duration: 0.22, ease: EASE_ENTER, delay: 0.08 }
    )
    // Fire-and-forget spring: orchestrate with the visual duration, never
    // await the spring promise (resolves only at physical rest).
    await wait(300)
    setAnimating(false)
    animatingRef.current = false
    input.focus()
  }

  async function collapse() {
    const capsule = capsuleRef.current
    const field = fieldRef.current
    const input = inputRef.current
    if (!capsule || !field || !input) return
    setAnimating(true)
    animatingRef.current = true
    openRef.current = false
    setOpen(false)
    input.setAttribute('tabindex', '-1')
    input.blur()
    if (reducedRef.current) {
      capsule.style.transform = `scaleX(${COLLAPSED})`
      capsule.style.opacity = '0'
      field.style.opacity = '0'
      swapIcons(false, true)
      setAnimating(false)
      animatingRef.current = false
      return
    }
    swapIcons(false, false)
    animate(field, { opacity: 0, x: 6 }, { duration: 0.15, ease: EASE_EXIT })
    await animate(
      capsule,
      { scaleX: COLLAPSED, opacity: 0 },
      {
        duration: 0.15,
        ease: EASE_EXIT,
        opacity: { duration: 0.09, ease: 'easeIn' },
      }
    )
    setAnimating(false)
    animatingRef.current = false
  }

  /* Paint the collapsed resting state imperatively once mounted — the
     capsule/field start invisible per the transform origin contract. */
  useEffect(() => {
    const capsule = capsuleRef.current
    const field = fieldRef.current
    const input = inputRef.current
    if (!capsule || !field || !input) return
    capsule.style.transform = `scaleX(${COLLAPSED})`
    capsule.style.opacity = '0'
    field.style.opacity = '0'
    input.setAttribute('tabindex', '-1')
    swapIcons(false, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-time paint only
  }, [])

  function onButtonClick() {
    if (animatingRef.current) return
    if (openRef.current) void collapse()
    else void expand()
  }

  return (
    <div
      ref={boxRef}
      className={cn('cg-es-box', props.className)}
      {...(open ? { 'data-open': '' } : {})}
    >
      <div ref={capsuleRef} className='cg-es-capsule' aria-hidden='true' />
      <div ref={fieldRef} className='cg-es-field'>
        <input
          ref={inputRef}
          type='search'
          value={props.value}
          placeholder={props.placeholder}
          aria-label={props.inputLabel ?? props.placeholder}
          tabIndex={-1}
          onChange={(e) => props.onValueChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !animating) {
              e.stopPropagation()
              void collapse().then(() => btnRef.current?.focus())
            } else if (e.key === 'Enter' && props.onSubmit) {
              props.onSubmit(e.currentTarget.value)
            }
          }}
        />
      </div>
      <button
        ref={btnRef}
        type='button'
        className='cg-es-btn'
        aria-expanded={open}
        aria-label={open ? props.collapseLabel : props.expandLabel}
        onClick={onButtonClick}
      >
        <span ref={icSearchRef} className='icon ic-search' aria-hidden='true'>
          <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <circle cx='11' cy='11' r='7' />
            <path d='m20 20-3.5-3.5' />
          </svg>
        </span>
        <span ref={icXRef} className='icon ic-x' aria-hidden='true'>
          <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <path d='M18 6 6 18M6 6l12 12' />
          </svg>
        </span>
      </button>
    </div>
  )
}
