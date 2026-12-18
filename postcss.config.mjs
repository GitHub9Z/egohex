const config = {
  plugins: {
    '@tailwindcss/postcss': {},
    // 触屏禁用悬停态，避免第一次点击只触发 :hover
    './scripts/postcss-hover-fine-only.cjs': true,
  },
}

export default config
