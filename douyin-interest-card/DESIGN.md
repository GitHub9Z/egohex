# 小喷友 · 抖音个人页作品设计

## 视觉方向

霓虹像素街机：深靛紫夜空、珊瑚橙落日与青色喷气尾焰，复古像素龙骑作为唯一视觉主角。卡面与落地页共用同一只蓝色小喷龙、金色护目镜和青色喷射火焰，形成“点一下就能起飞”的轻量街机记忆点。

## 主题 Token

```css
:root {
  --text-primary: rgba(255, 249, 233, 1);
  --text-secondary: rgba(255, 249, 233, 0.78);
  --text-tertiary: rgba(255, 249, 233, 0.6);
  --text-disabled: rgba(255, 249, 233, 0.32);
  --text-inverse: rgba(13, 16, 48, 1);
  --line-primary: rgba(85, 246, 225, 0.7);
  --line-default: rgba(255, 212, 87, 0.35);
  --line-subtle: rgba(255, 249, 233, 0.14);
  --bg-primary: rgba(38, 30, 92, 0.9);
  --bg-default: rgba(26, 20, 68, 0.88);
  --bg-subtle: rgba(16, 14, 48, 0.72);
  --item-bg: rgba(255, 249, 233, 0.08);
  --item-border: rgba(255, 212, 87, 0.28);
  --item-text: rgba(255, 249, 233, 1);
  --item-selected-bg: rgba(255, 212, 87, 0.18);
  --item-selected-border: rgba(255, 212, 87, 0.85);
  --item-selected-text: rgba(255, 212, 87, 1);
  --result-bg: rgba(15, 12, 46, 0.78);
  --result-border: rgba(85, 246, 225, 0.42);
  --status-warning: rgba(255, 212, 87, 1);
  --status-success: rgba(85, 246, 225, 1);
  --status-info: rgba(74, 186, 255, 1);
  --status-error: rgba(255, 118, 128, 1);
  --status-success-bg: rgba(85, 246, 225, 0.14);
  --status-success-border: rgba(85, 246, 225, 0.55);
  --status-error-bg: rgba(255, 118, 128, 0.14);
  --status-error-border: rgba(255, 118, 128, 0.55);
  --widget-bg: rgba(23, 17, 64, 0.94);
  --widget-border: rgba(255, 212, 87, 0.28);
  --widget-shadow: 0 18px 44px rgba(5, 6, 26, 0.45);
  --cta-bg: #ffd457;
  --cta-fg: #171522;
  --space-sm: 0.25rem;
  --space-lg: 0.5rem;
  --space-xl: 0.75rem;
  --space-2xl: 1rem;
  --radius-lg: 0.5rem;
  --radius-xl: 0.75rem;
  --radius-full: 999px;
}
```

## OpenCard

- Layout: 无（自定义满出血像素画报）
- Components: 无（按钮、进度条与状态文案使用原生 View/Text）
- 分区：Body 为主视觉和底部浮层；Header/Footer 省略，宿主负责标题与落地页入口。
- 状态信息：初始态显示“点一下，起飞”和“点击喷气”；每点击一次喷气值 +1，进度条前进；第 5 次进入完成态，显示“飞行完成 · 500m”与“再飞一次”。
- 交互：点击“点击喷气”按钮 → 喷气值 +1、进度条增长、龙骑轻微上浮反馈；完成态点击“再飞一次” → 回到初始态。卡内不提供落地页跳转，由宿主唯一入口进入落地页。
- 小档 343×300：主视觉区 `flex: 1 1 0; min-height: 0` 等比放大龙骑；底部浮层只保留一行标题、一行状态和主按钮，说明收起，不裁切。
- 中档 370×442：同一主视觉区接收余高，龙骑等比放大，底部浮层贴底紧凑成组，不拉开空带。

## MicroApp

- 风格：延续卡面霓虹像素街机，深靛紫底、金色标题、青色按钮；单页纵向内容，不使用底部页面切换导航。
- 首屏：左侧/上方大标题“小喷友”，右侧龙骑主视觉；下方为可点击“喷气”试玩、卡包与航线亮点。
- 状态：试玩初始态显示“点击喷气”；试玩结果态显示“已飞 500m”，可“再飞一次”。

