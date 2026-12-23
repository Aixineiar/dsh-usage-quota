# dsh-usage-quota

DeepSeek Harness（DSH）的用量与费用估算插件：按模型与会话汇总 token 用量，并用「星期 × 时段」的价格表把用量折算成估算金额。

> 金额由你填写的单价计算，是估算值，不等同于供应商账单。插件不内置任何供应商价格。

## 发布状态

- **2.0.0 是本地待发布候选：未提交、未打 tag、未创建 GitHub Release，也未执行 npm publish**。`package.json`、`package-lock.json`、本文件与 [CHANGELOG.md](CHANGELOG.md) 的版本均为 2.0.0；它适配 DSH `^0.4.0-alpha.1`（最低 `0.4.0-alpha.1`）。2.0.0 尚未发布到任何渠道，不能从 npm 或 GitHub Release 安装；对外发布须另行独立验收、提交、打 tag 并获明确授权。
- **已发布的最新版本仍是 1.1.3**：正式 GitHub Release（非 draft / pre-release），tag 为 `v1.1.3`，发布页为 https://github.com/Aixineiar/dsh-usage-quota/releases/tag/v1.1.3 ；npm 包 `@aixineiar/dsh-usage-quota@1.1.3` 已发布，`dist-tags.latest` 指向 1.1.3（public）。**GitHub Release v1.1.3 与 npm 1.1.3 均已发布；npm 1.1.2 已弃用（deprecated）。** 1.1.3 声明 `engines.dsh=^0.3.0-rc.1`，不包含本轮 0.4 适配，会被 DSH 0.4.0-alpha.1 以 `incompatible-version` 拒绝。GitHub 上仍只保留 `v1.1.3` Release（旧 v1.1.2、v1.1.1 Release 已清理，tags 保留）。
- **两个渠道的 1.1.3 制品逐字节一致**：文件名 `aixineiar-dsh-usage-quota-1.1.3.tgz`，大小 **362,037 字节**，SHA-256 `35a241cfe28a90ed5a7ae368ffcd203bf41e0eacac074341dd1366368fef09ec`（GitHub Release 另附同名 `.sha256` 附件；npm 上对应 `dist.integrity` 为 `sha512-fMU+rSGEIAAlGPqYfTUlBoctvQf05u8hP6KS5aAmJnnrFnFfLjxhEcp7Gnu8XapTVB+ZEdSrPucXIpjak1wbFw==`，`dist.shasum` 为 `6e813304d4b41d0aed3b12735c97c8c45a770610`）。
- **npm 1.1.2 已弃用**：`npm deprecate` 消息为 `旧版存在快照历史裁剪与客户端 ID 不匹配问题，请升级到 1.1.3`。1.1.2 是旧制品（客户端注册名仍是旧的无 scope 值），不包含 1.1.3 的修复；DSH 0.3.x 用户请升级到 1.1.3，DSH 0.4.0-alpha.1 用户请使用 2.0.0 候选，不要再安装或使用 1.1.2。
- **已发布字节不可变**：npm 上 1.1.3 的 tarball 与 GitHub Release 资产同字节；其内嵌的 README/CHANGELOG/DETAIL 是发布前快照（提交 `7de9f13`，反映当时 npm 尚未发布的状态），**npm 已发布字节无法更改**。仓库当前文档（本文件、[CHANGELOG.md](CHANGELOG.md)）已更新为 2.0.0 待发布候选；1.1.3 的已发布记录与不可变说明保留，后续 docs 提交与更新后的 GitHub Release 说明才是最新状态。
- **已验证与未验证**：本轮在临时 `DSH_HOME` 与临时 profile 中用当前安装的 DSH 0.4.0-alpha.1 加载了 2.0.0 候选，并验证快照、模型清单及价格保存/读取 HTTP 路由；真实浏览器端到端与性能回归未在本轮执行。上一轮按授权完成的 1.1.3 发布、npm 1.1.2 弃用、旧 Release 清理以及推送 `main`/tag 保持不变；本轮没有执行提交、推送、打 tag 或发布。CI（`.github/workflows/ci.yml`）只在 push / PR 上做只读校验，不发布。

