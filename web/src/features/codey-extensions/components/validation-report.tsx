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
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'

import type { AdminValidationIssue, AdminValidationReport } from '../types'

/** Extracted facts worth surfacing to the operator, in display order. */
const EXTRACTED_LABELS: Array<[string, string]> = [
  ['skillName', 'Skill name'],
  ['skillDocBytes', 'Skill document bytes'],
  ['pluginId', 'Plugin ID'],
  ['pluginName', 'Plugin name'],
  ['pluginVersion', 'Plugin version'],
  ['name', 'Connection name'],
  ['transport', 'Transport'],
  ['url', 'Service host'],
  ['authMethod', 'Authorization'],
  ['headerNames', 'Header names'],
  ['secretNames', 'Secret names'],
]

function IssueList(props: {
  issues: AdminValidationIssue[]
  variant: 'destructive' | 'warning'
}) {
  return (
    <ul className='space-y-1'>
      {props.issues.map((issue) => (
        <li
          key={`${issue.code}-${issue.field}-${issue.path}-${issue.message}`}
          className='text-xs'
        >
          <Badge variant={props.variant} className='mr-1.5 font-mono'>
            {issue.code}
          </Badge>
          {issue.field ? (
            <span className='mr-1 font-mono'>{issue.field}:</span>
          ) : null}
          <span>{issue.message}</span>
          {issue.path ? (
            <span className='text-muted-foreground ml-1 font-mono'>
              ({issue.path})
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

/**
 * The validator's answer to one upload. Errors block submission outright;
 * warnings are visible but non-blocking. Extracted facts are what the
 * signing pipeline will write into the manifest, so reviewers check the
 * identity here rather than trusting the uploader's form input.
 */
export function ValidationReport(props: {
  report: AdminValidationReport
  ready?: boolean
}) {
  const { t } = useTranslation()
  const report = props.report
  const extractedEntries = EXTRACTED_LABELS.flatMap(([key, labelKey]) => {
    const value = report.extracted?.[key]
    if (value === undefined || value === null) return []
    if (key === 'url') {
      try {
        return [[labelKey, new URL(String(value)).host] as [string, string]]
      } catch {
        return []
      }
    }
    const text = Array.isArray(value) ? value.join(', ') : String(value)
    return [[labelKey, text] as [string, string]]
  })

  return (
    <div className='space-y-2'>
      {report.valid ? (
        <Alert variant='success'>
          <AlertTitle>{t('Validation passed')}</AlertTitle>
          {props.ready && (
            <AlertDescription>
              {report.warnings?.length > 0
                ? t('Review the warnings before submitting.')
                : t('Ready for review.')}
            </AlertDescription>
          )}
        </Alert>
      ) : (
        <Alert variant='destructive'>
          <AlertTitle>{t('Validation failed')}</AlertTitle>
          <AlertDescription>
            {t('Fix the errors below and re-upload before submitting.')}
          </AlertDescription>
        </Alert>
      )}
      {report.errors?.length > 0 ? (
        <IssueList issues={report.errors} variant='destructive' />
      ) : null}
      {report.warnings?.length > 0 ? (
        <IssueList issues={report.warnings} variant='warning' />
      ) : null}
      {extractedEntries.length > 0 ? (
        <dl className='grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2'>
          {extractedEntries.map(([labelKey, value]) => (
            <div key={labelKey} className='flex gap-2'>
              <dt className='text-muted-foreground shrink-0'>{t(labelKey)}</dt>
              <dd className='font-mono break-all'>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}