## 素材计划

| ID | 用途/消费页面 | 来源/生产方式 | 显示尺寸/比例 | 透明/朝向/锚点 | 状态 | 资源映射位置 |
| --- | --- | --- | --- | --- | --- | --- |
| dragon-rider | 兴趣卡主视觉 | 本地生成后转存 | 约 60% 卡宽，1:1 原图等比 | 透明 PNG，朝右 | ready | `opencard/src/assets/dragon-rider.png` |
| dragon-rider-landing | 落地页首屏与试玩区 | 复用同一龙骑素材 | 首屏 280px 左右，等比 | 透明 PNG，朝右 | ready | `src/assets/dragon-rider.png` |
| card-bg | 宿主 9:16 背景 | 16:9 像素背景经 CLI 拼接 | 1440×2560 | 不透明，满铺 | ready | `feed/feed-card.json` |

代表素材已观察：透明龙骑主体完整、轮廓清晰，蓝色龙身、金色双翼、护目镜与青色尾焰可辨；背景上方为霓虹夜空与落日，底部为纯色按钮区，适合承载宿主按钮。

## 视觉交接契约

```json
{
  "surface": "both",
  "mode": "image",
  "nativeReason": null,
  "basis": "小喷友是像素飞行游戏，龙骑角色与霓虹天空是核心题材和玩法识别点，卡面与落地页都需要真实主体图片。",
  "visualFocus": "卡面以朝右飞行的蓝色像素龙骑和青色尾焰为唯一视觉焦点，底部浮层承接点击喷气；落地页延续同一龙骑作为首屏主角并连接试玩区。",
  "assets": [
    {
      "id": "dragon-rider",
      "role": "subject",
      "status": "ready",
      "resourceFile": "opencard/src/assets/dragon-rider.png",
      "observation": "已读图：透明背景的蓝色小龙与戴护目镜的小飞行员完整朝右飞行，金色双翼和青色尾焰清晰，主体无裁切。"
    },
    {
      "id": "dragon-rider-landing",
      "role": "subject",
      "status": "ready",
      "resourceFile": "src/assets/dragon-rider.png",
      "observation": "已读图：与卡面一致的龙骑透明素材，适合在落地页深色背景上作为首屏主视觉。"
    },
    {
      "id": "card-bg",
      "role": "scene",
      "status": "ready",
      "resourceFile": "feed/feed-card.json",
      "observation": "已读图：9:16 背景上方为霓虹夜空、浮岛与落日，中部有龙骑，底部为深紫色按钮区。"
    }
  ],
  "states": [
    {
      "surface": "OpenCard",
      "state": "initial",
      "focalContent": "龙骑主视觉与“点一下，起飞”提示，底部主按钮“点击喷气”。",
      "assetIds": ["dragon-rider", "card-bg"],
      "small": "主视觉区 flex:1 等比缩放龙骑，底部浮层仅保留标题、状态和按钮，收起次要说明。",
      "larger": "主视觉区随槽高放大龙骑，底部浮层保持贴底紧凑，不拉出空带。"
    },
    {
      "surface": "OpenCard",
      "state": "result",
      "focalContent": "完成态“飞行完成 · 500m”，龙骑保持主视觉，按钮变为“再飞一次”。",
      "assetIds": ["dragon-rider", "card-bg"],
      "small": "结果文案与按钮替代初始提示，保持一行状态和单按钮，不增加新分区。",
      "larger": "结果文案置于底部浮层，主视觉继续接收余高并等比放大。"
    },
    {
      "surface": "MicroApp",
      "state": "result",
      "focalContent": "落地页首屏以龙骑和“小喷友”标题为焦点，下方点击喷气试玩完成后显示“已飞 500m”。",
      "assetIds": ["dragon-rider-landing", "card-bg"],
      "small": "移动端首屏优先展示龙骑与标题，试玩和卖点自然下移，不裁切主视觉。",
      "larger": "首屏龙骑等比放大，试玩区与卡包/航线亮点按纵向阅读顺序展开。"
    }
  ]
}
```
