# 发布与发布后状态切换

本文件只说明流程；执行发布（提交、推送、打 tag、创建 GitHub Release、`npm publish`）必须另行获得明确授权。当前仓库处于 **2.0.0 本地待发布候选**状态，尚未提交、打 tag 或发布；当前文档如实记录该事实。

## 自动门禁如何判定状态

`scripts/check-release-readiness.mjs` 是本地、只读、不联网的检查，不会查询 npm 或 GitHub。它读取 `README.md`、`CHANGELOG.md` 与 `docs/DETAIL.md`，由 `detectReleaseState()` 按以下规则判定：

- **`candidate`（本地待发布候选）**：三份文档都包含 `2.0.0 是本地待发布候选`，且都不包含 `2.0.0 已通过 GitHub Release 与 npm 双渠道发布`。
- **`published`（已发布）**：三份文档都包含 `2.0.0 已通过 GitHub Release 与 npm 双渠道发布`，且都不包含候选标记。
- **`inconsistent`**：混合、缺失或同时包含两种标记。此时 `release-state-consistent`、`readme-release-status`、`changelog-version` 会失败。

`published` 状态在文档中表示 **npm 与 GitHub Release 两个渠道都已成功发布 2.0.0**。门禁离线工作，无法替发布智能体证明渠道确实已发布，因此只能由发布智能体在确认渠道后再切换文档；**不得提前把候选文档改成已发布措辞**。

## 发布前（当前候选状态）

1. 保持 `package.json` / `package-lock.json` 的 `2.0.0` 版本与 `engines.dsh=^0.4.0-alpha.1` 不变；不要提前运行下面的状态切换脚本。
2. 运行 `npm run prepublishOnly`（等价于 `npm run check:release && npm run lint && npm test`）并确认全部通过；`npm run check:release` 应显示 `release-state-consistent — README/CHANGELOG/DETAIL release state: candidate`。`npm publish` 会自动执行 `prepublishOnly`，候选状态下该门禁已可通过。
3. 仅在获得明确发布授权后执行 `npm publish --access public` 发布 2.0.0。
4. 用发布前同一候选工作树生成的 `aixineiar-dsh-usage-quota-2.0.0.tgz`（npm 已发布 tarball 应与它逐字节一致；发布前可用 `npm pack --ignore-scripts` 生成并核对 `.sha256`），按仓库惯例创建并推送 tag `v2.0.0`，创建正式的（非 draft、非 pre-release）GitHub Release `v2.0.0`，附上 `aixineiar-dsh-usage-quota-2.0.0.tgz` 与 `aixineiar-dsh-usage-quota-2.0.0.tgz.sha256`。
5. 在切换文档前确认实际渠道，例如：

   ```sh
   npm view @aixineiar/dsh-usage-quota@2.0.0 version dist-tags.latest dist.integrity dist.tarball --json
   gh release view v2.0.0 --json tagName,isDraft,isPrerelease,url,assets
   ```

   确认 npm `latest` 为 `2.0.0`，GitHub Release 为公开正式版、tag 为 `v2.0.0`，且两个资产都已上传。若 GitHub Release 尚是 draft/pre-release、只有 npm 渠道成功或 tag 不正确，**不要**将文档改成已发布；先完成另一渠道。两套文档状态只描述“两渠道都未发布”和“两渠道都已发布”，不描述单渠道中间态。

## 发布后：切换文档状态

只有上一步两个渠道都成功后，才运行：

```sh
node scripts/mark-release-published.mjs --confirm-published
```

- 未带 `--confirm-published` 时脚本会拒绝修改任何文件。
- 该脚本是离线、纯本地的文档操作，不会发布、推送、打 tag、创建 Release、访问 npm/GitHub，也不会改 `package.json`、`package-lock.json` 或任何构建产物。
- 它只做三件事：把 `README.md` 的 `## 发布状态` 和 `### 安装` 两节替换为已发布版；把 `CHANGELOG.md` 的 `## [2.0.0]` 标题从待发布候选改为发布版并替换顶部说明；把 `docs/DETAIL.md` 末行的发布状态改为已发布。`README.md` 的其余技术章节保持不变。
- 对已经是 `published` 的文档重复执行是幂等的（提示 `already published; no files changed`）；若三份文档状态不一致或找不到预期锚点，脚本报错退出，不写入半改状态。
- 不要用 `npm pack`、`npm publish` 重新打包或替换已发布的 tarball；发布后的文档提交不要移动或重写 tag `v2.0.0` 与 GitHub Release 资产。npm 上 2.0.0 tarball 内嵌的是发布前的候选文档快照，发布后仓库文档才是最新版本。

切换后运行完整门禁：

```sh
npm run check:release
npm run lint
npm test
```

预期 `check:release` 显示 `release-state-consistent — README/CHANGELOG/DETAIL release state: published`、`readme-release-status` 与 `changelog-version` 均通过；`lint`、`test` 也必须全部通过。最后审查 `git diff -- README.md CHANGELOG.md docs/DETAIL.md`，确认只改动了发布状态与安装示例，再按获得授权的范围提交与推送文档更新。

## 若发布未完成

- 如果尚未执行任何发布动作：保持当前候选文档，不要运行状态脚本。
- 如果 npm 已成功但 GitHub Release 尚未完成：先完成正式的 GitHub Release（或由具备授权的发布者补齐）；在此之前不要把文档写成双渠道已发布。
- 不要通过修改 `scripts/check-release-readiness.mjs` 里的常量来“让门禁通过”；状态判断只依据真实文档状态，不提供跳过开关。
