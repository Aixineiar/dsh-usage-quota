# Changelog

本文件记录面向用户的变更；版本号遵循语义化版本，格式参考 Keep a Changelog。

## [2.0.0] - 2026-12-24（本地待发布候选）

> 2.0.0 是本地待发布候选：未提交、未打 tag、未创建 GitHub Release，也未执行 npm publish。上一版 1.1.3 仍是 GitHub Release 与 npm 的最新已发布版本（npm 1.1.2 已弃用）。

### 破坏性变更

- **最低宿主提升到 DSH `^0.4.0-alpha.1`**：`engines.dsh` 由 `^0.3.0-rc.1` 改为 `^0.4.0-alpha.1`，符合当前运行版本且不再声明支持 0.3.x；仍使用 DSH 0.3.x 的用户保留已发布的 1.1.3。
- **迁移 Cordis 关联服务键**：按安装的升级指南 `v0.4.0-alpha.1/cordis-associate-colon`，`lib/http.js` 中用于请求准入的 `ctx.inject()` 依赖键从 `connection.authentication` 改为 `connection:authentication`；`connection.admit()` 与 `ctx.connection` 属性访问保持不变。运行时对旧 `.` 写法的兼容层仍存在，但本插件不再依赖它。

### 适配核对

- 安装的 DSH 0.4.0-alpha.1 中，`sessionProjections.register/onEventChanged/getProjections`、`sessionQuery.listSessions/observeSession`（`projectionMode`、`data`、`Symbol.dispose` lease）、`workspaceRegistry.archivedSessionIds`、`llm.listProviders/listModels/listConfigurableProviders`、`webServer.register` 路由形状，以及 Client slots `sidebar.footer.action`、`conversation.input.dock`、`main` 和 `locale` / `layout.selectPanel` / `sessions.refreshProjections` / `modelDirectories.directoryFor` 接口均仍存在，调用形状未变。
- 投影消费的事件字段（`request/header`、`assistant/message`、`assistant/attempt`、`llm/retry-started`、`session/title`）与私有投影缓存布局（`record.rows.usageQuotaByModel.val`）仍与实现一致；私有缓存布局仍是未来升级风险。升级指南中其他 v0.3.0-rc.1 → v0.4.0-alpha.1 条目均未命中本插件的表面。
- `test/http.test.mjs` 断言改为 `connection:authentication`；发布门禁、README 与插件详情更新为 2.0.0 待发布候选，保留 1.1.3 的已发布记录与 npm 1.1.2 弃用说明。
- 发布门禁现在读取 README/CHANGELOG/DETAIL 的同一发布状态，接受“本地待发布候选”和“已发布”两套自洽文档并拒绝混合状态；新增离线文档切换脚本 `scripts/mark-release-published.mjs --confirm-published` 与步骤说明 [docs/RELEASING.md](docs/RELEASING.md)，发布后仅更新状态文案即可让 `check:release`、`lint`、`test` 继续通过。

### 验证

- 仓库检查：`npm test`（先运行 `build:check`）、`npm run lint`、`npm run check:release`；结果见交付报告。
- 隔离宿主：在临时 `DSH_HOME` 与临时 profile 中用安装的 DSH 0.4.0-alpha.1 加载 2.0.0，`GET /api/usage-quota/snapshot` 返回 200，`PUT/GET /api/usage-quota/prices` 成功写入并读回临时存储；同一隔离环境中的 1.1.3 被 `incompatible-version` 拒绝。真实浏览器端到端未执行。

## [1.1.3] - 2026-12-18（GitHub Release 与 npm 1.1.3 均已发布；npm 1.1.2 已弃用）

> 1.1.3 已通过正式 GitHub Release（tag `v1.1.3`，资产为 `aixineiar-dsh-usage-quota-1.1.3.tgz` 与同名 `.sha256`）**和 npm**（`@aixineiar/dsh-usage-quota@1.1.3`，`dist-tags.latest`）发布；两个渠道的 tarball 逐字节一致（362,037 字节，SHA-256 `35a241cfe28a90ed5a7ae368ffcd203bf41e0eacac074341dd1366368fef09ec`）。npm 上的 `1.1.2` 已弃用：`旧版存在快照历史裁剪与客户端 ID 不匹配问题，请升级到 1.1.3`。
>
> **不可变说明**：npm 上 1.1.3 tarball 内嵌的 README/CHANGELOG/DETAIL 是发布前快照（提交 `7de9f13`），其中仍保留当时“仅 GitHub Release 已发布、npm 尚未发布”的旧状态文字；npm 已发布字节无法更改。仓库当前文档（本文件、README）与更新后的 GitHub Release 说明反映 npm 1.1.3 已发布、1.1.2 已弃用的最终状态。

### 修复

