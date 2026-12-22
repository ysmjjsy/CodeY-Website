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
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { Reveal } from '@/components/reveal'
import { useMediaQuery } from '@/hooks/use-media-query'

const MOMENTS = [
  'Research an unfamiliar question',
  'Write and revise a real document',
  'Organize scattered files and notes',
  'Turn web clippings into usable material',
  'Bring another Bot into the work',
  'Keep going from your phone',
  'Continue on schedule while you are away',
] as const

const WORKFLOW = [
  {
    index: '01',
    title: 'From an idea to a finished result',
    desc: 'Describe what you want to do. CodeY researches, breaks the work into steps, handles files and tools, and turns the result into a document, spreadsheet, page, or other deliverable you can actually use.',
    image: '/images/codey/codey-main.png',
    alt: 'CodeY conversation with the artifact stage open',
  },
  {
    index: '02',
    title: 'Work follows your flow, not one folder',
    desc: 'A conversation, a folder, a web page, a knowledge base, a message, or a calendar can all start the work. Projects turn a folder into a long-running workspace when you need one; most of the time, the Bot follows the way you already work.',
    image: '/images/codey/codey-inspector.png',
    alt: 'CodeY artifact stage with a versioned spreadsheet',
  },
] as const

const VALUES = [
  {
    index: '03',
    title: 'Your devices, one working context',
    desc: 'Desktop for deep work. Phone for the moment you need to decide or continue.',
  },
  {
    index: '04',
    title: 'Anything can start the work',
    desc: 'A conversation, a folder, a page, a message, or a time on the calendar.',
  },
  {
    index: '05',
    title: 'Discuss, delegate, work in parallel',
    desc: 'Round tables, subagents, and real Bot teammates turn one idea into many hands.',
  },
  {
    index: '06',
    title: 'Results that stay useful',
    desc: 'Every deliverable, clipping, and synced document becomes a reusable resource.',
  },
  {
    index: '07',
    title: 'Momentum without micromanagement',
    desc: 'Scheduled tasks and message channels keep the rhythm going in the background.',
  },
  {
    index: '08',
    title: 'Grow with the tools you already use',
    desc: 'Official plugins, MCP connections, and the extension marketplace add new capabilities over time.',
  },
] as const

function useMoment(): number {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (reducedMotion) return
    const timer = setInterval(
      () => setIndex((current) => (current + 1) % MOMENTS.length),
      2800
    )
    return () => clearInterval(timer)
  }, [reducedMotion])

  return index
}

