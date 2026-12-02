# 从源码打一个能装进 /Applications 的包

目标：从 `new-2.42304.0/app` 打出一个可以放进 `/Applications` 的 `OpenClaude Desktop.app`，产物只放 `new-2.42304.0/releases/`，不覆盖现有安装。

## 一句话

标准路径是 `npm run package`；它需要三类 gitignore 的资源：`reference/` 快照、`build/icon.icns`、`build/cowork/smol-bin.arm64.img`。这三样不在仓库里，要从安装过的 Claude / OpenClaude 包里取。缺 `reference/` 时 `prepare:ui` 会先停；如果 `dist/` 已经用现有 `public/assets` 构建过，可以走下面的手动打包，跳过 `prepare:ui`。

## 资源从哪来

| 资源 | 从哪来 | 说明 |
|---|---|---|
| `reference/current-2.2553.1/` | `scripts/extract.py --output reference/current-2.2553.1`，对 2.2553.1 版 `/Applications/Claude.app` | `prepare-ui.mjs` 读它的 `ion-dist/assets/v1` |
| `reference/installed-2.42304.0-20261017/` | 同上，对 2.42304.0 版 Claude.app | 设计系统、图标映射 |
| `reference/installed-2.31226.0-20261012/` | 同上，对 2.31226.0 版 Claude.app | `prepare-cowork-resource.mjs` 从这里取 `runtime-resources/smol-bin.arm64.img` |
| `build/icon.icns` | 已安装 OpenClaude Desktop 的 `Contents/Resources/electron.icns` | `electron-packager --icon` 用 |
| `build/cowork/smol-bin.arm64.img` | 已安装 OpenClaude Desktop 的 `Contents/Resources/smol-bin.arm64.img`，或上面的 2.31226.0 快照 | `--extra-resource` 用 |
| `harness/node_modules` | `cd harness && npm install` | `bundle-harness.mjs` 需要；缺它会报 “Run npm install in harness/ first” |

注意：本机 `/Applications/Claude.app` 现在是 6.28899.6，和仓库 pin 的 2.x 快照不一致；直接对它跑 `extract.py` 会得到 6.x 快照，不能替代 `current-2.2553.1` / `installed-2.42304.0-20261017`。要标准打包，需要找回对应的 2.x Claude.app。

## 标准步骤

```sh
cd new-2.42304.0/app
npm install
cd ../harness && npm install && cd ../app

# 1) reference 快照（需要对应版本的 Claude.app）
#    new-2.42304.0/scripts/extract.py 里写死了 /Applications/Claude.app
python3 ../scripts/extract.py --output ../reference/current-2.2553.1
python3 ../scripts/extract.py --output ../reference/installed-2.42304.0-20261017
python3 ../scripts/extract.py --output ../reference/installed-2.31226.0-20261012

# 2) icon 和 Cowork 磁盘
mkdir -p build/cowork
cp "/Applications/OpenClaude Desktop.app/Contents/Resources/electron.icns" build/icon.icns
cp "/Applications/OpenClaude Desktop.app/Contents/Resources/smol-bin.arm64.img" build/cowork/smol-bin.arm64.img

# 3) 打包（产物在 new-2.42304.0/releases/）
npm run package
```

成功后会得到：

`new-2.42304.0/releases/OpenClaude Desktop-darwin-arm64/OpenClaude Desktop.app`

`npm run package` 依次做：`prepare:ui` → `vite build` → `prepare-cowork-resource` → `electron-packager` → `bundle-harness` → `sign-local`。

## 手动步骤（reference 缺失，但 dist 已构建）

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
  --ignore='^/src/(?!(workflow-progress-model|bridge-text-model|deliverable-records|agent-tool-titles|thread-history-model|turn-error-model|router-board-model|board-view-model|board-stuck-model|board-telemetry-model|board-text-model|board-agent-model|board-work-item-model|board-morning-brief|router-projects)\.mjs$)' \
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

上面的 ignore 列表和 `package.json` 的 `package` 脚本一致；`router-projects` 是这次新加的 board 模块，已经在白名单里，漏了它打包后的总看板会缺项目归类。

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

- 本机缺 `reference/current-2.2553.1` 和 `reference/installed-2.42304.0-20261017`，`npm run package` 会在 `prepare:ui` 读这些文件时 `ENOENT`；不是代码错误，是资源没就位。
- 本机 Claude.app 是 6.28899.6，和 2.x pins 不匹配，不能拿它冒充。
- packager 会警告 `Could not find icon "build/icon.icns" with extension ".icon"`；这是它在找 Icon Composer 的 `.icon` 格式，不是 `.icns` 失败。产物里的 `electron.icns` 大小与 `build/icon.icns` 相同即可。