- **历史日汇总不再被图表窗口裁剪**：快照与归档保留 371 天（364 + 周对齐）的模型 / 日汇总，30 天只作为折线图的取数窗口；30 天之外的历史日汇总不再被截掉，也不会通过归档 upsert 写回而缩短旧记录。
- **快照统计全部活会话**：取消对宿主 `listSessions()` 结果的前 400 条预先截断；会话更多时也不会丢行或把仍在宿主日志中的会话误标为「已删除」。本机归档仍保留最近 4000 个会话、每个模型 371 天的日汇总。
- **金额口径**：未命中任何时段的用量不再回退到 `default` 单价，而是按 0 计费；读取/保存价格文档时 `default` 仍校验数字合法性但统一归零。同一模型混合有/无分时明细（或分时明细被截断）时，缺失部分按该模型首个已定价时段的单价回退估算并提示，不再静默漏算；价格页的草稿试算与已保存口径同样支持回退估算。
- **价格文档保护**：损坏或不可读的价格文档不再被当作空表。读取失败时价格接口返回 HTTP 422 `{ ok: false, error: 'prices-unreadable' }`，页面显示错误并禁用保存；磁盘上的现有文档不可读时保存请求同样以 422 `prices-unreadable` 拒绝，原文件不被覆盖。保存由服务端按价格路径串行执行，使用同目录唯一临时文件名原子替换；客户端在保存进行中禁用保存按钮并对在途请求去重。
- **归档与回填健壮性**：归档读取失败不再降级为空归档并覆盖旧记录；回填水位只在成功读取缓存后落账，瞬时失败下一轮重试；启动回填与首个快照的竞态收敛（首屏有界等待初始回填，未完成时快照标记 `partial`），超过构建保护时限后迟到的观测不再改动已返回或已记忆的快照；归档追加计数修正，达到压实阈值后不再每次 flush 都全量重写。
- **性能与数据量**：快照的会话行不再携带客户端从不读取的逐日 `days`；减少每次快照重建对冷会话的重复观察，并收敛客户端重复计价；`partial` 仅表示数据未取全（读取失败、估算超时或首启回填未完成），不再是会话数超限信号。
- **界面与文案**：汇总卡片与提示把「总用量」统一说明为未缓存输入 + 输出 + 缓存读 + 缓存写入四类之和（缓存写入只统计、不参与计价）；「含已删除 / 仅现存」提示改为：仍在宿主日志中的会话两种模式都计入，开关只额外折回本机归档中已不在日志的记录；「分时明细缺失/被截断」的提示与回退估算口径一致；手动添加模型的 provider / model 占位符与无障碍标签接入中英文文案。

### 文档与工程

- README 与插件详情（`docs/DETAIL.md`）按当前界面与行为重写：不再描述不存在的整页三视图切换、模型/提供商逐项展开或「自定义」一键模板；补充价格文档字段、容量与性能上限、开发与测试说明；详情页的清空流程改为「先停用插件，再删除三个文件」。
- 客户端纯计价与用量派生逻辑拆到可直接导入测试的 ES 模块（`pricing-core.js`、`usage-core.js` 等），构建脚本按模块内联后仍生成单文件 `client.js`（没有引入打包器或新的运行时依赖），并在构建和 `--check` 时校验中英文文案键集一致；新增客户端计价/交互/性能与宿主规模性能回归测试。
- 新增固定版本开发依赖 `eslint@10.17.0` 与 `package-lock.json`；修复 `eslint.config.js`，使其适配拼接式客户端源码，并对组装后的 `client.js` 检查跨分片未定义名与未用声明；`npm test` 自动先执行 `build:check`；新增 `npm run check:release`、`prepublishOnly` 本地门禁与只读的 `.github/workflows/ci.yml`（Node 24，`npm ci` → lint → build:check → test → check:release）。
- 版本与锁文件定为 `1.1.3`，并已通过 GitHub Release `v1.1.3` 与 npm `@aixineiar/dsh-usage-quota@1.1.3` 双渠道发布。

### 发布说明 / 未包含

- **npm 1.1.3 已发布，npm 1.1.2 已弃用**：`npm publish` 1.1.3 使用与 GitHub Release v1.1.3 完全相同的已验 tarball（362,037 字节，SHA-256 `35a241cfe28a90ed5a7ae368ffcd203bf41e0eacac074341dd1366368fef09ec`，`--access public`），npm `dist-tags.latest` 指向 1.1.3；随后对 1.1.2 执行 `npm deprecate`，消息为 `旧版存在快照历史裁剪与客户端 ID 不匹配问题，请升级到 1.1.3`。1.1.3 没有 `deprecated` 字段。
- **已发布字节不可变**：npm 上 1.1.3 tarball 内嵌的 README/CHANGELOG/DETAIL 是发布前快照（提交 `7de9f13`）；其中的旧发布状态文字不会随仓库后续 docs 提交改变，请以仓库当前文档与更新后的 GitHub Release 说明为准。
- 旧 GitHub Releases `v1.1.2`、`v1.1.1` 已按授权删除，GitHub 上只保留 `v1.1.3` Release；对应 tags `v1.1.2`、`v1.1.1` 保留，源码仍可检出。发布后的文档 follow-up 只前进 `main`，不移动/强推 tag `v1.1.3`，不替换 GitHub Release 资产，也不改 npm 已发布字节。
- 真实隔离 DSH profile 安装与真实浏览器端到端验证、最低宿主 `0.3.0-rc.1` 兼容回归属隔离环境补验项，不由本仓库的自动测试保证。
- 用量/费用导出（CSV/JSON）、价格版本/生效日期为暂缓的新功能，不在本版本中。

## [1.1.2] - 2026-12-17

- 仓库提交将客户端工厂注册 id 修为带 scope 的包名 `@aixineiar/dsh-usage-quota`；但当时 npm 与 GitHub 上发布的 1.1.2 制品仍是旧的无 scope 注册名，不包含 1.1.3 中的后续修复（GitHub Release `v1.1.2` 已按授权删除，tag `v1.1.2` 保留；npm 上的 1.1.2 已在 1.1.3 发布后弃用：`旧版存在快照历史裁剪与客户端 ID 不匹配问题，请升级到 1.1.3`）。

## [1.1.1] - 2026-12-17

- 首个公开版本。
