import { useState } from "react";
import { View, Text, Image } from "@tarojs/components";
import "./index.css";

const HERO_URL =
  "https://lf-aihub.douyinpic.com/obj/developer/card_7722839098062523136_ext/imagex-q75/6ba7e30a66c0.png";

const MAX_BOOSTS = 5;

export default function IndexPage() {
  const [boosts, setBoosts] = useState(0);
  const done = boosts >= MAX_BOOSTS;

  const handleBoost = () => {
    setBoosts((value) => (value >= MAX_BOOSTS ? 0 : value + 1));
  };

  const title = done ? "飞行完成" : "点一下，起飞";
  const subtitle = done
    ? "已飞 500m，再来一局？"
    : boosts > 0
      ? `喷气 ×${boosts} · 再点一下加速`
      : "连点 5 次，带小龙冲上云霄";
  const buttonText = done ? "再飞一次" : "点击喷气";
  const progressText = `${boosts} / ${MAX_BOOSTS}`;
  const heroClass = `hero-image${boosts > 0 && !done ? " hero-image-boost" : ""}${done ? " hero-image-done" : ""}`;
  const progressClass = `progress-fill progress-${boosts}`;

  return (
    <View className="widget-root">
      <View
        className="widget-body card-body"
        __lynx_timing_flag="__lynx_timing_actual_fmp"
      >
        <View className="card-sky">
          <View className="card-glow card-glow-left" />
          <View className="card-glow card-glow-right" />
          <View className="card-stars">
            <View className="star star-a" />
            <View className="star star-b" />
            <View className="star star-c" />
            <View className="star star-d" />
          </View>
          <View className="card-topline">
            <View className="card-badge">
              <Text className="card-badge-text">像素飞行</Text>
            </View>
            <Text className="card-distance">{done ? "500 m" : `${boosts * 100} m`}</Text>
          </View>
          <Image className={heroClass} src={HERO_URL} mode="aspectFit" />
        </View>

        <View className="card-overlay">
          <View className="card-copy">
            <Text className="card-title">{title}</Text>
            <Text className="card-subtitle">{subtitle}</Text>
          </View>
          <View className="card-progress">
            <View className="progress-track">
              <View className={progressClass} />
            </View>
            <Text className="progress-text">{progressText}</Text>
          </View>
          <View
            className={done ? "card-action card-action-reset" : "card-action"}
            onClick={handleBoost}
          >
            <Text className="card-action-text">{buttonText}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
