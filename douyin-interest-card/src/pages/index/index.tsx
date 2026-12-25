import { View, Text, Image } from '@tarojs/components'
import { useState } from 'react'
import { CustomNavSpace } from '@/components/custom-nav-space'

const HERO_URL =
  'https://lf-aihub.douyinpic.com/obj/developer/card_7722839098062523136_ext/imagex-q75/6ba7e30a66c0.png'

const MAX_BOOSTS = 5
const PACKS = ['星尘', '星辉', '传说', '至尊', '限定']
const STEPS = [
  { index: '01', title: '点击喷气', desc: '连点加速，带小龙穿过霓虹云海。' },
  { index: '02', title: '穿过障碍', desc: '左右躲闪、穿过撤离门，带走宝物。' },
  { index: '03', title: '开出套装', desc: '每飞一段就有卡包，收集你的专属外观。' },
]

export default function Index() {
  const [boosts, setBoosts] = useState(0)
  const done = boosts >= MAX_BOOSTS
  const progress = Math.round((boosts / MAX_BOOSTS) * 100)

  const handleBoost = () => {
    setBoosts((value) => (value >= MAX_BOOSTS ? 0 : value + 1))
  }

  return (
    <View className="min-h-screen bg-slate-950 text-slate-50">
      <CustomNavSpace />

      <View className="relative overflow-hidden bg-indigo-950 px-6 pb-10 pt-6">
        <View className="absolute -left-16 -top-20 h-48 w-48 rounded-full bg-fuchsia-500/20" />
        <View className="absolute -right-16 top-24 h-40 w-40 rounded-full bg-cyan-400/15" />
        <View className="relative flex flex-col items-center text-center">
          <View className="mb-4 rounded-full border border-amber-300/40 bg-slate-950/50 px-3 py-1">
            <Text className="block text-xs font-semibold text-amber-300">像素飞行 · 1.9.0</Text>
          </View>
          <Text className="block text-5xl font-black leading-tight text-amber-300">小喷友</Text>
          <Text className="mt-3 block max-w-xs text-base leading-7 text-indigo-100">
            点一下，起飞。带小龙穿过霓虹云海，开出你的专属套装。
          </Text>
          <Image src={HERO_URL} mode="aspectFit" className="mt-4 h-64 w-full" />
        </View>
      </View>

      <View className="mx-5 -mt-5 rounded-3xl border border-amber-300/25 bg-slate-900/95 p-5 shadow-xl">
        <View className="flex items-center justify-between">
          <Text className="block text-xl font-bold text-amber-300">点击喷气试玩</Text>
          <Text className="block text-sm font-semibold text-cyan-300">{done ? '已飞 500m' : `${boosts * 100} m`}</Text>
        </View>
        <Text className="mt-2 block text-sm leading-6 text-slate-300">
          {done ? '飞行完成，再来一局？' : '连点 5 次，让小龙冲上云霄。'}
        </Text>
        <View className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/10">
          <View className="h-3 rounded-full bg-cyan-300" style={{ width: `${progress}%` }} />
        </View>
        <View
          className="mt-4 flex h-12 w-full flex-row items-center justify-center rounded-full bg-amber-300"
          onClick={handleBoost}
        >
          <Text className="block text-base font-bold text-slate-950">{done ? '再飞一次' : '点击喷气'}</Text>
        </View>
        <Text className="mt-2 block text-center text-xs text-slate-400">纯点击玩法，无需长按或拖动</Text>
      </View>

      <View className="px-6 pb-12 pt-10">
        <Text className="block text-2xl font-bold text-amber-300">三步开飞</Text>
        <View className="mt-5 flex flex-col gap-3">
          {STEPS.map((step) => (
            <View key={step.index} className="flex flex-row items-start rounded-2xl border border-white/10 bg-indigo-950/70 p-4">
              <Text className="mr-4 block text-2xl font-black text-cyan-300">{step.index}</Text>
              <View className="flex flex-1 flex-col">
                <Text className="block text-base font-semibold text-slate-50">{step.title}</Text>
                <Text className="mt-1 block text-sm leading-6 text-slate-300">{step.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        <Text className="mt-10 block text-2xl font-bold text-amber-300">五种卡包</Text>
        <Text className="mt-2 block text-sm leading-6 text-slate-300">
          每次飞行都有机会开出不同品质的外观，越往后越稀有的金色与红色卡牌等你收集。
        </Text>
        <View className="mt-4 flex flex-row flex-wrap gap-2">
          {PACKS.map((pack) => (
            <View key={pack} className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-2">
              <Text className="block text-sm font-semibold text-cyan-200">{pack}</Text>
            </View>
          ))}
        </View>

        <View className="mt-10 rounded-2xl border border-amber-300/20 bg-slate-900 p-5">
          <Text className="block text-lg font-bold text-slate-50">准备好起飞了吗？</Text>
          <Text className="mt-2 block text-sm leading-6 text-slate-300">
            回到抖音信息流，点击「小喷友」兴趣卡就能开始。每一次喷气，都会离你的专属套装更近一步。
          </Text>
        </View>
      </View>
    </View>
  )
}