## 界面预览

### 用量总览

![用量总览](assets/screenshots/overview.png)

*用量总览（界面数据已脱敏）：同一页展示汇总卡片、模型占比，以及按模型 / 按会话两张表。截图仅作布局示意，具体以当前版本页面为准。*

### 活跃热力图与每日用量

![活跃热力图与每日用量](assets/screenshots/activity.png)

*活跃热力图与每日用量（界面数据已脱敏）：热力图可在周视图（星期 × 小时）与月视图（全年日历）间切换，每日用量可在最近 7 天 / 30 天间切换。*

### 价格设置

![价格设置](assets/screenshots/pricing-settings.png)

*价格设置（界面数据已脱敏）：选择侧栏口径与计价币种，选择模型后填写每百万 token 的未缓存输入、输出和缓存读单价，并查看草稿试算与已保存口径。*

## 功能亮点

- **一页看全用量**：用量页在同一页依次展示汇总卡片、模型占比、按模型表、按会话表、提供商统计、活跃热力图与每日用量折线；没有「按模型 / 按会话 / 提供商」的整页视图切换。按模型与按会话两张表各自支持「按时间 / 按 token」排序、分页与每页条数；**只有按会话的行可以展开**，查看该会话内各模型的请求数、用量与估算金额。模型行用悬停提示给出四类 token 构成、会话数、请求数与金额，提供商统计表不可展开。
- **时间维度**：每日用量折线可在最近 7 天 / 30 天间切换；活跃热力图可在周视图（星期 × 小时）与月视图（全年日历）间切换。快照按宿主本地时区携带最多 371 天的每日总量，页面据此绘制全年热力图与所选时间窗口的折线，并用同一份数据计算按模型 / 按会话的汇总。
- **分时价格**：为同一模型按星期与时段设置不同单价。编辑器提供「全天同价」「高峰 / 低峰」「仅按星期」三种模板，可以从编辑器一键套用（会按模板重建时段列表，并把当前首个时段的单价带入新时段）；「自定义时段」不是可一键切换的模板，只在当前时段已经不属于前三种形态时出现，可在其中逐项编辑星期、全天开关、起止时间与单价，或增删时段。支持 CNY / USD，单价单位为每百万 token。
- **改价即重算**：价格保存后，页面会按新价格重算历史用量的估算金额，不改写宿主会话日志或本机归档。价格页有「按当前草稿试算」与「已保存口径」对比，并可把某个模型的价格应用到全部模型。没有分时明细（或分时明细被截断）的记录，按该模型首个已定价时段的单价估算，页面会给出提示；有分时明细的部分仍按实际命中的时段计价。
- **含已删除**：页头开关（标签为「含已删除 / 仅现存」）只控制是否额外折回插件本机归档中、**已经不在宿主会话列表里**的记录（通常是已删除或日志已退出的会话）。仍在宿主日志中的会话——包括被宿主归档但日志仍可读的会话——在两种模式下都会计入；它对现存会话不做隐藏或拆分。
- **侧栏一行**：在侧栏常驻显示「当前会话」或「全部会话」的某个模型的用量或金额，点击即可进入用量页；价格页的「侧栏显示」可切换口径。
- **没有用量也能先定价**：模型清单来自宿主记录，也可以手动输入 provider / model，为尚未用过的模型先填写价格。

## 安装与启用

### 环境要求

- DeepSeek Harness：`^0.4.0-alpha.1`（最低 `0.4.0-alpha.1`，声明在 `package.json` 的 `engines.dsh`；本轮在安装的 `0.4.0-alpha.1` 上验证）。仍在使用 DSH 0.3.x 的用户请使用已发布的 1.1.3；2.0.0 不再声明支持 0.3.x。
- 需要带 Web 界面的 DSH 宿主，并能提供 `sessionProjections`、`webServer`，以及用于读取会话和模型的宿主服务。
- 没有第三方运行时依赖，也不需要单独构建即可使用：仓库已包含生成的 `client.js` 与 `locale/*.json`。`eslint` 是唯一的开发依赖（devDependency），只在本地检查和 CI 中使用。

