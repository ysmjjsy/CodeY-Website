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

import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { formatTimestampToDate } from '@/lib/format'
import { getServerErrorMessage } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { approve, deny, pending, type DesktopRequest } from './api'

export function DesktopAuthorize(props: { code?: string }) {
  const { t } = useTranslation()
  const account = useAuthStore((s) => s.auth.user)
  const [input, setInput] = useState('')
  const [code, setCode] = useState(props.code ?? '')
  const normalized = code
    .trim()
    .toUpperCase()
    .replace(/^([A-Z0-9]{4})([A-Z0-9]{4})$/, '$1-$2')
  const valid = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)
  if (!account) return null
  return (
    <PublicLayout>
      <main className='cg-pub mx-auto max-w-lg px-4 py-12'>
        <section className='cg-plan-card wrap-anywhere'>
          <h1 className='cg-pk-title'>{t('Desktop sign-in')}</h1>
          <p className='text-muted-foreground text-sm'>{account.username}</p>
          {valid ? (
            <DeviceRequest
              key={`${account.id}-${normalized}`}
              code={normalized}
              onReset={() => {
                setCode('')
                setInput('')
              }}
            />
          ) : (
            <form
              className='space-y-3'
              onSubmit={(event) => {
                event.preventDefault()
                setCode(input)
              }}
            >
              <Label htmlFor='desktop-code'>{t('Enter code')}</Label>
              <Input
                id='desktop-code'
                autoComplete='off'
                autoCapitalize='characters'
                placeholder='XXXX-XXXX'
                maxLength={9}
                value={input}
                onChange={(event) => setInput(event.target.value)}
              />
              {code && (
                <p className='text-destructive' role='alert'>
                  {t('This desktop authorization code is invalid or expired')}
                </p>
              )}
              <Button type='submit' disabled={!input.trim()}>
                {t('Continue')}
              </Button>
            </form>
          )}
        </section>
      </main>
    </PublicLayout>
  )
}

// No codes, proofs or request data in query keys, caches or storage. A new
// code/account unmounts this request and cancels any open verification.
function DeviceRequest(props: { code: string; onReset: () => void }) {
  const { t } = useTranslation()
  const [details, setDetails] = useState<DesktopRequest>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const flow = useRef<AbortController | null>(null)
  const verification = useSecureVerification()
  const cancel = verification.cancel
  useEffect(() => {
    const controller = new AbortController()
    flow.current = controller
    const signal = controller.signal
    void pending(props.code, signal)
      .then((data) => {
        if (!signal.aborted) setDetails(data)
      })
      .catch((err) => {
        if (!signal.aborted) setError(getServerErrorMessage(err))
      })
    return () => controller.abort()
  }, [props.code])
  useEffect(() => {
    if (details?.status !== 'pending') return
    const timer = setTimeout(
      () => {
        cancel()
        flow.current?.abort()
        setDetails({ ...details, status: 'expired' })
      },
      Math.max(0, Math.min(details.expires_at * 1000 - Date.now(), 2147483647))
    )
    return () => clearTimeout(timer)
  }, [details, cancel])
  async function decide(allow: boolean) {
    const signal = flow.current?.signal
    if (
      !signal ||
      signal.aborted ||
      busy ||
      details?.status !== 'pending' ||
      Date.now() >= details.expires_at * 1000
    ) {
      return
    }
    setBusy(true)
    try {
      let result
      if (allow) {
        const proof = await verification.requestVerification({
          scope: 'desktop.authorize',
        })
        if (
          !proof?.proof_token ||
          signal.aborted ||
          Date.now() >= details.expires_at * 1000
        ) {
          return
        }
        result = await approve(props.code, proof.proof_token, signal)
      } else result = await deny(props.code, signal)
      if (!signal.aborted) setDetails({ ...details, status: result.status })
    } catch (err) {
      if (!signal.aborted) setError(getServerErrorMessage(err))
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }
  if (error) {
    return (
      <ErrorState
        title={error}
        action={<Button onClick={props.onReset}>{t('Enter code')}</Button>}
      />
    )
  }
  if (!details) return <LoadingState />
  if (details.status !== 'pending') {
    const messages = {
      approved: t(
        'Authorized. Close this window and return to the desktop app.'
      ),
      denied: t('Desktop access denied'),
      expired: t('This desktop authorization code is invalid or expired'),
      consumed: t('The desktop authorization was already completed'),
    }
    return (
      <div role='status' className='space-y-3'>
        <p>{messages[details.status]}</p>
        {details.status === 'expired' && (
          <Button onClick={props.onReset}>{t('Enter code')}</Button>
        )}
      </div>
    )
  }
  return (
    <>
      <p>
        {t(
          'The desktop app wants to sign in. Only authorize a device you have with you, and check that the codes match.'
        )}
      </p>
      <p className='text-center font-mono text-2xl font-semibold tracking-widest'>
        {props.code}
      </p>
      <dl className='cg-ticket'>
        {[
          [t('Device name'), details.device_name || t('Unknown device')],
          ['IP', details.ip],
          [t('Created At'), formatTimestampToDate(details.created_at)],
          [t('Expires at'), formatTimestampToDate(details.expires_at)],
        ].map(([key, value]) => (
          <div className='cg-tk-row' key={key}>
            <dt className='k'>{key}</dt>
            <dd dir='auto' className='v'>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className='flex justify-end gap-2'>
        <Button
          variant='outline'
          disabled={busy}
          onClick={() => void decide(false)}
        >
          {t('Deny')}
        </Button>
        <Button
          className='cg-btn-ink'
          disabled={busy}
          onClick={() => void decide(true)}
        >
          {t('Authorize')}
        </Button>
      </div>
      <SecureVerificationDialog {...verification.dialogProps} />
    </>
  )
}
