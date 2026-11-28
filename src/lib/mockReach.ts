import { MOCK_PEOPLE } from '../data/people'

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 演示用：为每个人生成一度/二度/三度与引荐路径（对齐 egomax ReachResult） */
export function mockReachForPerson(
  personId: string,
  personName: string,
  query: string,
  maxDegree: 1 | 2 | 3,
): { degree: 1 | 2 | 3; pathNames: string[] } {
  const roll = hash(personId + query) % 100
  let degree: 1 | 2 | 3 = 1
  if (maxDegree >= 2 && roll > 42) degree = 2
  if (maxDegree >= 3 && roll > 78) degree = 3

  if (degree === 1) {
    return { degree: 1, pathNames: ['你', personName] }
  }

  const bridge = MOCK_PEOPLE[hash(personId + 'bridge') % MOCK_PEOPLE.length]
  if (degree === 2) {
    return { degree: 2, pathNames: ['你', bridge.name, personName] }
  }

  const bridge2 = MOCK_PEOPLE[(hash(personId + 'b2') + 3) % MOCK_PEOPLE.length]
  return { degree: 3, pathNames: ['你', bridge.name, bridge2.name, personName] }
}

export function degreeLabel(degree: 1 | 2 | 3) {
  if (degree === 1) return '一度人脉'
  if (degree === 2) return '二度人脉'
  return '三度人脉'
}