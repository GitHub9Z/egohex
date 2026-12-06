'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  fetchPurchaseQuote,
  purchaseNetworkAccess,
  type PurchaseQuote,
} from '@/api/networkPurchase'
import { canOfferNetworkPurchase, resolveRelationPathNames } from '@/lib/networkPurchaseUi'
import type { Person } from '@/types/person'

export function useNetworkPurchase(
  person: Person | null,
  buyerId: string | undefined,
  onSuccess?: () => void,
) {
  const eligible = Boolean(person && buyerId && canOfferNetworkPurchase(person, buyerId))

  const [quote, setQuote] = useState<PurchaseQuote | null>(null)
  const [loading, setLoading] = useState(false)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [completed, setCompleted] = useState(false)

  useEffect(() => {
    setQuote(null)
    setError(null)
    setCompleted(false)
  }, [person?.id, buyerId])

  useEffect(() => {
    if (!eligible || !person || !buyerId) return

    let active = true
    setLoading(true)
    void fetchPurchaseQuote(person.id)
      .then((q) => {
        if (active) setQuote(q)
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : '加载失败')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [eligible, person?.id, buyerId])

  const pay = useCallback(async () => {
    if (!person || !quote) return
    setPaying(true)
    setError(null)
    try {
      const result = await purchaseNetworkAccess(person.id)
      setQuote(result.quote)
      setCompleted(true)
      onSuccess?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : '解锁失败')
    } finally {
      setPaying(false)
    }
  }, [person, quote, onSuccess])

  const quotePathNames = completed && quote ? quote.pathNames : quote?.pathNames
  const pathNames = person ? resolveRelationPathNames(person, quotePathNames) : quotePathNames

  return {
    eligible,
    quote,
    loading,
    paying,
    error,
    completed,
    pathNames,
    pay,
  }
}