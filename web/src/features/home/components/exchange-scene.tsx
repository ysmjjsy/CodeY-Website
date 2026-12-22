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
import { Check } from 'lucide-react'
/*
 * 交换场景 — the pre-redesign homepage's exchange scene restored, redrawn
 * in the quartz vocabulary of the approved design draft
 * (design/prototypes/home-revival.html): composition kept (three model
 * inputs → unified API → usage ledger), decorative grid plane dropped,
 * hairline signal paths, vermilion only on the active route and the core
 * aura, borderless raised node pills.
 *
 * Layout contract (verified in the draft's acceptance): the container's
 * aspect-ratio is locked to the SVG viewBox (900×380) so percentage-
 * positioned HTML nodes sit exactly on the vector endpoints — left =
 * (svgX + 100) / 900, top = svgY / 380.
 *
 * Motion contract: SMIL animateMotion packets; the input packet is keyed
 * by the active route so React remounts it and the animation restarts
 * when the route rotates. Output packets mount once — respawning them
 * per rotation was the draft's visible-restart trap. prefers-reduced-motion
 * drops rotation and packets entirely, leaving the static highlight.
 */
import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/* Signal paths stop at r≈52 SVG units from the core centre (350,150), just
   outside the 60px logo tile, so no line ever pokes through or leaves a stub. */
const ROUTE_D = [
  'M85 75 266 129 300 137',
  'M55 182 247 162 299 158',
  'M98 284 275 196 306 178',
]
const OUT_D = ['M397 127 455 110 650 92', 'M398 171 475 196 645 226']
const ROUTE_ENDPOINTS: [number, number][] = [
  [300, 137],
  [299, 158],
  [306, 178],
]
const OUT_ENDPOINTS: [number, number][] = [
  [397, 127],
  [398, 171],
]
const ROUTE_NAMES = ['CLAUDE', 'OPENAI', 'DEEPSEEK']
const ROTATE_MS = 3800

const NODES: {
  mono: 'a' | 'o' | 'd' | 'x'
  glyph: string
  title: string | null
  titleKey: string | null
  subKey: string
  left: string
  top: string
}[] = [
  {
    mono: 'a',
    glyph: 'C',
    title: 'CLAUDE',
    titleKey: null,
    subKey: 'MODEL INPUT',
    left: '20.6%',
    top: '19.7%',
  },
  {
    mono: 'o',
    glyph: 'O',
    title: 'OPENAI',
    titleKey: null,
    subKey: 'MODEL INPUT',
    left: '17.2%',
    top: '47.9%',
  },
  {
    mono: 'd',
    glyph: 'D',
    title: 'DEEPSEEK',
    titleKey: null,
    subKey: 'MODEL INPUT',
    left: '22%',
    top: '74.7%',
  },
  {
    mono: 'x',
    glyph: '↗',
    title: null,
    titleKey: 'UNIFIED API',
    subKey: 'ONE ENDPOINT',
    left: '83.3%',
    top: '24.2%',
  },
  {
    mono: 'x',
    glyph: 'Σ',
    title: null,
    titleKey: 'USAGE LEDGER',
    subKey: 'EVERY CALL TRACKED',
    left: '82.8%',
    top: '59.5%',
  },
]

interface ExchangeSceneProps {
  /** Model readout under the scene, e.g. "CLAUDE / CONNECTED" — follows
      the active route when omitted. */
  sceneTokens?: string
  receiptLabel: string
  receiptBody: string
  receiptStatus: string
  stageTopline: string
  liveBadge: string
  /** Delay before the packet animations mount — the hero entrance chain
      plays first, so packets spawning at mount would run their first
      cycle behind the scene's own reveal. 0 keeps the legacy behaviour. */
  packetDelayMs?: number
}

