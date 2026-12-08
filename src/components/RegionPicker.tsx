'use client'

import pca from 'china-division/dist/pca-code.json'
import { useMemo } from 'react'
import './RegionPicker.css'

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
        <select
          value={matchProvince?.code ?? ''}
          onChange={(e) => {
            const next = provinces.find((p) => p.code === e.target.value)
            if (!next) return
            const city = next.children?.[0]
            const area = city?.children?.[0] ?? null
            if (city) emit(next, city, area)
            else onChange(next.name, '')
          }}
        >
          <option value="">请选择</option>
          {provinces.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        城市
        <select
          value={matchCity?.code ?? ''}
          disabled={!matchProvince?.children?.length}
          onChange={(e) => {
            if (!matchProvince) return
            const city = matchProvince.children?.find((c) => c.code === e.target.value)
            if (!city) return
            emit(matchProvince, city, city.children?.[0] ?? null)
          }}
        >
          {(matchProvince?.children ?? []).map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        区县
        <select
          value={matchArea?.code ?? ''}
          disabled={!matchCity?.children?.length}
          onChange={(e) => {
            if (!matchProvince || !matchCity) return
            const area = matchCity.children?.find((a) => a.code === e.target.value) ?? null
            emit(matchProvince, matchCity, area)
          }}
        >
          {(matchCity?.children ?? []).map((a) => (
            <option key={a.code} value={a.code}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
