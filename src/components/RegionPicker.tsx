'use client'

import pca from 'china-division/dist/pca-code.json'
import { useMemo } from 'react'
import './RegionPicker.css'
import { Select } from '@/components/ui/Select'

type RegionNode = { code: string; name: string; children?: RegionNode[] }

const provinces = pca as RegionNode[]

const bare = (s: string) => s.replace(/[省市自治区特别行政区区县]/g, '').trim()

/** 地址字典：省 / 市 / 区三级联动，写入 province + location */
export function RegionPicker({
  province,
  location,
  onChange,
}: {
  province: string
  location: string
  onChange: (province: string, location: string) => void
}) {
  const matchProvince = useMemo(
    () => provinces.find((p) => bare(p.name) === bare(province)) ?? null,
    [province],
  )

  const parts = location.split('·').map((s) => s.trim())
  const matchCity = useMemo(() => {
    if (!matchProvince?.children) return null
    return (
      matchProvince.children.find((c) => bare(c.name) === bare(parts[0] ?? '')) ??
      matchProvince.children[0] ??
      null
    )
  }, [matchProvince, parts])
  const matchArea = useMemo(() => {
    if (!matchCity?.children) return null
    const area = parts[1] ?? parts[0] ?? ''
    return matchCity.children.find((a) => bare(a.name) === bare(area)) ?? matchCity.children[0] ?? null
  }, [matchCity, parts])

  const emit = (nextProvince: RegionNode, nextCity: RegionNode, nextArea: RegionNode | null) => {
    const cityName = bare(nextCity.name) === bare('市辖区') ? '' : nextCity.name
    const location = [cityName, nextArea?.name].filter(Boolean).join(' · ')
    onChange(nextProvince.name, location)
  }

  return (
    <div className="region-picker">
      <label>
        省 / 直辖市
        <Select
          value={matchProvince?.code ?? ''}
          placeholder="请选择"
          options={provinces.map((p) => ({ value: p.code, label: p.name }))}
          onChange={(v) => {
            const next = provinces.find((p) => p.code === v)
            if (!next) return
            const city = next.children?.[0]
            const area = city?.children?.[0] ?? null
            if (city) emit(next, city, area)
            else onChange(next.name, '')
          }}
        />
      </label>

      <label>
        城市
        <Select
          value={matchCity?.code ?? ''}
          disabled={!matchProvince?.children?.length}
          options={(matchProvince?.children ?? []).map((c) => ({ value: c.code, label: c.name }))}
          onChange={(v) => {
            if (!matchProvince) return
            const city = matchProvince.children?.find((c) => c.code === v)
            if (!city) return
            emit(matchProvince, city, city.children?.[0] ?? null)
          }}
        />
      </label>

      <label>
        区县
        <Select
          value={matchArea?.code ?? ''}
          disabled={!matchCity?.children?.length}
          options={(matchCity?.children ?? []).map((a) => ({ value: a.code, label: a.name }))}
          onChange={(v) => {
            if (!matchProvince || !matchCity) return
            const area = matchCity.children?.find((a) => a.code === v) ?? null
            emit(matchProvince, matchCity, area)
          }}
        />
      </label>
    </div>
  )
}