### 安装

本仓库是一个 DSH 组合包（bundle），`package.json` 已声明 `dsh.bundle`，自带的 `cordis.patch.yml` 会插入 `usage-quota` 行。

**从本地工作区安装（2.0.0 候选，仅适用于 DSH `^0.4.0-alpha.1`）**：2.0.0 是本地待发布候选，尚未对外发布；在隔离 profile 中直接添加本仓库目录：

```sh
dsh plugin --profile <profile> add <本仓库路径>
```

2.0.0 尚未打 tag，请不要按 `v2.0.0` 检出；当前也没有可用于安装的 npm 版本。请保持独立验收与发布授权分离。

**从 npm 安装（1.1.3 已发布）**：在 DSH 侧栏的 **插件（Plugins）** 页点 **添加插件（Add plugin）**，输入包名 `@aixineiar/dsh-usage-quota`（或带版本 `@aixineiar/dsh-usage-quota@1.1.3`），确认后安装。或使用 DSH CLI：

```sh
dsh plugin --profile <profile> add @aixineiar/dsh-usage-quota@1.1.3
```

npm 的 `latest` 现为 1.1.3，适用于仍在使用 DSH 0.3.x 的用户；它不能用于 DSH 0.4.0-alpha.1。1.1.2 已被弃用（`npm deprecate` 消息：`旧版存在快照历史裁剪与客户端 ID 不匹配问题，请升级到 1.1.3`），不要再安装 1.1.2。npm 上 1.1.3 的 tarball 与 GitHub Release 资产逐字节一致，但 tarball 内嵌的 README/CHANGELOG 是发布前快照（见「发布状态」的不可变说明）。

**从 GitHub Release v1.1.3 安装（可选，附 `.sha256` 校验；仅限 DSH 0.3.x）**：

