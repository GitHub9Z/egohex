/** DiceBear miniavs：彩色背景的默认头像，按 seed 稳定生成 */
const BG = 'b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf,b6e3c8'

export function defaultAvatar(seed: string, size = 256): string {
  return `https://api.dicebear.com/9.x/miniavs/svg?seed=${encodeURIComponent(seed)}&backgroundColor=${BG}&backgroundType=gradientLinear&size=${size}`
}