export function ExchangeScene(props: ExchangeSceneProps) {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion() === true
  const [active, setActive] = useState(0)
  const [packetsOn, setPacketsOn] = useState((props.packetDelayMs ?? 0) <= 0)

  useEffect(() => {
    if (reducedMotion) return
    const id = window.setInterval(() => {
      setActive((current) => (current + 1) % ROUTE_D.length)
    }, ROTATE_MS)
    return () => window.clearInterval(id)
  }, [reducedMotion])

  useEffect(() => {
    if (packetsOn) return
    const id = window.setTimeout(() => setPacketsOn(true), props.packetDelayMs)
    return () => window.clearTimeout(id)
  }, [packetsOn, props.packetDelayMs])

  return (
    <div className='hl-stage' aria-label={t('Token exchange demo')}>
      <div className='hl-stage-topline'>
        <span>{props.stageTopline}</span>
        <span className='inline-flex items-center gap-1.5'>
          <span className='hl-live-dot' aria-hidden='true' />
          {props.liveBadge}
        </span>
      </div>
      <div className='hl-scene'>
        <svg
          className='hl-map'
          viewBox='-100 0 900 380'
          fill='none'
          aria-hidden='true'
        >
          <ellipse
            className='hl-orbit'
            cx='350'
            cy='150'
            rx='138'
            ry='50'
            transform='rotate(-22 350 150)'
          />
          <ellipse
            className='hl-orbit'
            cx='350'
            cy='150'
            rx='153'
            ry='63'
            transform='rotate(32 350 150)'
          />
          {ROUTE_D.map((d, i) => (
            <path
              key={d}
              className={i === active ? 'hl-path active' : 'hl-path'}
              d={d}
            />
          ))}
          {OUT_D.map((d) => (
            <path key={d} className='hl-path' d={d} />
          ))}
          {ROUTE_ENDPOINTS.map(([cx, cy], i) => (
            <circle
              key={`in-dot-${cx}-${cy}`}
              className={i === active ? 'hl-port active' : 'hl-port'}
              cx={cx}
              cy={cy}
              r='2.2'
            />
          ))}
          {OUT_ENDPOINTS.map(([cx, cy]) => (
            <circle
              key={`out-dot-${cx}-${cy}`}
              className='hl-port'
              cx={cx}
              cy={cy}
              r='2'
            />
          ))}
          {!reducedMotion && packetsOn && (
            <g>
              {/* key remounts the rect so SMIL restarts on the new route,
                  matching the prototype's beginElement() re-trigger; the
                  output packets are path-constant and never respawn. */}
              <rect
                key={`in-${active}`}
                className='hl-packet-in'
                width='20'
                height='2'
                rx='1'
              >
                <animateMotion
                  dur='2.8s'
                  repeatCount='indefinite'
                  path={ROUTE_D[active]}
                />
              </rect>
              <rect className='hl-packet-out' width='20' height='2' rx='1'>
                <animateMotion
                  dur='2.4s'
                  begin='.7s'
                  repeatCount='indefinite'
                  path={OUT_D[0]}
                />
              </rect>
              <rect className='hl-packet-out' width='18' height='2' rx='1'>
                <animateMotion
                  dur='2.6s'
                  begin='1.2s'
                  repeatCount='indefinite'
                  path={OUT_D[1]}
                />
              </rect>
            </g>
          )}
        </svg>
        {NODES.map((node) => (
          <div
            key={`${node.glyph}-${node.subKey}`}
            className='hl-node'
            style={{ left: node.left, top: node.top }}
          >
            <span
              className={`hl-node-glyph hl-mono-${node.mono}`}
              aria-hidden='true'
            >
              {node.glyph}
            </span>
            <span className='hl-node-text'>
              <b>{node.titleKey ? t(node.titleKey) : node.title}</b>
              <small>{t(node.subKey)}</small>
            </span>
          </div>
        ))}
        <div className='hl-core' style={{ left: '50%', top: '39.5%' }}>
          <div className='hl-core-aura' aria-hidden='true' />
          {/* The bundled CodeGuys logo is the entire centrepiece: one tile,
              no duplicate wordmark, no second card behind it. */}
          <img className='hl-core-mark' src='/codeguys.png' alt='CodeGuys' />
        </div>
        <div className='hl-readout'>
          <span className='hl-live-dot' aria-hidden='true' />
          <span>
            {ROUTE_NAMES[active]} / {t('CONNECTED')}
          </span>
          <span className='tokens'>{props.sceneTokens ?? '20K → 4K'}</span>
        </div>
      </div>
      <div className='hl-receipt'>
        <span className='rc-check'>
          <Check aria-hidden='true' size={12} />
        </span>
        <span className='rc-body'>
          <span className='rc-label'>{props.receiptLabel}</span>
          <span>{props.receiptBody}</span>
        </span>
        <span className='rc-status'>{props.receiptStatus}</span>
      </div>
    </div>
  )
}
