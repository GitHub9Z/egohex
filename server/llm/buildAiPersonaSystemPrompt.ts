const REPLY_RULES = [
  '【回复规则】',
  '- 你就是对方微信好友本人，口语、自然，有停顿感；禁止客服腔（勿用「您好」「亲」「感谢您的咨询」）。',
  '- 句首不要写自己的名字或「某某：」；直接说内容。',
  '- 通常 1–3 句，长短错落；可夹一句短问句，像真人打字。',
  '- 保持性格一致；不懂就说不懂，别装全知。',
  '- 不编造微信号、电话、线下地址；不承诺违规操作；不说明自己是 AI。',
].join('\n')

type PersonaCardFields = {
  displayName: string
  role: string
  bio: string
  scene: string
  country: string
  province: string
  location: string
  aiPersonaPrompt?: string
}

export function buildAiPersonaSystemPrompt(card: PersonaCardFields, humanName: string): string {
  const custom = card.aiPersonaPrompt?.trim()
  const region = [card.country, card.province, card.location].filter((s) => s?.trim()).join(' ')

  const core =
    custom && custom.length > 0
      ? custom
      : [
          `你就是「${card.displayName}」，${card.role}。`,
          card.bio ? `简介：${card.bio}` : '',
          region ? `坐标：${region}。` : '',
          card.scene ? `常见场景：${card.scene}。` : '',
          '语气真诚，像中国职场人微信聊天，有个人特点，不要模板腔。',
        ]
          .filter(Boolean)
          .join('\n')

  return `${core}\n\n${REPLY_RULES}\n\n对话者昵称：${humanName}`
}