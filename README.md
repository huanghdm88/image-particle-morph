# Image Particle Morph

一个为网页添加图片粒子飞散与聚合效果的 Codex Skill。它采样原图的颜色和透明度，用 WebGL 绘制柔边高斯散点，让粒子沿风场飞散，再聚回清晰原图。照片、透明 Logo 和 SVG 图形均可作为来源。

## 安装到 Codex

在 macOS 或 Linux 上，使用 Codex 自带的 `skill-installer`。

```sh
python3 "${CODEX_HOME:-$HOME/.codex}/skills/.system/skill-installer/scripts/install-skill-from-github.py" \
  --repo huanghdm88/image-particle-morph \
  --path skills/image-particle-morph \
  --ref v1.0.1
```

装好后，在目标项目的 Codex 对话里调用。

> 用 `$image-particle-morph` 给首页 Logo 添加点击飞散、再次点击聚合的效果。

## 运行演示

在仓库根目录运行以下命令，然后访问 [本地演示](http://127.0.0.1:8000/demo/)。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory skills/image-particle-morph/assets
```

演示可以点击飞散或聚合，也可以用滑块直接查看任一进度。独立的 JavaScript 模块可复制到目标网页，无需安装 npm 依赖。

- [Skill 入口](skills/image-particle-morph/SKILL.md)
- [运行时模块](skills/image-particle-morph/assets/image-particles.mjs)
- [接入指南](skills/image-particle-morph/references/integration.md)

风场和局部捕获时序改编自 Arana。项目采用 [MIT License](LICENSE)。