export function CodeyProduct() {
  const { t } = useTranslation()
  const moment = useMoment()

  return (
    <PublicLayout showMainContainer={false}>
      <article data-product='codey' className='cg-codey-page relative'>
        <section className='cg-codey-hero'>
          <div className='relative'>
            <div className='cg-codey-eyebrow'>
              <span aria-hidden='true' className='cg-codey-eyebrow-dot' />
              <span>{t('CodeY · personal AI companion workspace')}</span>
              <img src='/codey-mark.svg' alt='' className='ml-1 h-5 w-auto' />
            </div>

            <h1 className='cg-codey-title'>
              {t('From idea to delivery, with AI companions all the way')}
            </h1>
            <p className='cg-codey-lead'>
              {t(
                'Research, write documents, handle files, collaborate, and follow up on a schedule. CodeY AI companions work across conversations, files, the web, and your calendar. Start at your desk, continue on your phone, and turn results into resources you can reuse.'
              )}
            </p>

            <div aria-live='off' className='cg-codey-moment'>
              <span className='motion-safe:animate-[task-step-in_0.22s_cubic-bezier(0.16,1,0.3,1)_both] motion-reduce:animate-none'>
                {t(MOMENTS[moment])}
              </span>
            </div>

            <div className='cg-codey-actions'>
              <Link
                to='/products/codey/download'
                className='cg-codey-download group'
              >
                {t('Download')}
                <ArrowRight className='size-4 transition-transform duration-150 group-hover:translate-x-0.5' />
              </Link>
              <Link
                to='/docs/$section'
                params={{ section: 'codey' }}
                className='cg-codey-secondary'
              >
                {t('See how it works')}
              </Link>
            </div>
            <p className='cg-codey-meta'>
              {t('Desktop · Phone · Projects · Library · Cloud collaboration')}
            </p>
          </div>

          <div className='cg-codey-desktop'>
            <figure className='cg-codey-frame'>
              <div aria-hidden='true' className='cg-codey-framebar'>
                <span />
                <span />
                <span />
              </div>
              <img
                src='/images/codey/codey-main.png'
                alt={t('CodeY conversation with the artifact stage open')}
              />
            </figure>
            <div className='cg-codey-phonecard'>
              <div className='cg-codey-phonecard-title'>
                {t('CodeY Mobile')}
              </div>
              <div className='cg-codey-phonecard-text'>
                {t('Keep going from your phone')}
              </div>
              <div className='cg-codey-phonecard-meta'>
                {t(
                  'Desktop · Phone · Projects · Library · Cloud collaboration'
                )}
              </div>
            </div>
          </div>
        </section>

        <Reveal className='cg-codey-section'>
          <div className='cg-codey-section-head'>
            <h2 className='cg-codey-kicker'>
              {t('The route from thought to finished work')}
            </h2>
            <p className='cg-codey-statement'>
              {t('Research, document, file, collaborate, schedule')}
            </p>
          </div>
          <div className='cg-codey-workflow'>
            {WORKFLOW.map((entry) => (
              <section key={entry.index} className='cg-codey-workitem'>
                <figure>
                  <img src={entry.image} alt={t(entry.alt)} />
                </figure>
                <div className='cg-codey-workitem-body'>
                  <span className='cg-codey-index'>{entry.index}</span>
                  <h3>{t(entry.title)}</h3>
                  <p>{t(entry.desc)}</p>
                </div>
              </section>
            ))}
          </div>
        </Reveal>

        <Reveal className='cg-codey-section'>
          <div className='cg-codey-section-head'>
            <h2 className='cg-codey-kicker'>
              {t('Great work deserves room to breathe.')}
            </h2>
            <p className='cg-codey-statement'>
              {t('The path from idea to delivery')}
            </p>
          </div>
          <div className='cg-codey-values'>
            {VALUES.map((entry) => (
              <section key={entry.index} className='cg-codey-value'>
                <span className='cg-codey-index'>{entry.index}</span>
                <div>
                  <h3>{t(entry.title)}</h3>
                  <p>{t(entry.desc)}</p>
                </div>
              </section>
            ))}
          </div>
        </Reveal>

        <Reveal className='cg-codey-trust'>
          <div>
            <h2>{t('You stay in the loop')}</h2>
            <p>
              {t(
                'Key actions are confirmed with you. Files and conversations stay on your devices; the cloud connects them.'
              )}
            </p>
            <Link
              to='/docs/$section'
              params={{ section: 'codey' }}
              className='cg-codey-trust-link'
            >
              {t('Learn about safety')}
              <ArrowRight className='size-4' />
            </Link>
          </div>
          <div className='cg-codey-trust-card'>
            <div className='cg-codey-trust-row'>
              <span>
                {t(
                  'Desktop · Phone · Projects · Library · Cloud collaboration'
                )}
              </span>
              <span>CodeY</span>
            </div>
            <div className='cg-codey-trust-row'>
              <span>{t('CodeY · personal AI companion workspace')}</span>
              <span>v1.0</span>
            </div>
            <div className='cg-codey-trust-row'>
              <span>{t('One quiet line of reassurance')}</span>
              <span>●</span>
            </div>
          </div>
        </Reveal>

        <Reveal className='cg-codey-cta'>
          <div>
            <h2>{t('Start with one idea')}</h2>
            <p>
              {t(
                'Download CodeY, give a Bot a task, and watch it move from thought to delivery.'
              )}
            </p>
          </div>
          <div className='cg-codey-cta-actions'>
            <a
              href='https://github.com/ysmjjsy/CodeY-Releases/releases/latest'
              target='_blank'
              rel='noopener noreferrer'
              className='cg-codey-download group'
            >
              {t('Download')}
              <ArrowRight className='size-4 transition-transform duration-150 group-hover:translate-x-0.5' />
            </a>
            <Link
              to='/docs/$section'
              params={{ section: 'codey' }}
              className='cg-codey-textlink'
            >
              {t('Read the CodeY docs')}
              <ArrowRight className='size-4' />
            </Link>
          </div>
        </Reveal>
      </article>
    </PublicLayout>
  )
}
