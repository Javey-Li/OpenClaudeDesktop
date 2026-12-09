# 从源码打一个能装进 /Applications 的包

目标：从 `new-2.42304.0/app` 打出一个可以放进 `/Applications` 的 `OpenClaude Desktop.app`，产物只放 `new-2.42304.0/releases/`，不覆盖现有安装。

## 一句话

标准路径是 `npm run package`，一条命令。`scripts/prepare-package-assets.mjs` 会从本机 2.x 版本库自动补 `reference/` 链接，生成 `public/assets` 缺的 CSS、字体和 spark，补 `public/reference` 的 lottie 文件、`build/icon.icns`、Cowork 磁盘和本地 Electron zip；不再跑 `prepare:ui`，所以不需要 `vendor/deepseek-harness`。`vite build` 之后 `scripts/rewrite-dist-assets.mjs` 会把 public CSS 里的根绝对 `/assets` 改相对路径。

## 资源从哪来

| 资源 | 从哪来 | 说明 |
|---|---|---|
| `reference/current-2.2553.1/` | 本机版本库 `~/Projects/Eunoia/.local/versions/claude-2.2553.1` | `prepare-package-assets.mjs` 自动建链接；生成 CSS/字体和 spark |
| `reference/installed-2.42304.0-20261017/` | 同上 `claude-2.42304.0` | 设计系统、字体、图标映射 |
| `reference/installed-2.31226.0-20261012/` | 同上 `claude-2.31226.0`，加已安装 App 的 smol-bin | `prepare-cowork-resource.mjs` 从这里取 `runtime-resources/smol-bin.arm64.img` |
| `build/icon.icns` | 已安装 OpenClaude Desktop 的 `Contents/Resources/electron.icns` | `electron-packager --icon` 用 |
| `build/cowork/smol-bin.arm64.img` | 已安装 OpenClaude Desktop 的 `Contents/Resources/smol-bin.arm64.img`，或上面的 2.31226.0 快照 | `--extra-resource` 用 |
| `harness/node_modules` | `cd harness && npm install` | `bundle-harness.mjs` 需要；缺它会报 “Run npm install in harness/ first” |

注意：本机 `/Applications/Claude.app` 现在是 6.28899.6，和仓库 pin 的 2.x 快照不一致；直接对它跑 `extract.py` 会得到 6.x 快照，不能替代 `current-2.2553.1` / `installed-2.42304.0-20261017`。要标准打包，需要找回对应的 2.x Claude.app。

## 标准步骤

```sh
cd new-2.42304.0/app
npm install
cd ../harness && npm install && cd ../app

# 一条命令：补资源 → vite build → 改相对资源路径 → 打包 → 签名
npm run package
```

成功后会得到：

`new-2.42304.0/releases/OpenClaude Desktop-darwin-arm64/OpenClaude Desktop.app`

`npm run package` 依次做：`prepare-package-assets` → `vite build` → `rewrite-dist-assets` → `prepare-cowork-resource` → `electron-packager`（本地 zip）→ `bundle-harness` → `sign-local`。

版本库不在默认位置时，用 `CLAUDE_VERSIONS_DIR` 指过去；脚本找不到 2.x 版本会直接报错，不会拿 6.x 冒充。

## 手动回退（只在 npm run package 坏掉时用）

如果 `public/assets` 已经存在（例如从主 checkout 的生成产物复制），可以跳过 `prepare:ui`：

```sh
cd new-2.42304.0/app
npx vite build

mkdir -p build/cowork
cp "/Applications/OpenClaude Desktop.app/Contents/Resources/electron.icns" build/icon.icns
cp "/Applications/OpenClaude Desktop.app/Contents/Resources/smol-bin.arm64.img" build/cowork/smol-bin.arm64.img

./node_modules/.bin/electron-packager . 'OpenClaude Desktop' \
  --platform=darwin --arch=arm64 --app-bundle-id=local.code-desktop \
  --icon=build/icon.icns --out=../releases --overwrite --prune=false \
  --ignore='^/src/(?!(workflow-progress-model|bridge-text-model|deliverable-records|agent-tool-titles|thread-history-model|turn-error-model|router-board-model|board-view-model|board-stuck-model|board-telemetry-model|board-text-model|board-agent-model|board-work-item-model|board-morning-brief|router-projects|board-notes-model)\.mjs$)' \
  --ignore='^/(tests|scripts|public|build|vite.config.js|index.html|package-lock.json)' \
  --ignore='^/node_modules/(?!node-pty(/|$))' \
  --ignore='^/node_modules/node-pty/(?!(package\.json|LICENSE|lib|prebuilds)(/|$))' \
  --ignore='^/node_modules/node-pty/prebuilds/(?!darwin-arm64(/|$))' \
  --ignore='^/node_modules/node-pty/lib/.*\.(test\.js|map)$' \
  --extra-resource=build/cowork/smol-bin.arm64.img \
  --asar.unpackDir=node_modules/node-pty/prebuilds

node scripts/bundle-harness.mjs
node scripts/sign-local.mjs
```

上面的 ignore 列表和 `package.json` 的 `package` 脚本一致；`router-projects` 和 `board-notes-model` 是总看板主进程模块，漏了它打包后的总看板会缺项目归类或留言。

`harness/node_modules` 在开发 checkout 里常常是指向另一个 checkout 的软链。`bundle-harness.mjs` 会在复制前解开顶层软链（内部相对软链保留）；如果拿旧版本脚本直接复制，包里会留下绝对软链，`codesign --verify --deep --strict` 报 `invalid destination for symbolic link in bundle`。不用手动 `ln -s`。

## 验证

```sh
APP="new-2.42304.0/releases/OpenClaude Desktop-darwin-arm64/OpenClaude Desktop.app"
codesign --verify --deep --strict "$APP"
open "$APP"
```

- 启动后先看版本和 `dist/build-info.json` 里的 `version` / `sourceSha256`。
- 用临时 profile 启动，避免动主人现有数据：`CODE_DESKTOP_DATA=/tmp/openclaude-package-check open "$APP"`。
- 至少走一遍：首页、总看板、设置里的明暗主题。

## 装进 /Applications

不要直接覆盖旧包。建议：

1. 退出正在运行的 OpenClaude Desktop。
2. 把旧包移到废纸篓，或改名成 `OpenClaude Desktop-旧-<日期>.app`。
3. 把 `releases/` 里的新包复制到 `/Applications/`。
4. 打开确认版本和总看板。

替换 `/Applications` 里的包要主人点头；这条线只产出 `releases/` 里的包，不替主人换。

## 已知失败

- `npm run package` 需要本机有 2.x 版本库；默认找 `~/Projects/Eunoia/.local/versions`，不在那里就设 `CLAUDE_VERSIONS_DIR`。找不到会直接报缺哪个版本。
- 本机 `/Applications/Claude.app` 是 6.28899.6，和 2.x pins 不匹配，不能拿它冒充。
- `public/assets/v1` 如果从只读版本库链过来，脚本第一次会复制成真实目录并补 `claude-spark.svg`；这是为了让设置里的助手图标不破。
- packager 会警告 `Could not find icon "build/icon.icns" with extension ".icon"`；这是它在找 Icon Composer 的 `.icon` 格式，不是 `.icns` 失败。产物里的 `electron.icns` 大小与 `build/icon.icns` 相同即可。
