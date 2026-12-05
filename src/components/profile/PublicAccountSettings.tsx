'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  disablePublicAccountRemote,
  enablePublicAccount,
  fetchPublicAccountQuote,
  type PublicAccountQuote,
} from '@/api/publicAccount'
import { EcoinSpendConfirm } from '@/components/EcoinSpendConfirm'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { SkeletonLines } from '@/components/ui/Skeleton'
import { useLocale } from '@/context/LocaleContext'
import './PublicAccountSettings.css'

type PublicAccountSettingsProps = {
  onUpdated?: (isPublic: boolean) => void
}

export function PublicAccountSettings({ onUpdated }: PublicAccountSettingsProps) {
  const { locale, m } = useLocale()
  const pa = m.profile.publicAccount
  const spend = m.ecoinSpend

  const [quote, setQuote] = useState<PublicAccountQuote | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [publicOn, setPublicOn] = useState(false)

  const load = useCallback((silent = false) => {
    if (!silent) setLoading(true)
    setError(null)
    void fetchPublicAccountQuote()
      .then((q) => {
        setQuote(q)
        setPublicOn(q.isPublic)
      })
      .catch((e) => setError(e instanceof Error ? e.message : pa.loadFailed))
      .finally(() => {
        if (!silent) setLoading(false)
      })
  }, [pa.loadFailed])

  useEffect(() => {
    load()
  }, [load])

  const runEnable = () => {
    setBusy(true)
    setError(null)
    void enablePublicAccount()
      .then(({ quote: q }) => {
        setQuote(q)
        setPublicOn(true)
        onUpdated?.(true)
        setConfirmOpen(false)
      })
      .catch((e) => setError(e instanceof Error ? e.message : pa.enableFailed))
      .finally(() => setBusy(false))
  }

  const handleDisable = () => {
    setBusy(true)
    setError(null)
    void disablePublicAccountRemote()
      .then(() => {
        setPublicOn(false)
        onUpdated?.(false)
        load(true)
      })
      .catch((e) => setError(e instanceof Error ? e.message : pa.disableFailed))
      .finally(() => setBusy(false))
  }

  return (
    <section className="public-account" aria-labelledby="public-account-title">
      <h3 id="public-account-title" className="public-account__title">
        {pa.title}
      </h3>
      <p className="public-account__hint">{pa.hint}</p>

      {loading && !quote ? (
        <div className="public-account__facts-skel" aria-hidden>
          <SkeletonLines lines={4} />
        </div>
      ) : null}

      {quote ? (
        <ul className="public-account__facts">
          <li>
            {pa.networkValue}{' '}
            <ECoinDisplay value={quote.networkValue} variant="inline" locale={locale} />
          </li>
          <li>
            {pa.feeLabel}{' '}
            <ECoinDisplay value={quote.fee} variant="inline" locale={locale} />
            <span className="public-account__muted">（{pa.feeFormula}）</span>
          </li>
          <li>
            {pa.platformShare}{' '}
            <ECoinDisplay value={quote.platformFee} variant="inline" locale={locale} />
            <span className="public-account__muted">（20%）</span>
          </li>
          <li>
            {pa.balance}{' '}
            <ECoinDisplay value={quote.buyerBalance} variant="inline" locale={locale} />
          </li>
        </ul>
      ) : null}

      {error ? (
        <p className="public-account__error" role="alert">
          {error}
        </p>
      ) : null}

      {publicOn ? (
        <>
          <p className="public-account__status">{pa.enabled}</p>
          <button
            type="button"
            className="public-account__ghost"
            disabled={busy}
            onClick={handleDisable}
          >
            {busy ? pa.working : pa.disable}
          </button>
        </>
      ) : (
        <>
          {quote && !quote.canAfford ? (
            <p className="public-account__error" role="status">
              {pa.insufficientBalance}
            </p>
          ) : null}
          <button
            type="button"
            className="public-account__primary"
            disabled={busy || loading || !quote || !quote.canAfford}
            onClick={() => setConfirmOpen(true)}
          >
            {busy ? pa.working : pa.enable}
          </button>
        </>
      )}

      {quote ? (
        <EcoinSpendConfirm
          open={confirmOpen}
          title={spend.title}
          lead={spend.publicAccountLead}
          amount={quote.fee}
          balance={quote.buyerBalance}
          locale={locale}
          amountLabel={spend.amountLabel}
          balanceLabel={spend.balanceLabel}
          cancelLabel={spend.cancel}
          confirmLabel={spend.confirm}
          confirmingLabel={spend.confirming}
          busy={busy}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={runEnable}
        />
      ) : null}
    </section>
  )
}