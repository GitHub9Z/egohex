export type AgentSource = 'WORKBUDDY' | 'DOUBAO' | 'CLAUDE_CODE' | 'CHATGPT' | 'CURSOR'

export const AGENT_BRANDS: Record<AgentSource, { label: string; icon: string }> = {
  WORKBUDDY: { label: 'WorkBuddy', icon: '' },
  DOUBAO: { label: '豆包工作', icon: '/icons/doubao.svg' },
  CLAUDE_CODE: { label: 'Claude Code', icon: '/icons/claude-code.svg' },
  CHATGPT: { label: 'Codex', icon: '/icons/openai.svg' },
  CURSOR: { label: 'Grok Build', icon: '/icons/cursor.svg' },
}

export const AGENT_SOURCES = Object.keys(AGENT_BRANDS) as AgentSource[]

export function isAgentSource(value: string | null | undefined): value is AgentSource {
  return Boolean(value && value in AGENT_BRANDS)
}
