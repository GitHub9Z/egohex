/** 人脉球与其骨架屏共用的几何参数，保证加载前后尺寸一致 */
export const SPHERE_RADIUS = 150
export const SPHERE_AVATAR_SIZE = 46
export const SPHERE_PERSPECTIVE = 1000
/**
 * Design canvas so tiles stay inside the stage. 轮廓处的头像 z≈0，几乎没有透视放大且已淡出，
 * 只需给半个头像加少量余量；按正面透视放大留边会让整球无谓地缩小约 30%。
 */
export const SPHERE_DESIGN_SPAN = (SPHERE_RADIUS * 2 + SPHERE_AVATAR_SIZE) * 1.08
/** z 从 0 跨过赤道时的淡入淡出宽度 */
export const SPHERE_HEMISPHERE_FADE = 28
/** 舞台大于设计画布时允许放大，避免大屏上球体显得过小 */
const MAX_FIT_SCALE = 1.25

export function sphereFitScale(stageSize: number): number {
  return Math.min(MAX_FIT_SCALE, stageSize / SPHERE_DESIGN_SPAN)
}

/** SSR 与客户端浮点格式化不一致会触发 hydration mismatch，内联样式统一取两位小数 */
export function round2(n: number): number {
  return Math.round(n * 100) / 100
}