1. 打开 [GitHub Release v1.1.3](https://github.com/Aixineiar/dsh-usage-quota/releases/tag/v1.1.3)，下载 `aixineiar-dsh-usage-quota-1.1.3.tgz` 与 `aixineiar-dsh-usage-quota-1.1.3.tgz.sha256`。
2. 校验并解压（得到 `package/` 目录）：

```sh
sha256sum -c aixineiar-dsh-usage-quota-1.1.3.tgz.sha256
tar -xzf aixineiar-dsh-usage-quota-1.1.3.tgz
```

Windows 可用 `certutil -hashfile aixineiar-dsh-usage-quota-1.1.3.tgz SHA256` 对照 `.sha256` 文件里的值。

3. 在 DSH 侧栏的 **插件（Plugins）** 页点 **添加插件（Add plugin）** 并选中解压出的 `package` 目录，或执行 DSH CLI：

```sh
dsh plugin --profile <profile> add <解压出的 package 目录>
```

**从源码安装已发布 1.1.3（开发或固定检出；仅限 DSH 0.3.x）**：克隆本仓库并检出 `v1.1.3` 标签后，在插件页选择本仓库目录，或执行 DSH CLI：

```sh
git clone --branch v1.1.3 https://github.com/Aixineiar/dsh-usage-quota.git
dsh plugin --profile <profile> add <本仓库路径>
```

安装与运行插件不需要 `npm install`；`npm ci` 只用于本地开发与门禁（安装 ESLint 及其锁定的开发依赖）。

> 请使用带 scope 的包名 `@aixineiar/dsh-usage-quota`。npm 上无 scope 的同名 `dsh-usage-quota` 属于其他维护者，不是本项目。npm 上的 1.1.2 已弃用；当前 `latest` 为已发布的 1.1.3（仅限 DSH 0.3.x）。2.0.0 尚未发布到 npm，请勿尝试按 2.0.0 安装。

启用后，侧栏页脚会出现 **用量额度** 入口；点击可打开用量页，页头右侧的 **价格设置** 可进入价格页。

## 使用方式

1. **看用量**：打开「用量额度」。页面在同一页展示汇总卡片、模型占比、按模型表、按会话表、提供商统计、活跃热力图和每日用量；不需要也不存在整页视图切换。按模型 / 按会话两张表可在右上角切换「按时间 / 按 token」排序并翻页；按会话行左侧的展开按钮可查看该会话内各模型的明细，模型行与提供商表不能逐项展开。页头的「含已删除 / 仅现存」只决定是否额外折回插件本机归档里已经不在宿主列表中的会话（仍在宿主日志里的会话两种模式都计入）。
2. **填价格**：进入「价格设置」，在顶部选择侧栏显示口径与计价币种（CNY / USD）。从左侧选择模型（也可以「手动输入 provider / model」添加尚未用过的模型）。用「全天同价」「高峰 / 低峰」「仅按星期」模板快速建立时段，或在「自定义时段」中逐项编辑星期、全天开关、起止时间与每百万 token 的未缓存输入、输出、缓存读单价；保存前可对照「按当前草稿试算」与「已保存口径」。保存进行中或价格尚未成功读取时保存按钮不可用，双击也只发送一次保存请求。
3. **看结果**：没有配置价格（或所有单价都是 0）的模型显示「未定价」，不计入估算金额；没有命中任何时段的小时按 0 计费。保存后历史用量的估算金额按新价格重算，不改写会话日志。价格文件损坏或不可读时，页面显示读取失败并禁用保存，不会用空表覆盖原文件。
4. **设置侧栏**：在价格页的「侧栏显示」中选择「当前会话」或「全部会话」。

### 计价规则要点

- 单价单位是 **每百万 token**；金额 = 各时段内未缓存输入 × 输入价 + 输出 × 输出价 + 缓存读 × 缓存读价，再除以 1,000,000。**缓存写入（cacheWrite）只统计、不参与计价**，也没有对应单价字段。
- **总用量 = 未缓存输入 + 输出 + 缓存读 + 缓存写入**，即四类 token 之和。汇总卡片的提示、模型行的构成与展开的会话子行都按四类展示 token；缓存写入只计入总用量，不参与金额计算，也没有对应单价。
- 时段按星期与起止时间命中（小时粒度）；同一模型的时段不允许重叠，没有被任何时段覆盖的小时按 0 计费，时段可以跨午夜。
- 价格文档里的 `default` 字段只为了兼容旧文档而保留：加载或保存时，其中的数字仍会做合法性校验，但数值统一归零，**不再作为未覆盖时段的兜底单价**。
- 未填价格或未定价（没有任何正单价）的模型不计入估算金额。**缺少分时明细的记录**（较早的历史、被截断的分时明细，或只带总量桶的记录）会按该模型「首个已定价时段」的单价回退估算；同一模型同时存在有分时明细与无分时明细的记录时，有明细的部分按实际命中的时段计价，缺失部分单独回退，页面会提示「部分会话未携带分时明细或分时明细被截断，缺失部分按该模型首个已定价时段价格估算」。价格页的草稿试算与已保存口径也会给出这一估算值。
- 日期与时段的归属使用宿主进程的本地时区；快照带时区信息供页面展示，换时区不会重算已经按当时本地时间落桶的历史。
- 会话投影按 `inheritedEventCount` 跳过 fork 继承的父会话前缀，只计算分叉会话自己新增的用量；`origin: 'side'` 的侧边会话不计入统计。

## 价格文档字段

价格保存在 `$DSH_HOME/storages/usage-quota-prices.json`（未设置有效的 `DSH_HOME` 时回退到 `~/.dsh/storages/`）。它是可手工编辑的 JSON；宿主在读取、保存和页面提交时都会规范化与校验，未知字段会被丢弃，缺失的速率字段按 0 处理。当前文档格式如下：

| 字段 | 类型 | 说明 |
|---|---|---|
| `version` | number | 文档格式版本，当前为 `2`，由宿主写入。 |
| `currency` | string | `CNY` 或 `USD`。不区分大小写；缺失或不支持的币种会回退为 `CNY`（不会因此丢掉已填单价）。 |
| `unit` | string | 固定为 `per-1M-tokens`（单价按每百万 token 计），由宿主写入。 |
| `models` | object | 模型 → 价格条目。键是模型路由键：`<provider>\u0000<model>`（`provider` 与 `model` 之间是一个 NUL 字符，在 JSON 文本里写作 `\u0000`）。手编时建议先在页面保存一次再复制键名，避免打错分隔符。最多 200 个模型。 |
| `models[key].label` | string，可省略 | 可选显示名，去除首尾空白后最多 80 个字符；留空则不写入。 |
| `models[key].default` | object | 旧版兼容字段，可省略。仍会校验三个速率字段的数字合法性（非法值导致 `invalid-rates`），但合法值统一归零，不参与计费。 |
| `models[key].periods` | array | 时段列表，最多 12 个；同一模型内任意时段不得在任一周内的小时上重叠。可以为空数组（此时该模型不计费）。 |

每个时段的字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string，可省略 | 1–32 个字符，仅限字母、数字、下划线、点、连字符（`[\w.-]`）。缺失或不合规时宿主生成 `p1`、`p2` 等。 |
| `label` | string，可省略 | 显示标签，去除首尾空白后截到 40 个字符。 |
| `days` | number[]，可省略 | 生效的星期：`0` = 周日，`1` = 周一，……，`6` = 周六。空数组或缺省表示每天生效。重复项会被去重并排序；`0`–`6` 之外的值会被拒绝。 |
| `allDay` | boolean，可省略 | 为 `true` 时忽略 `start` / `end`，规范化为 `00:00`–`24:00`。 |
| `start` / `end` | string | `HH:MM`（允许 `24:00` 表示当日结束，常用于结束时间）。开始与结束不能相同。`start < end` 是当日窗口；`start > end` 表示跨午夜到次日；区间左闭右开，按小时中点判断该小时归属于哪个时段。 |
| `input` / `output` / `cacheRead` | number | 每百万 token 的单价，必须是 0–1,000,000 之间的有限数（接受数字或可转成数字的字符串，缺失、`null`、空字符串按 0）；保存时四舍五入到最多 6 位小数。 |

- 金额始终是**估算值**；插件不内置任何价格，也不提供从供应商账单导入或自动更新单价。
- 保存时宿主先规范化请求体；校验失败会返回 HTTP 422 与错误码（如 `invalid-rates`、`invalid-start`、`empty-window`、`overlap`、`too-many-periods`、`too-many-models`）。请求体过大返回 413 `invalid-body`。
- **读取与保存失败的语义**：文件不存在（ENOENT）是合法的空价格表。若文件存在但 JSON 损坏、结构被拒绝或读取失败，`GET /api/usage-quota/prices` 返回 HTTP 422 `{ ok: false, error: 'prices-unreadable' }`，页面显示读取失败并禁用保存；`PUT` 在磁盘上现有文档不可读/损坏时同样返回 422 `prices-unreadable`，**不会改动原文件**。无法归类的其它磁盘 I/O 失败返回 HTTP 500 `{ ok: false, error: 'internal' }`。修复原文件或删除它之后，页面重新加载即可恢复；合法的保存成功时返回 200 `{ ok: true, doc }`，读取成功时返回 200 `{ ok: true, doc, file }`。
- 保存由宿主进程按价格文件路径**串行**执行：每次写入使用同目录下的唯一临时文件名（含随机后缀），写完后以原子重命名替换目标文件；并发保存不会共用临时文件，也不会因并发写入失败。页面在保存进行中禁用保存按钮，并对在途保存去重。

## 隐私与数据存储

- **本机处理**：插件自身不发起外部网络请求，也不读取凭据文件；价格页的模型清单来自 DSH 的 `llm` 服务（其适配器可能自行联网）。
- **存储位置**：全部位于 `$DSH_HOME/storages/`；未设置有效的 `DSH_HOME` 时回退到 `~/.dsh/storages/`。

| 文件 | 作用 |
|---|---|
| `usage-quota-prices.json` | 价格文档（可手工编辑，读取/保存时由宿主校验并规范化；字段见上一节）。 |
| `usage-quota-archive.jsonl` | 会话用量归档，追加式日志。**包含会话 id、会话标题、工作目录、用量与模型等字段**；达到阈值后自动压实重写。 |
| `usage-quota-recovered.json` | 回填水位（文件名 → mtime + size）。 |
| `usage-quota-archive.json` / `.migrated` | 旧版单文档归档；首次加载时一次性导入，随后重命名。 |

- 插件还会读取宿主自己的会话投影缓存（`$DSH_HOME/storages/session_projcache/sessions/`）来回填插件安装前就存在或已删除的会话。这是宿主的私有布局，宿主改版可能使它失效；失效只影响回填，不影响实时统计。
- 归档中的标题、工作目录等来自 DSH 会话数据，和会话日志同级敏感。**若要清空本插件的统计与价格：先在插件页停用本插件，再删除** `$DSH_HOME/storages/` 下的 `usage-quota-prices.json`、`usage-quota-archive.jsonl`、`usage-quota-recovered.json` 三个文件（如存在旧版迁移文件 `usage-quota-archive.json` / `.migrated` 也一并删除）。插件运行期间，内存中的归档文档与回填水位会在后续 flush / 回填时写回磁盘，所以在未停用时删除文件不会可靠地重置统计；停用后删除，宿主原生日志不受影响，重新启用时回填会按宿主日志与投影缓存重新建立可用数据。不要修改用户真实 profile 来做测试；如需验证安装/重置，请使用隔离的 profile。
- 浏览器数据接口沿用 DSH 宿主的访问准入；写价格额外要求同源 JSON 请求和 `x-usage-quota-action: save` 请求头。

## 容量与性能上限

| 项目 | 上限 / 行为 |
|---|---|
| 用量快照的会话范围 | 除 `origin: 'side'` 与零用量会话外，**统计宿主 `listSessions()` 返回的全部活会话**，不设 400 条之类的截断上限；会话再多也不会因数量被丢弃或被误标为已删除。 |
| 快照的时间预算 | 单会话观测有截止时间，整轮构建有预算与额外的保护时限，并发观测；超出预算、观测超时、读取失败或首启等待初始回填超时时，快照标记 `partial: true` 并返回已获得的结果，页面提示「数据未取全（读取失败、估算超时或首启回填未完成），结果可能偏少」，稍后刷新会重新构建。`partial` **不再**表示会话数超限。 |
| 快照日汇总 | 随快照下发的每日总量最多保留最近 371 天；页面折线图只在 7 天 / 30 天窗口内取数，全年热力图使用完整日汇总。 |
| 分时明细（bands） | 单次快照最多下发 20,000 条 `(会话 × 模型)` 的小时级分时明细；超出时按会话总用量从小到大省略整条会话的 bands，并标记已省略，页面用回退单价估算缺失部分并提示「分时明细被截断」。 |
| 归档保留 | 本机归档保留最近 **4000** 个会话（按最近更新时间裁剪）；每个模型保留最多 **371** 天（364 天 + 周对齐）的日汇总。更早的会话或更早日汇总会被裁掉。 |
| 价格文档 | 最多 200 个模型、每模型最多 12 个时段、单价 0–1,000,000（每百万 token），最多 6 位小数。 |
| 快照响应大小 | 快照只下发展示所需字段；会话行不再携带逐日明细（`snapshot.days` 与 `models[].days` 保留）。会话数、模型数与 bands 上限共同决定响应大小。 |

- **首启与回填**：插件启动后会从宿主投影缓存回填历史会话（含安装前就已删除的会话），并在首屏快照前有界等待初始回填；回填未在等待预算内完成时首屏快照为 `partial`，完成后下一次读取会包含回填结果。回填水位只对成功读取的缓存文件落账，瞬时失败会在后续扫描重试。
- **含已删除的依赖**：折回部分（已经不在宿主日志中的会话）只存在于插件本机归档里。归档被清理、记录被 4000 会话上限裁掉或从未捕获时，这部分用量无法找回；仍在宿主日志中的会话不受影响。
- 没有独立的“导出”或“价格版本/生效日期”功能；这些属于暂缓评估的新功能。

## 已知限制

- 「含已删除」依赖插件自己的本机归档，只对已不在宿主会话列表中的记录生效；归档被清理或记录被裁掉后，这些已退出会话的用量无法找回。归档最多保留最近 4000 个会话、每个模型 371 天的日汇总。
- 回填依赖 DSH 的私有投影缓存布局，只影响历史回填；安装插件之后的新用量会实时捕获。已按安装的 0.4.0-alpha.1 源码核对：`session_projcache` 仍是每会话一个 `<id>.json`，`record.rows.usageQuotaByModel.val` / `.ver` 与 `record.identity.inheritedEventCount` 仍可读；宿主日后改这套布局，回填就会失效。2.0.0 不再声明支持 0.3.x。
- 计价分桶与日期键使用宿主进程本地时区；历史数据不会因更换时区而重新分桶。
- 分时明细不进入会话摘要（投影声明 `wire.summary: false`），只走实时投影与本地归档；缺少分时明细或被截断的记录只能按模型首个已定价时段估算，精度低于逐小时计价。
- 页面在真实 DSH 宿主 + 浏览器中的首屏/安装端到端性能未在本仓库的自动测试里复现；自动测试覆盖的是 Node 下的宿主聚合、计价、持久化与生成物校验。本轮另在临时 `DSH_HOME` 与临时 profile 中用安装的 0.4.0-alpha.1 验证插件加载、快照/模型/价格 HTTP 路由，但未做真实浏览器端到端或性能回归。
- 没有任何内置价格，也不提供从供应商账单导入或自动更新单价的功能。
- 不提供用量/费用导出（CSV/JSON）或价格版本/生效日期功能；它们暂缓，等待产品决策。

## 开发与测试

运行时没有第三方依赖；唯一的开发依赖是精确版本 `eslint@10.17.0`（`package-lock.json` 锁定其全部传递依赖，`lockfileVersion: 3`）。

- Node.js：ESLint 10.17.0 声明支持 `^20.19.0 || ^22.13.0 || >=24`。CI 使用 **Node 24.x**（`24.x` 是该支持范围内当前维护中的 LTS 线，也是与本地验证所用 Node 26.13.1 最接近的稳定 LTS）；本轮本地实测使用 Node v26.13.1 / npm 11.20.0。Windows 与 Linux 上的 npm 脚本均使用跨平台命令。
- CI（`.github/workflows/ci.yml`）在 `push` 到 `main` 与所有 `pull_request` 上运行：`npm ci` → `npm run lint` → `npm run build:check` → `npm test` → `npm run check:release`。工作流只有 `contents: read` 权限，不包含 `npm publish`、`git push`、`gh release` 或 `npm deprecate`。

```sh
npm ci                 # 按 lockfile 安装开发依赖（仅 ESLint 及其依赖）
npm run lint           # ESLint：配置、宿主、脚本、测试，以及组装后的 client.js
npm run build:check    # 检查 client.js 与 locale/*.json 是否与源码同步
npm run build          # 从源码重新生成 client.js、locale/zh.json、locale/en.json
npm test               # 先跑 build:check，再以 node --test 跑全部回归
npm run check:release  # 本地发布门禁：清单/包内容/版本/README 示例/许可/忽略/隐私
npm pack --dry-run --ignore-scripts   # 手工查看会进入 tarball 的文件
```

- **生成物不要手改**：`client.js` 与 `locale/*.json` 由 `node scripts/build-client.mjs` 根据 `client/src/*.js`、内联的 `lib/shared.js` / `lib/schedule.js` 与 `client/src/text.js` 生成；改了这些源码后先 `npm run build`，再跑 `npm run build:check` 或 `npm test`。`test` 脚本串联了 `build:check`，所以 `npm test` 不可能在生成物过期时通过。
- **ESLint 配置**：`eslint.config.js` 对宿主、脚本、配置、测试启用 `no-undef` / `no-unreachable`（错误）与 `no-unused-vars` / `no-useless-escape`（警告）。`client/src/*.js` 不是一组自包含文件：有些是测试可以直接导入的 ES 模块，有些是拼接进同一个 factory 作用域的源码片段；构建脚本会剥掉 `import` / `export` 并拼成 `client.js`，源码还会引用共享作用域里的 `React`、`P`、`require` 或兄弟片段函数。因此配置只排除 `_prelude.js` / `_footer.js` 这两个无法单独解析的包装片段（`apply.js` 用 `globalReturn` 解析其顶层 `return`）；`client/src/*.js` 逐文件只检查语法、不可达代码与无用转义，跨文件的 `no-undef` / `no-unused-vars` 统一在**组装后的 `client.js`**（真实作用域）上执行。当前生成物里只有若干 `no-unused-vars` 警告（内联共享模块中浏览器半未用到的辅助函数，以及仅供测试/导入方使用的计价辅助），`no-undef` / `no-unreachable` 为 0 错误，`npm run lint` 退出码为 0。
- **发布门禁**：`npm run check:release`（`scripts/check-release-readiness.mjs`）完全本地、只读、不联网：静态核对版本/lockfile、`exports` / `dsh` / `files` / `engines` / `devDependencies`、`LICENSE` 与 `.gitignore`、脚本门禁、CI 工作流、`client.js` 注册 id 与包名一致、locale 元数据、README/CHANGELOG/DETAIL 的 2.0.0 发布状态自洽性（按同一真实状态接受“本地待发布候选”与“已发布”两套文档）、`^0.4.0-alpha.1` 要求与 1.1.3/npm 1.1.2 历史记录、相对链接；随后用 `npm pack --dry-run --json --ignore-scripts --offline` 核对包内容仅为运行时载荷（不含 `.code-review`、`test/`、`scripts/`、`client/src/`、`.github/`、`node_modules/` 等），并对包内文本扫描凭据模式与本机用户路径。`--json` 输出机器可读结果，`--no-pack` 只跑静态项。2.0.0 真实发布后的状态切换步骤见 [docs/RELEASING.md](docs/RELEASING.md)。
- **发布前钩子**：`npm publish` 会先执行 `prepublishOnly`（`npm run check:release && npm run lint && npm test`），任何一项失败都会阻止发布；CI 同样执行这些门禁。仓库里没有自动 `push`、打 tag、发布或创建 Release 的脚本；对外动作只在获得明确授权后手工执行（上一轮按授权完成了 GitHub Release v1.1.3、npm 1.1.3、npm 1.1.2 弃用与旧 Release 清理；`tag v1.1.3` 与 GitHub Release 资产未因后续文档提交而移动或替换。2.0.0 的发布与发布后状态更新必须单独获得授权，并按 [docs/RELEASING.md](docs/RELEASING.md) 执行）。
- **测试组织**：`test/*.test.mjs` 使用 Node 内置测试运行器（`node --test` 自动发现），覆盖宿主聚合/归档/恢复/价格/路由/HTTP、客户端计价与交互行为、真实生成物 smoke 以及本发布门禁（`test/release-readiness.test.mjs`）。测试只读取仓库文件、使用系统临时目录与合成数据，不读取 `.env*`、凭据或用户真实 profile，也不联网。

## 许可

本项目采用 MIT 许可，详见 [LICENSE](LICENSE)。

## 相关插件

同系列 DSH 插件（GitHub / Aixineiar）：

| 仓库 | 用途 |
|---|---|
| [dsh-session-archive](https://github.com/Aixineiar/dsh-session-archive) | 在 DSH 设置里集中管理归档、删除与清理会话 |
| [dsh-subagent-doubao](https://github.com/Aixineiar/dsh-subagent-doubao) | 把豆包 CLI 接成常驻、双向通信的 DSH 对等代理 |
| [math-lecture-panel](https://github.com/Aixineiar/math-lecture-panel) | 高数讲义阅读、题目汇总与学习记录面板 |
