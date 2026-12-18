/**
 * Browser half of the usage-quota bundle.
 *
 * Three surfaces:
 *   - `sidebar.footer.action`: the sidebar row that shows the open session's
 *     current-model usage (money once that model is priced),
 *   - `conversation.input.dock`: a null-rendering tracker that publishes the
 *     open session's model + usage to the sidebar through a module-level store,
 *   - `main` keys `usage-quota` / `usage-quota-prices`: the usage page and the
 *     dedicated price page.
 *
 * The model is the host's `modelSelection` projection, and — for a session that
 * has recorded nothing yet — the same per-session model directory the composer's
 * model seat renders (`recorded selection ?? deployment default`). Nothing here
 * polls, probes, or reverse-engineers the current model.
 *
 * GENERATED FILE — do not edit. The sources are `client/src/*.js`, plus the
 * shared `lib/shared.js` and `lib/schedule.js` inlined below. Rebuild with
 * `node scripts/build-client.mjs`; `--check` reports a stale bundle.
 */
window.__ModuleLoader__.load({
	id: '@aixineiar/dsh-usage-quota',
	factory(require) {
		var React = require('react');
		var h = React.createElement;

		/** Host primitives; a missing package degrades to local fallbacks. */
		var P = (function () {
			try {
				return require('@deepseek-ai/dsh-client-ui-primitives') || {};
			} catch (error) {
				return {};
			}
		})();

		//#region text
		/**
		 * Every string the bundle shows. This is the ONE source of the plugin's
		 * own name and description: `scripts/build-client.mjs` renders
		 * `locale/zh.json` / `locale/en.json` from `name` and `description`, so the
		 * plugin list and the page title cannot drift apart.
		 */
		var TEXT = {
			zh: {
				'name': '用量额度',
				'subtitle': '按模型与会话统计 token 用量，可填写分时价格换算成金额',
				'description': '按模型与会话统计 token 用量，支持按星期与时段填写高峰/低峰价格并估算金额。',
				'sidebar.noModel': '当前会话尚未选定模型',
				'title.heatmap': '活跃热力图',
				'title.byModel': '按模型',
				'title.bySession': '按会话',
				'title.byProvider': '提供商统计',
				'title.daily': '每日用量',
				'action.refresh': '刷新',
				'action.prices': '价格设置',
				'title.settings': '用量额度设置',
				'action.back': '返回用量',
				'action.save': '保存价格',
				'action.reset': '重置改动',
				'action.addPeriod': '添加时段',
				'action.addModel': '添加模型',
				'action.delete': '删除',
				'action.clearModel': '清除该模型价格',
				'action.removeModel': '删除该模型',
				'action.cancel': '取消',
				'action.applyAll': '应用到全部模型',
				'action.close': '关闭',
				'kpi.total': '总用量',
				'kpi.uncached': '未缓存输入',
				'kpi.output': '输出',
				'kpi.cacheWrite': '缓存写',
				'kpi.cacheHit': '缓存命中率',
				'kpi.cost': '估算金额',
				'kpi.sessions': '会话 / 模型',
				'label.unpriced': '未定价',
				'label.priced': '已定价',
				'label.subagent': '子代理',
				'label.live': '运行中',
				'label.tokens': 'tokens',
				'label.requests': '请求数',
				'label.share': '占比',
				'label.model': '模型',
				'label.provider': '提供商',
				'label.session': '会话',
				'label.updated': '更新于',
				'age.now': '刚刚',
				'age.minutes': '{n} 分钟前',
				'age.hours': '{n} 小时前',
				'age.days': '{n} 天前',
				'age.months': '{n} 个月前',
				'age.years': '{n} 年前',
				'label.allDay': '全天',
				'label.preview': '7×24 覆盖预览',
				'label.estimate': '按当前草稿试算',
				'label.savedEstimate': '已保存口径',
				'label.currency': '每百万 token',
				'label.currencyCode': '计价币种',
				'label.timezone': '计价时区',
				'label.noUsageForModel': '未用过',
				'label.modelsPartial': '部分提供商没有返回模型清单',
				'label.allDays': '每天',
				'label.weekdays': '工作日',
				'label.weekend': '周末',
				'period.peak': '高峰',
				'period.offpeak': '低峰',
				'label.draftDirty': '有未保存改动',
				'label.draftClean': '已与保存一致',
				'label.savedAt': '价格已保存',
				'label.estimating': '估算中…',
				'label.saving': '保存中…',
				'label.scope': '侧栏显示',
				'label.priceShape': '计价方式',
				'label.max': '峰值',
				'label.ofPeak': '占峰值',
				'label.noUsage': '无用量',
				'label.lastWeek': '上',
				'label.uncovered': '未覆盖',
				'label.noCharge': '不计费',
				'label.registered': 'DSH 模型',
				'label.modelsLoading': '正在读取模型…',
				'label.modelsEmpty': '宿主未报告任何模型',
				'label.showing': '当前显示',
				'scope.session': '当前会话',
				'scope.total': '全部会话',
				'note.scope': '决定侧栏那行数值的口径：当前会话只算这个会话里的这个模型；全部会话把同一模型在所有会话里的用量合计。金额始终按模型的分时段价格计算。',
				'note.composition': '条形＝各模型用量占比；色块＝模型，长度＝占比',
				'action.manualModel': '手动输入 provider / model',
				'action.chooseModel': '选择模型',
				'error.models': '模型清单读取失败',
				'tip.total': '所有会话、所有模型的四类 token 之和（未缓存输入＋输出＋缓存读＋缓存写入）；缓存写只计入总用量，不参与金额计价',
				'tip.uncached': '没有命中缓存的输入 token，按输入价计费',
				'tip.output': '模型生成的输出 token（含推理 token）',
				'tip.cacheHit': '缓存命中率＝缓存读 ÷（缓存读＋未缓存输入）',
				'tip.cost': '按各模型的分时段价格估算的金额；只计算未缓存输入、输出与缓存读，缓存写不参与计价；没有填写价格的模型不计入',
				'tip.sessions': '参与统计的会话数 / 出现过的模型数',
				'tip.saveBlocked': '价格还没从宿主读成功，现在保存会用当前草稿覆盖价格文件',
				'tip.removeModel': '从这个列表里删掉该模型；它已经有价格时会先问你一次',
				'tip.removeConfirm': '这个模型已经有价格，确认后连价格一起删掉',
				'desc.periods': '为同一模型按星期与时段设置不同价格，例如工作日高峰、夜间低峰。每个小时按命中的时段计费，没有被任何时段覆盖的小时不计费。',
				'desc.models': '这些模型来自本机会话记录；也可以手动添加还没用过、但想先填价格的模型。',
				'desc.daily': '最近 30 天每个模型的每日 token 用量。',
				'desc.dailyWeek': '最近 7 天每个模型的每日 token 用量。',
				'desc.dailyMonth': '最近 30 天每个模型的每日 token 用量。',
				'desc.heatmap': '所有模型的活跃分布：周视图按星期与小时，月视图是一年日历，一列一周、顶部标月份。',
				'empty.sessions': '还没有可统计的会话。',
				'empty.models': '还没有用量记录。',
				'empty.days': '最近 30 天没有记录。',
				'empty.selection': '从左侧选择一个模型开始填写价格。',
				'error.snapshot': '用量快照读取失败',
				'error.prices': '价格读取失败',
				'error.pricesUnreadable': '价格文件无法读取，保存已停用，原文件不会被覆盖',
				'error.save': '保存失败',
				'error.overlap': '时段重叠',
				'error.time': '时间格式应为 HH:MM',
				'error.emptyWindow': '开始与结束时间不能相同',
				'help.peak': '高峰/低峰模板',
				'help.weekday': '仅按星期',
				'help.allday': '全天同价',
				'help.custom': '自定义时段',
				'label.order': '排序',
				'order.time': '按时间',
				'order.tokens': '按 token',
				'warn.omitted': '部分会话未携带分时明细或分时明细被截断，缺失部分按该模型首个已定价时段价格估算。',
				'warn.partial': '数据未取全（读取失败、估算超时或首启回填未完成），结果可能偏少',
				'warn.noSessionQuery': '宿主未提供 sessionQuery，无法聚合历史会话',
				'archive.include': '含已删除',
				'archive.exclude': '仅现存',
				'label.archived': '已归档',
				'label.deleted': '已删除',
				'tip.archive': '仍在本机会话日志里的会话两种模式都会计入；“含已删除”只是额外把本机归档中已不在日志里的会话折回统计。',
				'th.period': '时段',
				'th.start': '开始',
				'th.end': '结束',
				'th.rate.input': '输入',
				'th.rate.output': '输出',
				'th.rate.cacheRead': '缓存读',
				'col.model': '模型',
				'col.session': '会话',
				'col.tokens': '用量',
				'col.money': '金额',
				'col.requests': '请求数',
				'col.sessions': '会话',
				'col.share': '占比',
				'col.provider': '提供商',
				'col.io': '输入 / 输出',
				'col.cacheHit': '缓存命中率',
				'col.totalToken': '总 Token',
				'label.items': '项',
				'pager.total': '共 {total} 条',
				'pager.range': '当前第 {from}-{to} 条',
				'pager.perPage': '每页',
				'pager.unit': '条',
				'pager.jumpTo': '跳至',
				'pager.pageUnit': '页',
				'pager.prev': '上一页',
				'pager.next': '下一页',
				'pager.of': '第 {page} / {pages} 页',
				'tip.io': '输入＝未缓存输入＋缓存读；输出＝模型生成的 token；总用量另含缓存写入（不计价）',
				'tip.provider': '同一提供商下所有模型的合计；占比按全页 token 总量计算',
				'day.sun': '日',
				'day.mon': '一',
				'day.tue': '二',
				'day.wed': '三',
				'day.thu': '四',
				'day.fri': '五',
				'day.sat': '六',
				'weekday.sun': '周日',
				'weekday.mon': '周一',
				'weekday.tue': '周二',
				'weekday.wed': '周三',
				'weekday.thu': '周四',
				'weekday.fri': '周五',
				'weekday.sat': '周六',
				'mode.week': '周',
				'mode.month': '月',
				'heat.weekCaption': '全部历史按星期与小时汇总',
				'heat.monthCaption': '近一年每日用量：一列一周，顶部标月份',
				'wds.sun': '日',
				'wds.mon': '一',
				'wds.tue': '二',
				'wds.wed': '三',
				'wds.thu': '四',
				'wds.fri': '五',
				'wds.sat': '六',
			},
			en: {
				'name': 'Usage quota',
				'subtitle': 'Token usage per model and session, priced by hour-of-week schedules',
				'description': 'Token usage per model and session, with peak and off-peak price schedules that turn usage into money.',
				'sidebar.noModel': 'This session has no selected model yet',
				'title.heatmap': 'Activity heatmap',
				'title.byModel': 'By model',
				'title.bySession': 'By session',
				'title.byProvider': 'Providers',
				'title.daily': 'Daily usage',
				'action.refresh': 'Refresh',
				'action.prices': 'Prices',
				'title.settings': 'Usage quota settings',
				'action.back': 'Back to usage',
				'action.save': 'Save prices',
				'action.reset': 'Discard changes',
				'action.addPeriod': 'Add period',
				'action.addModel': 'Add model',
				'action.delete': 'Delete',
				'action.clearModel': 'Clear this model',
				'action.removeModel': 'Remove model',
				'action.cancel': 'Cancel',
				'action.applyAll': 'Apply to all models',
				'action.close': 'Close',
				'kpi.total': 'Total tokens',
				'kpi.uncached': 'Uncached input',
				'kpi.output': 'Output',
				'kpi.cacheWrite': 'Cache write',
				'kpi.cacheHit': 'Cache hit rate',
				'kpi.cost': 'Estimated cost',
				'kpi.sessions': 'Sessions / models',
				'label.unpriced': 'Unpriced',
				'label.priced': 'Priced',
				'label.subagent': 'Subagent',
				'label.live': 'Live',
				'label.tokens': 'tokens',
				'label.requests': 'requests',
				'label.share': 'Share',
				'label.model': 'Model',
				'label.provider': 'Provider',
				'label.session': 'Session',
				'label.updated': 'Updated',
				'age.now': 'just now',
				'age.minutes': '{n}m ago',
				'age.hours': '{n}h ago',
				'age.days': '{n}d ago',
				'age.months': '{n}mo ago',
				'age.years': '{n}y ago',
				'label.allDay': 'All day',
				'label.preview': 'Week coverage preview',
				'label.estimate': 'Draft estimate',
				'label.savedEstimate': 'Saved estimate',
				'label.currency': 'per 1M tokens',
				'label.currencyCode': 'Currency',
				'label.timezone': 'Pricing time zone',
				'label.noUsageForModel': 'no usage',
				'label.modelsPartial': 'Some providers reported no models',
				'label.allDays': 'Every day',
				'label.weekdays': 'Weekdays',
				'label.weekend': 'Weekend',
				'period.peak': 'Peak',
				'period.offpeak': 'Off-peak',
				'label.draftDirty': 'Unsaved changes',
				'label.draftClean': 'Matches saved prices',
				'label.savedAt': 'Prices saved',
				'label.estimating': 'Estimating…',
				'label.saving': 'Saving…',
				'label.scope': 'Sidebar shows',
				'label.priceShape': 'Pricing shape',
				'label.max': 'Peak',
				'label.ofPeak': 'of peak',
				'label.noUsage': 'no usage',
				'label.lastWeek': 'prev ',
				'label.uncovered': 'Not covered',
				'label.noCharge': 'not billed',
				'label.registered': 'Models in DSH',
				'label.modelsLoading': 'Reading models…',
				'label.modelsEmpty': 'The host reports no model',
				'label.showing': 'Showing',
				'scope.session': 'This session',
				'scope.total': 'All sessions',
				'note.scope': 'Chooses what the sidebar row reports: this session counts only this session\u2019s usage for the model; all sessions sums that model across every session. Money always follows the model\u2019s time-of-week prices.',
				'note.composition': 'Bar = share of each model; colour = model, length = share',
				'action.manualModel': 'Type provider / model',
				'action.chooseModel': 'Pick a model',
				'error.models': 'Could not read the model catalog',
				'tip.total': 'Every session and model: all four token classes (uncached input + output + cache read + cache write). Cache writes count toward total tokens but are not priced.',
				'tip.uncached': 'Input tokens that missed the cache; billed at the input rate',
				'tip.output': 'Tokens the model generated, reasoning included',
				'tip.cacheHit': 'Cache read \u00f7 (cache read + uncached input)',
				'tip.cost': 'Estimated from each model\u2019s time-of-week prices; only uncached input, output and cache read are priced (cache writes are not priced); unpriced models are left out',
				'tip.sessions': 'Sessions included / distinct models seen',
				'tip.saveBlocked': 'Prices have not been read from the host yet; saving now would overwrite the price file',
				'tip.removeModel': 'Leaves this list; a model that already carries a price asks first',
				'tip.removeConfirm': 'This model already carries a price; confirming deletes it too',
				'desc.periods': 'Give one model different prices per weekday and time window — peak on workdays, off-peak at night. Every hour is billed by the period it falls in; hours no period covers cost nothing.',
				'desc.models': 'These models come from local session logs. Add a model by hand to price one you have not used yet.',
				'desc.daily': 'Daily tokens per model over the last 30 days.',
				'desc.dailyWeek': 'Daily tokens per model over the last 7 days.',
				'desc.dailyMonth': 'Daily tokens per model over the last 30 days.',
				'desc.heatmap': 'Activity across all models: weekday × hour for the week view, one year of days laid out by week for the month view.',
				'empty.sessions': 'No sessions to summarize yet.',
				'empty.models': 'No usage recorded yet.',
				'empty.days': 'Nothing recorded in the last 30 days.',
				'empty.selection': 'Pick a model on the left to start pricing it.',
				'error.snapshot': 'Could not read the usage snapshot',
				'error.prices': 'Could not read prices',
				'error.pricesUnreadable': 'The price file could not be read; saving is disabled and the original file is left untouched',
				'error.save': 'Save failed',
				'error.overlap': 'Overlapping periods',
				'error.time': 'Use HH:MM',
				'error.emptyWindow': 'Start and end must differ',
				'help.peak': 'Peak/off-peak template',
				'help.weekday': 'Weekdays only',
				'help.allday': 'Same price all day',
				'help.custom': 'Custom periods',
				'label.order': 'Order',
				'order.time': 'By time',
				'order.tokens': 'By tokens',
				'warn.omitted': 'Some sessions have no hour detail, or their hour detail was truncated; the missing part is priced at the model\u2019s first priced period',
				'warn.partial': 'Incomplete data (read failure, timeout or unfinished startup backfill); totals may be low',
				'warn.noSessionQuery': 'The host exposes no sessionQuery, so history cannot be aggregated',
				'archive.include': 'Include deleted',
				'archive.exclude': 'Live only',
				'label.archived': 'Archived',
				'label.deleted': 'Deleted',
				'tip.archive': 'Sessions still in the host log are counted in both modes; Include deleted only adds archived sessions that are no longer in the log.',
				'th.period': 'Period',
				'th.start': 'Start',
				'th.end': 'End',
				'th.rate.input': 'Input',
				'th.rate.output': 'Output',
				'th.rate.cacheRead': 'Cache read',
				'col.model': 'Model',
				'col.session': 'Session',
				'col.tokens': 'Tokens',
				'col.money': 'Cost',
				'col.requests': 'Requests',
				'col.sessions': 'Sessions',
				'col.share': 'Share',
				'col.provider': 'Provider',
				'col.io': 'Input / Output',
				'col.cacheHit': 'Cache hit',
				'col.totalToken': 'Total tokens',
				'label.items': 'items',
				'pager.total': '{total} rows',
				'pager.range': 'rows {from}-{to}',
				'pager.perPage': 'Per page',
				'pager.unit': '',
				'pager.jumpTo': 'Go to',
				'pager.pageUnit': 'page',
				'pager.prev': 'Prev',
				'pager.next': 'Next',
				'pager.of': 'Page {page} / {pages}',
				'tip.io': 'Input = uncached input + cache read; output = tokens the model generated; total tokens also include cache writes (not priced)',
				'tip.provider': 'Sum over every model of this provider; share uses all tokens on the page',
				'day.sun': 'Sun',
				'day.mon': 'Mon',
				'day.tue': 'Tue',
				'day.wed': 'Wed',
				'day.thu': 'Thu',
				'day.fri': 'Fri',
				'day.sat': 'Sat',
				'weekday.sun': 'Sun',
				'weekday.mon': 'Mon',
				'weekday.tue': 'Tue',
				'weekday.wed': 'Wed',
				'weekday.thu': 'Thu',
				'weekday.fri': 'Fri',
				'weekday.sat': 'Sat',
				'mode.week': 'Week',
				'mode.month': 'Month',
				'heat.weekCaption': 'All history by weekday and hour',
				'heat.monthCaption': 'Daily totals for the past year: one column per week, months on top',
				'wds.sun': 'Sun',
				'wds.mon': 'Mon',
				'wds.tue': 'Tue',
				'wds.wed': 'Wed',
				'wds.thu': 'Thu',
				'wds.fri': 'Fri',
				'wds.sat': 'Sat',
			},
		};

		/** @returns the browser language family used for local fallback text. */
		function languageFamily() {
			try {
				var value = typeof navigator === 'object' && navigator !== null && typeof navigator.language === 'string'
					? navigator.language.toLowerCase()
					: 'zh';
				return value.indexOf('zh') === 0 ? 'zh' : 'en';
			} catch (error) {
				return 'zh';
			}
		}

		/** Host translator installed by `apply`; `null` until then. */
		var hostTranslate = null;

		/**
		 * Install (or clear) the host's translator. `apply` binds it once when the
		 * locale service is available; tests may call it directly.
		 * @param translate - host translator, or a non-function to clear it.
		 */
		function setHostTranslate(translate) {
			hostTranslate = typeof translate === 'function' ? translate : null;
		}

		/**
		 * Translate one key with `{name}` interpolation.
		 * @param key - dictionary key.
		 * @param params - interpolation values.
		 * @returns the localized text.
		 */
		function t(key, params) {
			var text = null;
			if (typeof hostTranslate === 'function') {
				try {
					var fromHost = hostTranslate(key);
					if (typeof fromHost === 'string' && fromHost !== '' && fromHost !== key) text = fromHost;
				} catch (error) {
					text = null;
				}
			}
			if (text === null) {
				var dict = TEXT[languageFamily()] || TEXT.zh;
				text = typeof dict[key] === 'string' ? dict[key] : TEXT.zh[key];
			}
			if (text === undefined) return String(key);
			if (params === undefined) return text;
			return text.replace(/\{(\w+)\}/g, function (match, name) {
				return params[name] === undefined ? match : String(params[name]);
			});
		}

		//#endregion
		//#region shared (generated from lib/shared.js and lib/schedule.js)
/**
 * Constants the host half and the browser half must agree on.
 *
 * A client plugin cannot `import` a host module, so `scripts/build-client.mjs`
 * inlines this file into `client.js` by stripping the `export` keywords. That
 * is why everything here stays plain declarations: no imports, no `node:`
 * builtins, no environment reads at module scope.
 *
 * @module dsh-usage-quota/shared
 */

/** Session projection key. Deliberately namespaced against other plugins' units. */
const PROJECTION_KEY = 'usageQuotaByModel';

/** Routes served by the host half. */
const SNAPSHOT_PATH = '/api/usage-quota/snapshot';
const PRICES_PATH = '/api/usage-quota/prices';
const MODELS_PATH = '/api/usage-quota/models';

/** Days of history kept by the projection, archive and snapshot (364 + week alignment). */
const HISTORY_DAYS = 371;

/** Days shown by the per-model month line chart. */
const CHART_DAYS = 30;

/** Days shown by the per-model week line chart. */
const CHART_WEEK_DAYS = 7;

/** Format version of the price document. */
const PRICES_VERSION = 2;

/** Unit of every rate in the price document. */
const PRICES_UNIT = 'per-1M-tokens';

/** Currencies a price document may declare. */
const SUPPORTED_CURRENCIES = ['CNY', 'USD'];

/** Currency used when a document names none. */
const DEFAULT_CURRENCY = 'CNY';

/** Display symbol per supported currency. */
const CURRENCY_SYMBOLS = { CNY: '\u00a5', USD: '$' };

/**
 * Normalize a declared currency to one this bundle supports.
 * @param value - candidate currency code.
 * @returns the upper-case code, or `''` when it is not supported.
 */
function normalizeCurrency(value) {
	if (typeof value !== 'string') return '';
	const code = value.trim().toUpperCase();
	return SUPPORTED_CURRENCIES.indexOf(code) === -1 ? '' : code;
}

/**
 * Symbol a money amount is printed with.
 * @param code - currency code, possibly unsupported.
 * @returns the symbol, falling back to the default currency's.
 */
function currencySymbol(code) {
	const normalized = normalizeCurrency(code);
	return CURRENCY_SYMBOLS[normalized === '' ? DEFAULT_CURRENCY : normalized];
}

/**
 * The host's provider-usage field for one stored bucket.
 *
 * The host `TokenUsage` contract names the fields `inputTokens` /
 * `outputTokens` / `cacheReadTokens` / `cacheWriteTokens`; this bundle stores
 * them as `uncachedInput` / `output` / `cacheRead` / `cacheWrite` (the units
 * the price document uses). That translation exists once, here, so no other
 * file has to know both vocabularies.
 */
const TOKEN_BUCKETS = [
	{ field: 'inputTokens', bucket: 'uncachedInput' },
	{ field: 'outputTokens', bucket: 'output' },
	{ field: 'cacheReadTokens', bucket: 'cacheRead' },
	{ field: 'cacheWriteTokens', bucket: 'cacheWrite' },
];
/**
 * The pricing schedule and the calendar arithmetic both halves share.
 *
 * The host imports this module and `scripts/build-client.mjs` inlines it into
 * `client.js` by stripping the `export` keywords. One definition serves both
 * halves so host validation and browser pricing agree on every clock window,
 * weekday and calendar boundary.
 *
 * Rules for this file: pure functions only, no imports, no `node:` builtins, no
 * environment reads — and every export must stay safe to inline.
 *
 * @module dsh-usage-quota/schedule
 */

/** @param value - candidate. @returns the value zero-padded to two digits. */
function pad2(value) {
	return String(Math.trunc(Math.abs(value))).padStart(2, '0');
}

/**
 * Parse an `HH:MM` clock value; `24:00` is accepted as the end of day.
 * @param text - candidate value.
 * @returns minutes since midnight in `[0, 1440]`, or `null` when invalid.
 */
function parseClock(text) {
	if (typeof text !== 'string') return null;
	const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
	if (match === null) return null;
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
	if (minutes > 59) return null;
	if (hours === 24 && minutes === 0) return 1440;
	if (hours > 23) return null;
	return hours * 60 + minutes;
}

/**
 * Render minutes since midnight back to `HH:MM`.
 * @param value - minutes in `[0, 1440]`.
 * @returns the clock text.
 */
function formatClock(value) {
	const minutes = Math.max(0, Math.min(1440, Math.round(value)));
	return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/**
 * The interval a period claims on the weekday its window STARTS.
 * A window that crosses midnight runs to 24:00 here; its morning tail is
 * claimed on the following weekday by {@link tailInterval}.
 * @param period - normalized period or draft.
 * @param weekday - 0 = Sunday.
 * @returns `[from, to)` in minutes, or `null` when the weekday is not selected
 * or the window cannot be read.
 */
function headInterval(period, weekday) {
	if (period === null || typeof period !== 'object') return null;
	const days = Array.isArray(period.days) ? period.days : [];
	if (days.length > 0 && days.indexOf(weekday) === -1) return null;
	if (period.allDay === true) return [0, 1440];
	const start = parseClock(period.start);
	const end = parseClock(period.end);
	if (start === null || end === null || start === end) return null;
	return end > start ? [start, end] : [start, 1440];
}

/**
 * The interval a period claims on one weekday because a window STARTED the day
 * before and crossed midnight into it.
 * @param period - normalized period or draft.
 * @param weekday - 0 = Sunday.
 * @returns `[0, to)` in minutes, or `null` when nothing crosses in.
 */
function tailInterval(period, weekday) {
	if (period === null || typeof period !== 'object') return null;
	if (period.allDay === true) return null;
	const previous = (weekday + 6) % 7;
	const days = Array.isArray(period.days) ? period.days : [];
	if (days.length > 0 && days.indexOf(previous) === -1) return null;
	const start = parseClock(period.start);
	const end = parseClock(period.end);
	if (start === null || end === null || end >= start) return null;
	return [0, end];
}

/**
 * Does a period cover one hour-of-week slot? Hour granularity keeps the client
 * and the server in agreement without carrying minute histograms.
 * @param period - normalized period or draft.
 * @param weekday - 0 = Sunday.
 * @param hour - 0-23.
 * @returns whether the period claims that hour.
 */
function periodCovers(period, weekday, hour) {
	const midpoint = hour * 60 + 30;
	const head = headInterval(period, weekday);
	if (head !== null && midpoint >= head[0] && midpoint < head[1]) return true;
	const tail = tailInterval(period, weekday);
	return tail !== null && midpoint >= tail[0] && midpoint < tail[1];
}

/**
 * Detect overlapping periods for one model. Every period is expanded into the
 * per-weekday spans it actually claims (including midnight tails) before the
 * pairwise comparison, so a wrapping window is checked on both of its days.
 * @param periods - normalized periods or drafts.
 * @returns a conflicting pair of indexes, or `null`.
 */
function findOverlap(periods) {
	const list = Array.isArray(periods) ? periods : [];
	for (let weekday = 0; weekday < 7; weekday += 1) {
		const spans = [];
		for (let index = 0; index < list.length; index += 1) {
			const head = headInterval(list[index], weekday);
			if (head !== null) spans.push({ index, from: head[0], to: head[1] });
			const tail = tailInterval(list[index], weekday);
			if (tail !== null) spans.push({ index, from: tail[0], to: tail[1] });
		}
		for (let left = 0; left < spans.length; left += 1) {
			for (let right = left + 1; right < spans.length; right += 1) {
				if (spans[left].from < spans[right].to && spans[right].from < spans[left].to) {
					return [Math.min(spans[left].index, spans[right].index), Math.max(spans[left].index, spans[right].index)];
				}
			}
		}
	}
	return null;
}

/**
 * Route key used by both the projection state and the price document.
 * @param provider - provider id.
 * @param model - provider-owned model id.
 * @returns a stable key.
 */
function routeKeyOf(provider, model) {
	return `${provider}\u0000${model}`;
}

/**
 * Hour-of-week slot for one instant (0 = Sunday 00:00, matching `Date#getDay`),
 * in the host process's own time zone — the basis the projection buckets on.
 * @param time - epoch milliseconds.
 * @returns the slot index in `[0, 167]`.
 */
function slotOf(time) {
	const date = new Date(time);
	return date.getDay() * 24 + date.getHours();
}

/**
 * Host-local calendar day key for one instant.
 * @param time - epoch milliseconds.
 * @returns `YYYY-MM-DD`.
 */
function dayOf(time) {
	const date = new Date(time);
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Epoch milliseconds of one day key interpreted as UTC midnight — a calendar
 * anchor that never shifts with the reader's time zone.
 * @param day - `YYYY-MM-DD`.
 * @returns epoch milliseconds, or `null` when the key is malformed.
 */
function dayAnchor(day) {
	if (typeof day !== 'string') return null;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
	if (match === null) return null;
	const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	return Number.isFinite(time) ? time : null;
}

/**
 * Weekday of one day key, independent of the reader's time zone.
 * @param day - `YYYY-MM-DD`.
 * @returns the weekday, 0 = Sunday, or 0 for a malformed key.
 */
function weekdayOfDay(day) {
	const anchor = dayAnchor(day);
	return anchor === null ? 0 : new Date(anchor).getUTCDay();
}

/**
 * Move one day key by whole calendar days.
 * @param day - `YYYY-MM-DD`.
 * @param delta - days to add (negative moves back).
 * @returns the new key; the input when it cannot be parsed.
 */
function shiftDay(day, delta) {
	const anchor = dayAnchor(day);
	if (anchor === null) return day;
	const next = new Date(anchor + Math.trunc(delta) * 86_400_000);
	return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

/**
 * `count` consecutive day keys ending at `endDay`, oldest first.
 * @param endDay - `YYYY-MM-DD`.
 * @param count - how many keys.
 * @returns the keys.
 */
function dayWindow(endDay, count) {
	const total = Number.isInteger(count) && count > 0 ? count : 0;
	const days = [];
	for (let offset = total - 1; offset >= 0; offset -= 1) days.push(shiftDay(endDay, -offset));
	return days;
}

/** Cached `Intl.DateTimeFormat` instances, keyed by time zone. */
const zoneFormatters = new Map();

/**
 * One `Intl.DateTimeFormat` for a time zone, cached: building a formatter costs
 * far more than formatting with it, and the client calls this per render.
 * @param timeZone - IANA name.
 * @returns the formatter, or `null` when the zone is unusable here.
 */
function zoneFormatter(timeZone) {
	const cached = zoneFormatters.get(timeZone);
	if (cached !== undefined) return cached;
	let formatter = null;
	try {
		formatter = new Intl.DateTimeFormat('en-US', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		});
	} catch {
		formatter = null;
	}
	zoneFormatters.set(timeZone, formatter);
	return formatter;
}

/**
 * The host's IANA time zone name, when this runtime can name one.
 * @returns the zone name, or `''` when it is unknown.
 */
function hostTimeZone() {
	try {
		const resolved = new Intl.DateTimeFormat().resolvedOptions().timeZone;
		return typeof resolved === 'string' ? resolved : '';
	} catch {
		return '';
	}
}

/**
 * Calendar day key of one instant read in UTC, used for an offset fallback.
 * @param time - epoch milliseconds.
 * @returns `YYYY-MM-DD`.
 */
function utcDayKey(time) {
	const date = new Date(time);
	return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Calendar day key of one instant in a named time zone.
 *
 * The usage page must agree with the host about which day a token belongs to:
 * the host buckets history by ITS local day, so the browser renders windows and
 * labels in that same zone instead of its own.
 *
 * @param time - epoch milliseconds.
 * @param timeZone - an IANA zone name, the snapshot's `{ name, offsetMinutes }`
 * descriptor, or something unusable (then the reader's own day is used).
 * @returns `YYYY-MM-DD`.
 */
function zoneDayKey(time, timeZone) {
	const at = typeof time === 'number' && Number.isFinite(time) ? time : Date.now();
	const descriptor = timeZone !== null && typeof timeZone === 'object' ? timeZone : null;
	const name = typeof timeZone === 'string'
		? timeZone
		: (descriptor !== null && typeof descriptor.name === 'string' ? descriptor.name : '');
	if (name !== '') {
		const formatter = zoneFormatter(name);
		if (formatter !== null) {
			try {
				const parts = formatter.formatToParts(new Date(at));
				let year = '';
				let month = '';
				let day = '';
				for (const part of parts) {
					if (part.type === 'year') year = part.value;
					else if (part.type === 'month') month = part.value;
					else if (part.type === 'day') day = part.value;
				}
				if (year !== '' && month !== '' && day !== '') return `${year}-${pad2(Number(month))}-${pad2(Number(day))}`;
			} catch {
				// An unusable zone falls through to the offset, then to the local day.
			}
		}
	}
	// A runtime that cannot name its zone (or a zone this ICU build does not
	// know) still reported its offset, which is enough to place the instant.
	if (descriptor !== null && Number.isFinite(descriptor.offsetMinutes)) return utcDayKey(at + descriptor.offsetMinutes * 60_000);
	return dayOf(at);
}
		//#endregion

		//#region constants
		var NS = 'usage-quota';
		// `PROJECTION_KEY`, the three route paths, `PRICES_VERSION`, the currency
		// rules and `TOKEN_BUCKETS` arrive from the inlined `lib/shared.js` block
		// above, and the clock/day rules from `lib/schedule.js`: one definition per
		// concept, shared with the host half instead of copied by hand.
		var PRICES_STORAGE_KEY = 'dsh-usage-quota:prices:v2';
		var SCOPE_STORAGE_KEY = 'dsh-usage-quota:scope:v1';
		var ARCHIVE_STORAGE_KEY = 'dsh-usage-quota:archive:v1';
		var HEAT_STORAGE_KEY = 'dsh-usage-quota:heat:v1';
		var SPAN_STORAGE_KEY = 'dsh-usage-quota:span:v1';
		var MODEL_ORDER_STORAGE_KEY = 'dsh-usage-quota:modelOrder:v1';
		var SESSION_ORDER_STORAGE_KEY = 'dsh-usage-quota:sessionOrder:v1';
		var PAGE_SIZE_STORAGE_KEY = 'dsh-usage-quota:pageSize:v1';
		var PRICES_MODEL_STORAGE_KEY = 'dsh-usage-quota:pricesModel:v1';
		/** Accepted values of each remembered two-state choice. */
		var SCOPE_VALUES = ['session', 'total'];
		var ARCHIVE_VALUES = ['include', 'exclude'];
		var WEEK_MONTH_VALUES = ['week', 'month'];
		var ORDER_VALUES = ['time', 'tokens'];
		var ZERO_RATE = { input: 0, output: 0, cacheRead: 0 };
		/** The rates a user can price; one list feeds the math and the form. */
		var RATE_KEYS = ['input', 'output', 'cacheRead'];
		var DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
		/** Monday-first display order, the way a Chinese calendar reads a week. */
		var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
		/** Rows offered by the table pager. */
		var PAGE_SIZES = [4, 10, 20, 50, 100];
		/** Rows per page until the reader picks another size. */
		var DEFAULT_PAGE_SIZE = 4;

		/**
		 * Categorical chart palette.
		 *
		 * These are NOT brand aliases: `--dsw-alias-brand-primary` is the neutral
		 * text colour (near-white on the dark theme), so a data series painted with
		 * it disappeared into the card. The five state hues (success / business /
		 * warn / done / error) are real colours in both themes, and their mixes fill
		 * out eight distinguishable slots. `styles.js` declares the `--uq-series-*`
		 * custom properties this list points at, so the palette is theme-aware and
		 * lives in one place.
		 */
		var SERIES = [
			'var(--uq-series-0)',
			'var(--uq-series-1)',
			'var(--uq-series-2)',
			'var(--uq-series-3)',
			'var(--uq-series-4)',
			'var(--uq-series-5)',
			'var(--uq-series-6)',
			'var(--uq-series-7)',
		];

		/**
		 * The single hue the activity heatmap fades out from. One hue with an
		 * opacity ramp reads as intensity; a categorical palette does not.
		 */
		var HEAT_HUE = 'var(--uq-heat-hue)';
		//#endregion

		/** Short month names for the English calendar header. */
		var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
		//#region formatting

		/**
		 * The currency every money string is printed in, mirroring the price
		 * document's `currency` field. The document is the single source: changing
		 * it there changes the symbol here, and a save never rewrites it back.
		 */
		var activeCurrency = DEFAULT_CURRENCY;

		/**
		 * Remember the currency of the price document the page is showing.
		 * @param value - the document's `currency` field.
		 */
		function setActiveCurrency(value) {
			var code = normalizeCurrency(value);
			activeCurrency = code === '' ? DEFAULT_CURRENCY : code;
		}

		/**
		 * Format a token count compactly.
		 * @param value - token count.
		 * @returns the display text.
		 */
		function fmtTokens(value) {
			var number = typeof value === 'number' && Number.isFinite(value) ? value : 0;
			if (number >= 1e9) return (number / 1e9).toFixed(2) + 'B';
			if (number >= 1e6) return (number / 1e6).toFixed(2) + 'M';
			if (number >= 1e4) return (number / 1e3).toFixed(1) + 'k';
			if (number >= 1e3) return (number / 1e3).toFixed(2) + 'k';
			return String(Math.round(number));
		}

		/**
		 * The four token classes of one record as a plain-text line. Total usage
		 * includes cache writes, but only uncached input, output and cache read
		 * carry a price, so cache write is shown as a counted-only class.
		 * @param record - one token total record.
		 * @returns the display text.
		 */
		function bucketText(record) {
			var source = record === null || record === undefined ? {} : record;
			return [
				t('kpi.uncached') + ' ' + fmtTokens(source.uncachedInput || 0),
				t('kpi.output') + ' ' + fmtTokens(source.output || 0),
				t('th.rate.cacheRead') + ' ' + fmtTokens(source.cacheRead || 0),
				t('kpi.cacheWrite') + ' ' + fmtTokens(source.cacheWrite || 0),
			].join(' · ');
		}

		/**
		 * Format a money amount in the document's currency.
		 * @param value - amount in the document currency.
		 * @returns the display text.
		 */
		function fmtMoney(value) {
			var number = typeof value === 'number' && Number.isFinite(value) ? value : 0;
			var symbol = currencySymbol(activeCurrency);
			if (number === 0) return symbol + '0';
			if (Math.abs(number) < 0.01) return symbol + number.toFixed(4);
			if (Math.abs(number) < 1) return symbol + number.toFixed(3);
			if (Math.abs(number) < 1000) return symbol + number.toFixed(2);
			return symbol + number.toLocaleString(undefined, { maximumFractionDigits: 2 });
		}

		/** @param value - ratio in `[0,1]`. @returns a rounded percentage text. */
		function fmtPercent(value) {
			var number = typeof value === 'number' && Number.isFinite(value) ? value : 0;
			if (number > 0 && number < 0.001) return '<0.1%';
			return (number * 100).toFixed(1) + '%';
		}

		/**
		 * One guarded part-over-whole ratio, so every share on the page agrees.
		 * @param part - numerator.
		 * @param whole - denominator.
		 * @returns the ratio in `[0,1]`, or 0 when the whole is empty.
		 */
		function shareOf(part, whole) {
			var numerator = typeof part === 'number' && Number.isFinite(part) ? part : 0;
			var denominator = typeof whole === 'number' && Number.isFinite(whole) ? whole : 0;
			return denominator > 0 ? numerator / denominator : 0;
		}

		/**
		 * Format an age through the host's own relative-time rule, so the sidebar
		 * and the tables read the same way as every other DSH timestamp.
		 * @param value - epoch milliseconds.
		 * @returns the relative text, or an empty string.
		 */
		function fmtAge(value) {
			if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
			if (typeof P.relativeTime !== 'function') return fmtStamp(value);
			var age;
			try {
				age = P.relativeTime(value, Date.now());
			} catch (error) {
				return fmtStamp(value);
			}
			if (age === null || typeof age !== 'object' || typeof age.unit !== 'string') return fmtStamp(value);
			if (age.unit === 'now') return t('age.now');
			return t('age.' + age.unit, { n: age.n });
		}

		/**
		 * Format an epoch timestamp as `MM-DD HH:MM`.
		 * @param value - epoch milliseconds.
		 * @returns the display text, or an empty string.
		 */
		function fmtStamp(value) {
			if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
			var date = new Date(value);
			var month = String(date.getMonth() + 1).padStart(2, '0');
			var day = String(date.getDate()).padStart(2, '0');
			var hour = String(date.getHours()).padStart(2, '0');
			var minute = String(date.getMinutes()).padStart(2, '0');
			return month + '-' + day + ' ' + hour + ':' + minute;
		}

		/** @param day - `YYYY-MM-DD`. @returns `MM-DD`. */
		function fmtDay(day) {
			return typeof day === 'string' && day.length >= 10 ? day.slice(5) : String(day);
		}

		/**
		 * Format a month header for the year calendar.
		 * @param month - 1-12.
		 * @returns `11月` in Chinese, `Nov` in English.
		 */
		function fmtMonthShort(month) {
			var index = Math.min(Math.max(1, Math.round(Number(month) || 1)), 12) - 1;
			if (languageFamily() === 'zh') return (index + 1) + '月';
			return MONTH_SHORT[index];
		}

		/**
		 * Today's day key in the host's own day basis, which is the day the host
		 * bucketed history into. `zone` is the `timezone` object from the snapshot.
		 * @param zone - `{ name, offsetMinutes }` or `null`.
		 * @returns `YYYY-MM-DD`.
		 */
		function hostToday(zone) {
			return zoneDayKey(Date.now(), zone === null || zone === undefined ? null : zone);
		}

		/**
		 * How the host's day basis is shown to the reader.
		 * @param zone - `{ name, offsetMinutes }` or `null`.
		 * @returns the zone name, a `UTC±HH:MM` label, or `''` when the host
		 * reported no zone (an older host: the page then uses the local day and
		 * says nothing about a zone it does not know).
		 */
		function zoneLabel(zone) {
			if (zone === null || zone === undefined) return '';
			if (typeof zone.name === 'string' && zone.name !== '') return zone.name;
			if (typeof zone.offsetMinutes !== 'number' || !Number.isFinite(zone.offsetMinutes)) return '';
			var minutes = zone.offsetMinutes;
			var sign = minutes < 0 ? '-' : '+';
			var absolute = Math.abs(minutes);
			return 'UTC' + sign + pad2(Math.floor(absolute / 60)) + ':' + pad2(absolute % 60);
		}

		/**
		 * One caption fragment naming the pricing day basis.
		 * @param zone - `{ name, offsetMinutes }` or `null`.
		 * @returns ` · 计价时区 Asia/Shanghai`, or `''` when unknown.
		 */
		function zoneNote(zone) {
			var label = zoneLabel(zone);
			return label === '' ? '' : ' · ' + t('label.timezone') + ' ' + label;
		}

		//#endregion
		//#region pricing core
		// Pure pricing rules shared by the usage page, the sidebar, the price page
		// and the tests. Nothing here reads the DOM, text dictionary or clock: a
		// model entry's `periods` are the only source of rates. Hours no period
		// covers cost nothing; a legacy `default` field is ignored (the host's
		// normalizeDocument zeroes it when it saves).

		/**
		 * Positive numeric value of one rate field; anything else means zero.
		 * Draft entries store rates as text, stored entries as numbers.
		 * @param rate - rate-like record.
		 * @param field - `input`, `output` or `cacheRead`.
		 * @returns the non-negative finite number.
		 */
		function rateNumber(rate, field) {
			var raw = rate === null || rate === undefined ? undefined : rate[field];
			var number = typeof raw === 'number' ? raw : Number(raw);
			return Number.isFinite(number) && number > 0 ? number : 0;
		}

		/**
		 * Rate of one hour-of-week slot. An uncovered slot is free even when the
		 * document still carries a legacy non-zero `default`: periods are the only
		 * rates that bill.
		 * @param rules - model price entry.
		 * @param weekday - 0 = Sunday.
		 * @param hour - 0-23.
		 * @returns the matching period, or `ZERO_RATE` when none covers the slot.
		 */
		function rateFor(rules, weekday, hour) {
			if (rules === null || typeof rules !== 'object') return ZERO_RATE;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				if (periodCovers(periods[index], weekday, hour)) return periods[index];
			}
			return ZERO_RATE;
		}

		/**
		 * Flat rate standing in for a record that carries no hour bands: the first
		 * priced period (one with a positive rate), else the first declared period,
		 * else zero. A legacy `default` is never a fallback.
		 * @param rules - model price entry.
		 * @returns a rate record or `ZERO_RATE`, never `null`.
		 */
		function totalsRate(rules) {
			if (rules === null || typeof rules !== 'object') return ZERO_RATE;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				var period = periods[index];
				if (period === null || typeof period !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(period, RATE_KEYS[field]) > 0) return period;
				}
			}
			for (var first = 0; first < periods.length; first += 1) {
				if (periods[first] !== null && typeof periods[first] === 'object') return periods[first];
			}
			return ZERO_RATE;
		}

		/**
		 * Whether a model entry carries any non-zero rate in its periods. The
		 * legacy `default` field does not make a model priced.
		 * @param rules - model price entry.
		 * @returns whether any period rate is non-zero.
		 */
		function hasPrice(rules) {
			if (rules === null || typeof rules !== 'object') return false;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				var period = periods[index];
				if (period === null || typeof period !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(period, RATE_KEYS[field]) > 0) return true;
				}
			}
			return false;
		}

		/**
		 * Cost of one bucket set under one flat rate.
		 * @param buckets - `{uncachedInput, output, cacheRead}`.
		 * @param rate - rate record.
		 * @returns the amount.
		 */
		function costOfTotals(buckets, rate) {
			if (buckets === null || typeof buckets !== 'object') return 0;
			var total = 0;
			total += (buckets.uncachedInput || 0) * rateNumber(rate, 'input');
			total += (buckets.output || 0) * rateNumber(rate, 'output');
			total += (buckets.cacheRead || 0) * rateNumber(rate, 'cacheRead');
			return total / 1e6;
		}

		/**
		 * Per-entry cache of the 168 hourly slot prices derived from one price
		 * entry. Entries are immutable snapshots: a new document (or a new periods
		 * array) produces a new entry and therefore a fresh cache line.
		 */
		var slotRateCache = typeof WeakMap === 'function' ? new WeakMap() : null;
		/** @type {{builds: number, hits: number}} cache counters for regression tests. */
		var slotRateStats = { builds: 0, hits: 0 };

		/**
		 * Precompute one entry's rate for each of the 168 hour-of-week slots. This
		 * is the only place `periodCovers` runs for cost paths; pricing a band map
		 * is then three multiplications per band.
		 * @param rules - model price entry.
		 * @returns the 168 slot rates, or `null` for a non-object entry.
		 */
		function slotRatesFor(rules) {
			if (rules === null || typeof rules !== 'object') return null;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			if (slotRateCache !== null) {
				var cached = slotRateCache.get(rules);
				if (cached !== undefined && cached.periods === periods) {
					slotRateStats.hits += 1;
					return cached.slots;
				}
			}
			var slots = new Array(168);
			for (var slot = 0; slot < 168; slot += 1) {
				var weekday = Math.floor(slot / 24);
				var hour = slot % 24;
				var matched = rateFor(rules, weekday, hour);
				if (matched === ZERO_RATE) {
					slots[slot] = ZERO_RATE;
				} else {
					var input = rateNumber(matched, 'input');
					var output = rateNumber(matched, 'output');
					var cacheRead = rateNumber(matched, 'cacheRead');
					slots[slot] = input === 0 && output === 0 && cacheRead === 0
						? ZERO_RATE
						: { input: input, output: output, cacheRead: cacheRead };
				}
			}
			slotRateStats.builds += 1;
			if (slotRateCache !== null) slotRateCache.set(rules, { periods: periods, slots: slots });
			return slots;
		}

		/**
		 * Cost and token coverage of one hour-band map under one price entry.
		 * @param bands - `{ slot: [u,o,r,w] }`.
		 * @param rules - model price entry.
		 * @returns `{value, uncachedInput, output, cacheRead, entries}`.
		 */
		function bandSummary(bands, rules) {
			var summary = { value: 0, uncachedInput: 0, output: 0, cacheRead: 0, entries: 0 };
			if (bands === null || typeof bands !== 'object') return summary;
			var slots = slotRatesFor(rules);
			if (slots === null) return summary;
			var total = 0;
			for (var slot in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, slot)) continue;
				var value = bands[slot];
				if (!Array.isArray(value) || value.length !== 4) continue;
				var index = Number(slot);
				if (!Number.isInteger(index) || index < 0 || index > 167) continue;
				var rate = slots[index];
				var uncachedInput = Number(value[0]) || 0;
				var output = Number(value[1]) || 0;
				var cacheRead = Number(value[2]) || 0;
				total += uncachedInput * rate.input + output * rate.output + cacheRead * rate.cacheRead;
				summary.uncachedInput += uncachedInput;
				summary.output += output;
				summary.cacheRead += cacheRead;
				summary.entries += 1;
			}
			summary.value = total / 1e6;
			return summary;
		}

		/**
		 * Cost of an hour-of-week band map under one schedule.
		 * @param bands - `{ slot: [u,o,r,w] }`.
		 * @param rules - model price entry.
		 * @returns the amount.
		 */
		function costOfBands(bands, rules) {
			return bandSummary(bands, rules).value;
		}

		/**
		 * Money for one model record under one price entry.
		 *
		 * The bands only carry the tokens of records that had hour detail. Any
		 * part of the record's totals the bands do not cover — an old session with
		 * no bands, or a session whose bands were dropped by the payload cap — is
		 * priced from the first priced period instead, and the result is marked
		 * `exact:false` so callers warn that the figure is an estimate.
		 * @param rules - the model's price entry, or `null`.
		 * @param record - bucket totals (`uncachedInput`/`output`/`cacheRead`).
		 * @param bands - optional hour-of-week bands; omitted means "use the record's".
		 * @returns `null` when the model is unpriced, else `{value, exact}`.
		 */
		function moneyOf(rules, record, bands) {
			if (rules === null || rules === undefined || !hasPrice(rules)) return null;
			var source = record !== null && typeof record === 'object' ? record : {};
			var map = bands !== undefined
				? bands
				: (source.bands !== null && typeof source.bands === 'object' ? source.bands : null);
			var covered = bandSummary(map, rules);
			var missingInput = Math.max(0, (Number(source.uncachedInput) || 0) - covered.uncachedInput);
			var missingOutput = Math.max(0, (Number(source.output) || 0) - covered.output);
			var missingCache = Math.max(0, (Number(source.cacheRead) || 0) - covered.cacheRead);
			var value = covered.value;
			var fallback = missingInput > 0 || missingOutput > 0 || missingCache > 0;
			if (fallback) {
				var rate = totalsRate(rules);
				value += costOfTotals({ uncachedInput: missingInput, output: missingOutput, cacheRead: missingCache }, rate);
			}
			return { value: value, exact: covered.entries > 0 && !fallback };
		}

		/**
		 * Sum a list of band maps into one.
		 * @param target - accumulator map.
		 * @param bands - source map.
		 */
		function mergeBands(target, bands) {
			if (bands === null || typeof bands !== 'object') return;
			for (var slot in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, slot)) continue;
				var value = bands[slot];
				if (!Array.isArray(value) || value.length !== 4) continue;
				var current = target[slot] || [0, 0, 0, 0];
				target[slot] = [
					current[0] + value[0],
					current[1] + value[1],
					current[2] + value[2],
					current[3] + value[3],
				];
			}
		}

		/**
		 * Validate one draft document before it is sent.
		 * @param doc - draft document with string rates.
		 * @returns `{ok:true}` or `{ok:false, error, key, index}`.
		 */
		function validateDraft(doc) {
			var models = doc !== null && typeof doc === 'object' && doc.models !== null && typeof doc.models === 'object'
				? doc.models
				: {};
			for (var key in models) {
				if (!Object.prototype.hasOwnProperty.call(models, key)) continue;
				var entry = models[key];
				var periods = entry !== null && typeof entry === 'object' && Array.isArray(entry.periods) ? entry.periods : [];
				for (var index = 0; index < periods.length; index += 1) {
					var period = periods[index];
					if (period === null || typeof period !== 'object') continue;
					if (period.allDay === true) continue;
					var start = parseClock(period.start);
					var end = parseClock(period.end);
					if (start === null || end === null) return { ok: false, error: 'error.time', key: key, index: index };
					if (start === end) return { ok: false, error: 'error.emptyWindow', key: key, index: index };
				}
				var overlap = findOverlap(periods);
				if (overlap !== null) return { ok: false, error: 'error.overlap', key: key, index: overlap[0] };
			}
			return { ok: true };
		}

		/**
		 * @param days - draft weekday list.
		 * @param expected - weekday list of a template.
		 * @returns whether the two list the same days.
		 */
		function sameDays(days, expected) {
			var left = Array.isArray(days) ? days.slice().sort() : [];
			var right = expected.slice().sort();
			if (left.length !== right.length) return false;
			for (var index = 0; index < left.length; index += 1) {
				if (left[index] !== right[index]) return false;
			}
			return true;
		}

		/**
		 * Which template the draft's periods currently match.
		 * `allday` — one all-day period; `weekday` — all-day workdays + weekend;
		 * `peak` — workday 09:00-18:00 + off-peak 18:00-09:00; anything else `null`.
		 * @param periods - draft periods.
		 * @returns `'allday'`, `'weekday'`, `'peak'`, or `null` for a custom set.
		 */
		function modeOf(periods) {
			if (!Array.isArray(periods) || periods.length === 0) return null;
			if (periods.length === 1) {
				return periods[0] !== null && typeof periods[0] === 'object'
					&& periods[0].allDay === true && sameDays(periods[0].days, []) ? 'allday' : null;
			}
			var timed = function (period, days, start, end) {
				return period !== null && typeof period === 'object' && period.allDay !== true && sameDays(period.days, days)
					&& String(period.start) === start && String(period.end) === end;
			};
			if (periods.length === 2) {
				if (periods[0] !== null && typeof periods[0] === 'object' && periods[1] !== null && typeof periods[1] === 'object'
					&& periods[0].allDay === true && periods[1].allDay === true) {
					return sameDays(periods[0].days, [1, 2, 3, 4, 5]) && sameDays(periods[1].days, [0, 6]) ? 'weekday' : null;
				}
				return timed(periods[0], [1, 2, 3, 4, 5], '09:00', '18:00') && timed(periods[1], [], '18:00', '09:00')
					? 'peak'
					: null;
			}
			return null;
		}

		/**
		 * Text one rate field shows in its box. Zero is an empty box with a grey
		 * `0` placeholder, so a rate can be typed straight in instead of deleting
		 * a pre-filled zero first; an empty box still means zero everywhere else
		 * (`rateNumber('')` is 0), so the stored document is unchanged.
		 * @param value - draft rate record.
		 * @param field - rate field name.
		 * @returns the text for the input.
		 */
		function rateText(value, field) {
			var number = rateNumber(value, field);
			return number > 0 ? String(number) : '';
		}

		/**
		 * Numeric copy of one rate-like record, with invalid/negative values as 0.
		 * @param value - draft or stored rate record.
		 * @returns `{input, output, cacheRead}` numbers.
		 */
		function numericRates(value) {
			var source = value !== null && typeof value === 'object' ? value : {};
			return {
				input: rateNumber(source, 'input'),
				output: rateNumber(source, 'output'),
				cacheRead: rateNumber(source, 'cacheRead'),
			};
		}

		/**
		 * Whether one draft entry carries any positive rate in its periods.
		 * @param entry - draft model entry, or `undefined`.
		 * @returns whether clearing it would drop a price.
		 */
		function draftEntryHasPrice(entry) {
			if (entry === null || typeof entry !== 'object') return false;
			if (hasPrice(entry)) return true;
			var periods = Array.isArray(entry.periods) ? entry.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				var period = periods[index];
				if (period === null || typeof period !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(period, RATE_KEYS[field]) > 0) return true;
				}
			}
			return false;
		}

		/**
		 * Whether deleting a price row must ask first: a drafted price or an
		 * already saved price would otherwise disappear without confirmation.
		 * @param draftEntry - the row's draft entry, if any.
		 * @param savedEntry - the row's saved entry, if any.
		 * @returns whether a confirmation is required.
		 */
		function shouldConfirmRemove(draftEntry, savedEntry) {
			if (draftEntryHasPrice(draftEntry)) return true;
			return savedEntry !== null && savedEntry !== undefined && typeof savedEntry === 'object' && hasPrice(savedEntry) === true;
		}

		/**
		 * Whether the save button may be pressed: the real document must have been
		 * read, no save or reload may be in flight, and the draft must differ.
		 * @param record - the prices store record.
		 * @param dirty - whether the draft differs from the saved document.
		 * @returns whether saving is allowed.
		 */
		function canSavePrices(record, dirty) {
			if (record === null || record === undefined || typeof record !== 'object') return false;
			return record.loaded === true && record.status !== 'saving' && record.status !== 'loading' && dirty === true;
		}

		/** @returns slot-rate cache counters (a copy) for regression tests. */
		function pricingCacheStats() {
			return { builds: slotRateStats.builds, hits: slotRateStats.hits };
		}

		//#endregion
		//#region pricing draft
		// Draft editing helpers for the price page. The pure pricing rules live
		// in pricing-core.js; this region turns stored documents into editable
		// text drafts and back into the numeric payload the host accepts.

		/** Draft period ids stay unique while several are created in one click. */
		var draftPeriodSeq = 0;

		/**
		 * Build one detached draft period.
		 * @param kind - id prefix naming the template slot.
		 * @param label - display label.
		 * @param days - weekday list; empty means every day.
		 * @param allDay - whether the window covers the whole day.
		 * @param start - `HH:MM` for a timed window.
		 * @param end - `HH:MM` for a timed window.
		 * @param rates - source rates; a missing record means zero.
		 * @returns the draft period.
		 */
		function draftPeriod(kind, label, days, allDay, start, end, rates) {
			draftPeriodSeq += 1;
			return {
				id: kind + '-' + draftPeriodSeq.toString(36),
				label: label,
				days: days.slice(),
				allDay: allDay,
				start: start,
				end: end,
				input: rateText(rates, 'input'),
				output: rateText(rates, 'output'),
				cacheRead: rateText(rates, 'cacheRead'),
			};
		}

		/**
		 * One caption for a draft period: which weekdays it covers and its hours.
		 * The coverage grid colours cells by period, so this is the key to them.
		 * @param period - draft period.
		 * @returns the caption text.
		 */
		function periodRangeText(period) {
			var days = Array.isArray(period.days) ? period.days.slice() : [];
			days.sort(function (left, right) {
				return WEEK_ORDER.indexOf(left) - WEEK_ORDER.indexOf(right);
			});
			var dayText = days.length === 0 || days.length === 7
				? t('label.allDays')
				: days.map(function (weekday) {
					return t('day.' + DAY_KEYS[weekday]);
				}).join('');
			if (period.allDay === true) return dayText + ' · ' + t('label.allDay');
			return dayText + ' · ' + (period.start || '00:00') + '–' + (period.end || '24:00');
		}

		/**
		 * @param value - stored model entry.
		 * @returns a detached copy for editing. Periods are the only rates: a
		 * stored legacy `default` is folded into an all-day period only when the
		 * entry has no periods, and the saved payload always writes `default` as
		 * zero (the field remains for schema compatibility only).
		 */
		function cloneEntry(value) {
			var source = value !== null && typeof value === 'object' ? value : {};
			var fallback = source.default !== null && typeof source.default === 'object' ? source.default : {};
			var periods = Array.isArray(source.periods) ? source.periods : [];
			var drafts = periods.map(function (period, index) {
				return {
					id: typeof period.id === 'string' && period.id !== '' ? period.id : 'p' + (index + 1),
					label: typeof period.label === 'string' ? period.label : '',
					days: Array.isArray(period.days) ? period.days.slice() : [],
					allDay: period.allDay === true,
					start: typeof period.start === 'string' ? period.start : '09:00',
					end: typeof period.end === 'string' ? period.end : '18:00',
					input: rateText(period, 'input'),
					output: rateText(period, 'output'),
					cacheRead: rateText(period, 'cacheRead'),
				};
			});
			if (drafts.length === 0) {
				drafts.push(draftPeriod('allday', t('label.allDay'), [], true, '00:00', '24:00', fallback));
			}
			return {
				default: { input: '0', output: '0', cacheRead: '0' },
				periods: drafts,
			};
		}

		/**
		 * Currency a document declares, normalized to one this build supports.
		 * @param doc - stored or draft document.
		 * @returns the currency code, never empty.
		 */
		function codeOf(doc) {
			var declared = normalizeCurrency(doc === null || doc === undefined ? '' : doc.currency);
			return declared === '' ? DEFAULT_CURRENCY : declared;
		}

		/** @param doc - stored document. @returns a detached draft document. */
		function cloneDraft(doc) {
			var models = doc !== null && typeof doc === 'object' && doc.models !== null && typeof doc.models === 'object'
				? doc.models
				: {};
			var draft = { version: PRICES_VERSION, currency: codeOf(doc), unit: PRICES_UNIT, models: {} };
			for (var key in models) {
				if (!Object.prototype.hasOwnProperty.call(models, key)) continue;
				draft.models[key] = cloneEntry(models[key]);
			}
			return draft;
		}

		/**
		 * @param doc - draft document.
		 * @returns a payload the host validator accepts. `default` is always zero;
		 * only `periods` carry rates.
		 */
		function draftPayload(doc) {
			var models = {};
			for (var key in doc.models) {
				if (!Object.prototype.hasOwnProperty.call(doc.models, key)) continue;
				var entry = doc.models[key];
				models[key] = {
					default: numericRates(entry.default),
					periods: (Array.isArray(entry.periods) ? entry.periods : []).map(function (period) {
						return {
							id: period.id,
							label: period.label,
							days: Array.isArray(period.days) ? period.days.slice() : [],
							allDay: period.allDay === true,
							start: period.start,
							end: period.end,
							...numericRates(period),
						};
					}),
				};
			}
			return { version: PRICES_VERSION, currency: codeOf(doc), unit: PRICES_UNIT, models: models };
		}

		/**
		 * Localized labels of the price page's manual add-model inputs: the
		 * placeholder and the screen-reader name for provider and model.
		 * @returns `{provider, model}` text in the active language.
		 */
		function manualModelLabels() {
			return { provider: t('label.provider'), model: t('label.model') };
		}

		//#endregion
		//#region usage core
		// The money path over one snapshot and one price document: pure, shared by
		// the usage page and the sidebar, and importable by tests without a DOM.

		/** Fallback palette when a caller does not pass the themed series list. */
		var DEFAULT_SERIES = [
			'var(--uq-series-0)', 'var(--uq-series-1)', 'var(--uq-series-2)', 'var(--uq-series-3)',
			'var(--uq-series-4)', 'var(--uq-series-5)', 'var(--uq-series-6)', 'var(--uq-series-7)',
		];

		/**
		 * Aggregate per-model bands and per-session cost out of the snapshot. This
		 * is the page's only money path: the sidebar total, the model table, the
		 * session table and the provider card all read what it computed.
		 *
		 * Mixed histories are priced honestly: bands cover the sessions that have
		 * hour detail, every remaining token (old sessions without bands, or bands
		 * dropped by the host's payload cap) is priced at the model's first priced
		 * period and marks the model and the warning as an estimate.
		 * @param snapshot - corpus snapshot.
		 * @param doc - price document.
		 * @param series - optional palette; defaults to the bundled series colours.
		 * @returns derived view data.
		 */
		function deriveUsage(snapshot, doc, series) {
			var palette = Array.isArray(series) && series.length > 0 ? series : DEFAULT_SERIES;
			var source = snapshot !== null && typeof snapshot === 'object' ? snapshot : {};
			var models = Array.isArray(source.models) ? source.models : [];
			var sessions = Array.isArray(source.sessions) ? source.sessions : [];
			var priceModels = doc !== null && doc !== undefined && doc.models !== null && doc.models !== undefined ? doc.models : {};
			var bands = {};
			var results = [];
			var colors = {};
			var bandsOmitted = false;
			sessions.forEach(function (session) {
				if (session === null || typeof session !== 'object') return;
				if (session.bandsOmitted === true) bandsOmitted = true;
				var sessionModels = Array.isArray(session.models) ? session.models : [];
				sessionModels.forEach(function (model) {
					if (model === null || typeof model !== 'object') return;
					if (model.bands !== null && model.bands !== undefined) {
						var target = bands[model.key];
						if (target === undefined) target = bands[model.key] = {};
						mergeBands(target, model.bands);
					}
				});
			});
			var money = 0;
			var priced = 0;
			var fallbackModel = false;
			models.forEach(function (model) {
				if (model === null || typeof model !== 'object') return;
				var rules = priceModels[model.key] || null;
				var modelBands = bands[model.key] || {};
				var modelCost = moneyOf(rules, model, modelBands);
				if (modelCost !== null) {
					priced += 1;
					money += modelCost.value;
					if (!modelCost.exact) fallbackModel = true;
				}
				results.push({
					model: model,
					rules: rules,
					bands: modelBands,
					money: modelCost === null ? null : modelCost.value,
					// Whether this one model's figure came from hour bands alone or
					// also from a flat fallback rate: the warning is per model.
					exact: modelCost === null || modelCost.exact,
					// One colour per model, resolved here so the composition bar, the
					// daily chart and every share track paint the same model the same
					// way. The palette is assigned by position in `snapshot.models`,
					// which is the order all three surfaces already read.
					color: palette[results.length % palette.length],
				});
			});
			results.forEach(function (row) {
				colors[row.model.key] = row.color;
			});
			var fallbackSession = false;
			var sessionRows = sessions.map(function (session) {
				var sessionMoney = null;
				var complete = true;
				var allExact = true;
				var cost = 0;
				var sessionModels = session !== null && typeof session === 'object' && Array.isArray(session.models) ? session.models : [];
				sessionModels.forEach(function (model) {
					if (model === null || typeof model !== 'object') return;
					var modelCost = moneyOf(priceModels[model.key] || null, model);
					if (modelCost === null) {
						complete = false;
						return;
					}
					cost += modelCost.value;
					if (!modelCost.exact) allExact = false;
				});
				if (complete) sessionMoney = cost;
				if (complete && !allExact) fallbackSession = true;
				return { session: session, money: sessionMoney, exact: complete && allExact };
			});
			return {
				models: results,
				sessions: sessionRows,
				money: money,
				priced: priced,
				// `exact` is false whenever any priced model or priced session needed
				// the flat fallback or the host flagged omitted hour bands.
				partialMoney: fallbackModel || fallbackSession || bandsOmitted || source.bandsDropped === true,
				bands: bands,
				// Model key → series colour, for the session rows: a session draws its
				// own models inside one track, so it must ask what each key is painted.
				colors: colors,
			};
		}

		/**
		 * Price-page estimate for one model entry over the whole snapshot. Missing
		 * hour detail is priced with the same fallback as `deriveUsage`, so a
		 * model without bands shows an estimate instead of a dash and a mixed
		 * model's estimate agrees with its usage row.
		 * @param snapshot - corpus snapshot.
		 * @param key - route key.
		 * @param entry - draft or saved price entry (string or numeric rates).
		 * @returns `{value, exact}`, or `null` when the entry carries no price.
		 */
		function estimateModel(snapshot, key, entry) {
			if (entry === null || entry === undefined || snapshot === null || snapshot === undefined) return null;
			var periods = Array.isArray(entry.periods) ? entry.periods : [];
			var numeric = {
				periods: periods.map(function (period) {
					var rates = numericRates(period);
					var copy = {};
					for (var name in period) {
						if (Object.prototype.hasOwnProperty.call(period, name)) copy[name] = period[name];
					}
					copy.input = rates.input;
					copy.output = rates.output;
					copy.cacheRead = rates.cacheRead;
					return copy;
				}),
			};
			var aggregated = {};
			var totals = { uncachedInput: 0, output: 0, cacheRead: 0 };
			var sessions = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
			sessions.forEach(function (session) {
				if (session === null || typeof session !== 'object' || !Array.isArray(session.models)) return;
				session.models.forEach(function (model) {
					if (model === null || typeof model !== 'object' || model.key !== key) return;
					totals.uncachedInput += Number(model.uncachedInput) || 0;
					totals.output += Number(model.output) || 0;
					totals.cacheRead += Number(model.cacheRead) || 0;
					if (model.bands !== null && model.bands !== undefined) mergeBands(aggregated, model.bands);
				});
			});
			return moneyOf(numeric, totals, aggregated);
		}

		//#endregion
		//#region stores

		/**
		 * The host's snapshot store: one value, one subscriber list, and exactly the
		 * shape `useSyncExternalStore` asks for. A build without the module falls
		 * back to a local copy of the same three methods, so no page loses its
		 * reactivity.
		 * @param initial - first value.
		 * @returns `{getSnapshot, subscribe, set}`.
		 */
		var createSnapshotStore = (function () {
			var kit = null;
			try {
				kit = require('@deepseek-ai/dsh-client-store');
			} catch (error) {
				kit = null;
			}
			if (kit !== null && kit !== undefined && typeof kit.createSnapshotStore === 'function') return kit.createSnapshotStore;
			return function localSnapshotStore(initial) {
				var value = initial;
				var listeners = new Set();
				return {
					getSnapshot: function () {
						return value;
					},
					subscribe: function (listener) {
						listeners.add(listener);
						return function () {
							listeners.delete(listener);
						};
					},
					set: function (next) {
						if (next === value) return;
						value = next;
						listeners.forEach(function (listener) {
							listener();
						});
					},
				};
			};
		})();

		/**
		 * Replace some fields of the record a snapshot store holds, notifying only
		 * when a field really changed.
		 * @param store - snapshot store holding a record.
		 * @param patch - fields to replace.
		 */
		function patchRecord(store, patch) {
			var current = store.getSnapshot();
			var next = null;
			for (var key in patch) {
				if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
				if (current[key] === patch[key]) continue;
				if (next === null) {
					next = {};
					for (var field in current) {
						if (Object.prototype.hasOwnProperty.call(current, field)) next[field] = current[field];
					}
				}
				next[key] = patch[key];
			}
			if (next !== null) store.set(next);
		}

		/** Sidebar-facing live value of the open session's model. */
		var trackerStore = createSnapshotStore({
			hasModel: false,
			sessionId: null,
			provider: null,
			model: null,
			total: 0,
			buckets: null,
			bands: null,
			bandCount: 0,
			title: null,
		});

		/** @param listener - change callback. @returns an unsubscribe function. */
		function trackerSubscribe(listener) {
			return trackerStore.subscribe(listener);
		}

		/** @returns the current tracker value. */
		function trackerSnapshot() {
			return trackerStore.getSnapshot();
		}

		/**
		 * Publish the open session's model usage; identical values are ignored so
		 * the sidebar does not re-render on every streamed token.
		 * @param next - next value.
		 */
		function trackerSet(next) {
			var current = trackerStore.getSnapshot();
			if (current.hasModel === next.hasModel
				&& current.sessionId === next.sessionId
				&& current.provider === next.provider
				&& current.model === next.model
				&& current.total === next.total
				&& current.title === next.title
				&& current.bandCount === next.bandCount) {
				return;
			}
			trackerStore.set(next);
		}

		/**
		 * Price document store.
		 *
		 * `loaded` is what makes the price page honest: until the host has answered
		 * once for this page view, the draft is built from the local cache or an
		 * empty document, and saving it would overwrite the real file with numbers
		 * the user never saw.
		 */
		var pricesStore = createSnapshotStore({ doc: null, status: 'idle', error: null, errorCode: null, file: null, loaded: false });

		/** @param listener - change callback. @returns an unsubscribe function. */
		function pricesSubscribe(listener) {
			return pricesStore.subscribe(listener);
		}

		/** @returns the current price document (never `null` after bootstrap). */
		function pricesSnapshot() {
			return pricesStore.getSnapshot().doc;
		}

		/** @returns the whole price record: document, status, error and file path. */
		function pricesRecord() {
			return pricesStore.getSnapshot();
		}

		/**
		 * Patch the price record and keep the money formatter on the same currency
		 * the document declares.
		 * @param patch - partial store patch.
		 */
		function pricesPatch(patch) {
			if (patch.doc !== undefined) setActiveCurrency(patch.doc === null ? DEFAULT_CURRENCY : patch.doc.currency);
			patchRecord(pricesStore, patch);
		}

		/** @returns an empty price document. */
		function emptyDoc() {
			return { version: PRICES_VERSION, currency: DEFAULT_CURRENCY, unit: PRICES_UNIT, models: {} };
		}

		/** @returns the localStorage handle, or `null` when unavailable. */
		function storage() {
			try {
				return typeof localStorage === 'object' && localStorage !== null ? localStorage : null;
			} catch (error) {
				return null;
			}
		}

		/** Bootstrap the price document from the local cache, then from the host. */
		function bootstrapPrices() {
			var store = storage();
			if (store !== null) {
				try {
					var cached = store.getItem(PRICES_STORAGE_KEY);
					if (typeof cached === 'string' && cached !== '') {
						var parsed = JSON.parse(cached);
						if (parsed !== null && typeof parsed === 'object' && parsed.models !== null && typeof parsed.models === 'object') {
							pricesPatch({ doc: parsed });
						}
					}
				} catch (error) {
					// A corrupt cache only costs one round trip.
				}
			}
			if (pricesRecord().doc === null) pricesPatch({ doc: emptyDoc() });
			void loadPrices();
		}

		/**
		 * One JSON round trip with the shared accept header, a bounded wait and a
		 * tolerant body read.
		 *
		 * The deadline bounds the wait so a host that never answers (a stalled
		 * build, a dropped socket) cannot leave the page in a permanent loading
		 * state that also disables the refresh button.
		 * @param path - request path.
		 * @param init - optional fetch init.
		 * @returns `{ok, data}`; `data` is `null` when the body was not JSON.
		 */
		async function requestJson(path, init) {
			var options = init === undefined ? { headers: { accept: 'application/json' } } : {};
			if (init !== undefined) {
				for (var key in init) {
					if (Object.prototype.hasOwnProperty.call(init, key)) options[key] = init[key];
				}
			}
			// A deadline needs a host that has one; without it the request is still
			// bounded by the service worker/socket, so the guard is best-effort.
			if (typeof AbortSignal === 'function' && typeof AbortSignal.timeout === 'function') {
				options.signal = AbortSignal.timeout(15000);
			}
			var response = await fetch(path, options);
			var data = null;
			try {
				data = await response.json();
			} catch (error) {
				data = null;
			}
			return { ok: response.ok === true, data: data };
		}

		/**
		 * Cache the price document locally so the page paints before the host answers.
		 * @param doc - price document.
		 */
		function cachePrices(doc) {
			var store = storage();
			if (store === null) return;
			try {
				store.setItem(PRICES_STORAGE_KEY, JSON.stringify(doc));
			} catch (error) {
				// Quota failures are not fatal for a cache.
			}
		}

		/**
		 * Fetch the host's price document.
		 * Only HTTP 2xx + `{ok:true, doc}` marks the store `loaded`. A corrupt or
		 * unreadable file (HTTP 422 `{ok:false,error:'prices-unreadable'}`) leaves
		 * `loaded:false`, exposes a localized error and never replaces the document
		 * with a fabricated empty table, so saving stays disabled until a read
		 * succeeds.
		 * @returns whether the read produced a document.
		 */
		async function loadPrices() {
			pricesPatch({ status: 'loading', error: null, errorCode: null });
			try {
				var result = await requestJson(PRICES_PATH);
				var payload = result.data;
				if (result.ok === true && payload !== null && typeof payload === 'object' && payload.ok === true
					&& payload.doc !== null && typeof payload.doc === 'object') {
					pricesPatch({
						doc: payload.doc,
						status: 'ready',
						error: null,
						errorCode: null,
						loaded: true,
						file: typeof payload.file === 'string' ? payload.file : pricesRecord().file,
					});
					cachePrices(payload.doc);
					return true;
				}
				var code = payload !== null && typeof payload === 'object' && typeof payload.error === 'string' ? payload.error : null;
				pricesPatch({
					status: 'error',
					error: code === 'prices-unreadable' ? 'error.pricesUnreadable' : 'error.prices',
					errorCode: code,
					loaded: false,
				});
				return false;
			} catch (error) {
				pricesPatch({ status: 'error', error: 'error.prices', errorCode: null, loaded: false });
				return false;
			}
		}

		/** In-flight save: concurrent callers share one PUT and one result. */
		var savePricesInFlight = null;

		/**
		 * Persist one draft price document. Only one PUT may be in flight: a
		 * second call (double click, two handlers) joins the running save instead
		 * of sending another body. The in-flight slot clears when the request
		 * settles, so a failed save can be retried and a later edit can save again.
		 * @param payload - host-shaped price document.
		 * @returns `{ok:true}` or `{ok:false, error, detail}`.
		 */
		function savePrices(payload) {
			if (savePricesInFlight !== null) return savePricesInFlight;
			var run = (async function () {
				pricesPatch({ status: 'saving', error: null, errorCode: null });
				try {
					var result = await requestJson(PRICES_PATH, {
						method: 'PUT',
						headers: {
							'content-type': 'application/json',
							'x-usage-quota-action': 'save',
						},
						body: JSON.stringify(payload),
					});
					var data = result.data;
					if (result.ok === true && data !== null && typeof data === 'object' && data.ok === true) {
						if (data.doc !== null && typeof data.doc === 'object') {
							pricesPatch({ doc: data.doc, status: 'ready', error: null, errorCode: null, loaded: true });
							cachePrices(data.doc);
						} else {
							await loadPrices();
						}
						return { ok: true };
					}
					var code = data !== null && typeof data === 'object' && typeof data.error === 'string' ? data.error : null;
					var unreadable = code === 'prices-unreadable';
					pricesPatch({
						status: 'error',
						error: unreadable ? 'error.pricesUnreadable' : 'error.save',
						errorCode: code,
						loaded: unreadable ? false : pricesRecord().loaded === true,
					});
					return {
						ok: false,
						error: code === null || code === '' ? 'error.save' : code,
						detail: data !== null && typeof data === 'object' && data.detail !== undefined ? data.detail : null,
					};
				} catch (error) {
					pricesPatch({ status: 'error', error: 'error.save', errorCode: null });
					return { ok: false, error: 'error.save', detail: null };
				} finally {
					savePricesInFlight = null;
				}
			})();
			savePricesInFlight = run;
			return run;
		}

		/** Snapshot store shared by both pages. */
		var snapsStore = createSnapshotStore({
			value: null,
			loading: false,
			error: null,
			fetchedAt: 0,
			mode: null,
			queued: false,
		});

		/** @param listener - change callback. @returns an unsubscribe function. */
		function snapsSubscribe(listener) {
			return snapsStore.subscribe(listener);
		}

		/** @returns the current snapshot value. */
		function snapsSnapshot() {
			return snapsStore.getSnapshot().value;
		}

		/** @returns the whole snapshot record: value, loading, error, fetchedAt. */
		function snapsRecord() {
			return snapsStore.getSnapshot();
		}

		/** @param patch - partial store patch. */
		function snapsPatch(patch) {
			patchRecord(snapsStore, patch);
		}

		/**
		 * Fetch the corpus snapshot for the current archive scope.
		 * @param force - bypass the host's reuse window.
		 */
		async function loadSnapshot(force) {
			if (snapsRecord().loading) {
				// A scope switch during a fetch must not be dropped: run again once
				// this one settles.
				snapsPatch({ queued: true });
				return;
			}
			var mode = archiveStored();
			snapsPatch({ loading: true, error: null, queued: false });
			try {
				var query = [];
				if (force) query.push('refresh=1');
				query.push('archived=' + (mode === 'include' ? '1' : '0'));
				var result = await requestJson(SNAPSHOT_PATH + '?' + query.join('&'));
				var payload = result.data;
				if (payload !== null && typeof payload === 'object' && payload.ok === true) {
					if (archiveStored() === mode) {
						snapsPatch({ value: payload, loading: false, error: null, fetchedAt: Date.now(), mode: mode });
					} else {
						snapsPatch({ loading: false, queued: true });
					}
				} else {
					snapsPatch({ loading: false, error: payload !== null && typeof payload === 'object' && payload.error === 'unavailable' ? 'warn.noSessionQuery' : 'error.snapshot' });
				}
			} catch (error) {
				snapsPatch({ loading: false, error: 'error.snapshot' });
			}
			if (snapsRecord().queued === true) {
				snapsPatch({ queued: false });
				void loadSnapshot(true);
			}
		}

		/** Sidebar measurement scope: one session, or the whole corpus. */
		var settingsStore = createSnapshotStore({ scope: 'session' });

		/** @param listener - change callback. @returns an unsubscribe function. */
		function settingsSubscribe(listener) {
			return settingsStore.subscribe(listener);
		}

		/** @returns the current settings object (stable between changes). */
		function settingsSnapshot() {
			return settingsStore.getSnapshot();
		}

		/**
		 * Read one remembered two-state choice.
		 * @param key - storage key.
		 * @param allowed - the values this choice accepts.
		 * @param fallback - value used when nothing valid is stored.
		 * @returns the stored value, or `fallback`.
		 */
		function prefOf(key, allowed, fallback) {
			var store = storage();
			if (store === null) return fallback;
			try {
				var value = store.getItem(key);
				return allowed.indexOf(value) === -1 ? fallback : value;
			} catch (error) {
				return fallback;
			}
		}

		/**
		 * Persist one remembered two-state choice.
		 * @param key - storage key.
		 * @param value - the value to store; anything unaccepted stores `allowed[0]`.
		 * @param allowed - the values this choice accepts.
		 */
		function prefSave(key, value, allowed) {
			var store = storage();
			if (store === null) return;
			try {
				store.setItem(key, allowed.indexOf(value) === -1 ? allowed[0] : value);
			} catch (error) {
				// A failed cache only loses the preference on reload.
			}
		}

		/**
		 * Read one remembered free-form choice — a route key, a number, anything
		 * whose set of valid values is not known in advance.
		 * @param key - storage key.
		 * @param fallback - value used when nothing is stored.
		 * @returns the stored string, or `fallback`.
		 */
		function textOf(key, fallback) {
			var store = storage();
			if (store === null) return fallback;
			try {
				var value = store.getItem(key);
				return typeof value === 'string' && value !== '' ? value : fallback;
			} catch (error) {
				return fallback;
			}
		}

		/**
		 * Persist one free-form choice; an empty value forgets the key instead of
		 * storing a blank that would read back as a selection.
		 * @param key - storage key.
		 * @param value - the value to store.
		 */
		function textSave(key, value) {
			var store = storage();
			if (store === null) return;
			try {
				if (typeof value === 'string' && value !== '') store.setItem(key, value);
				else store.removeItem(key);
			} catch (error) {
				// A failed cache only loses the preference on reload.
			}
		}

		/** @returns the remembered sidebar scope; `'session'` when nothing is stored. */
		function scopeStored() {
			return prefOf(SCOPE_STORAGE_KEY, SCOPE_VALUES, 'session');
		}

		/**
		 * Switch the sidebar scope and persist the choice locally.
		 * @param scope - `'session'` or `'total'`.
		 */
		function setScope(scope) {
			var next = scope === 'total' ? 'total' : 'session';
			if (settingsSnapshot().scope === next) return;
			settingsStore.set({ scope: next });
			prefSave(SCOPE_STORAGE_KEY, next, SCOPE_VALUES);
		}

		/** Read the persisted scope before the first render. */
		function bootstrapScope() {
			settingsStore.set({ scope: scopeStored() });
		}

		/** @returns the remembered heat view; `'week'` when nothing is stored. */
		function heatModeStored() {
			return prefOf(HEAT_STORAGE_KEY, WEEK_MONTH_VALUES, 'week');
		}

		/** @param mode - `'week'` or `'month'`. */
		function heatModeSave(mode) {
			prefSave(HEAT_STORAGE_KEY, mode, WEEK_MONTH_VALUES);
		}

		/** @returns the remembered chart span; `'month'` when nothing is stored. */
		function spanModeStored() {
			return prefOf(SPAN_STORAGE_KEY, WEEK_MONTH_VALUES, 'month');
		}

		/** @param mode - `'week'` (7 days) or `'month'` (30 days). */
		function spanModeSave(mode) {
			prefSave(SPAN_STORAGE_KEY, mode, WEEK_MONTH_VALUES);
		}

		/** @returns the remembered archive scope; `'include'` when nothing is stored. */
		function archiveStored() {
			return prefOf(ARCHIVE_STORAGE_KEY, ARCHIVE_VALUES, 'include');
		}

		/** @param mode - `'include'` or `'exclude'`. */
		function archiveSave(mode) {
			prefSave(ARCHIVE_STORAGE_KEY, mode, ARCHIVE_VALUES);
		}

		/** @returns the remembered order of the model table; `'tokens'` by default. */
		function modelOrderStored() {
			return prefOf(MODEL_ORDER_STORAGE_KEY, ORDER_VALUES, 'tokens');
		}

		/** @param mode - `'time'` or `'tokens'`. */
		function modelOrderSave(mode) {
			prefSave(MODEL_ORDER_STORAGE_KEY, mode, ORDER_VALUES);
		}

		/** @returns the remembered order of the session table; `'tokens'` by default. */
		function sessionOrderStored() {
			return prefOf(SESSION_ORDER_STORAGE_KEY, ORDER_VALUES, 'tokens');
		}

		/** @param mode - `'time'` or `'tokens'`. */
		function sessionOrderSave(mode) {
			prefSave(SESSION_ORDER_STORAGE_KEY, mode, ORDER_VALUES);
		}

		/** @returns the remembered rows per page; the card's default when unset. */
		function pageSizeStored() {
			var value = Number(textOf(PAGE_SIZE_STORAGE_KEY, ''));
			return PAGE_SIZES.indexOf(value) === -1 ? DEFAULT_PAGE_SIZE : value;
		}

		/** @param size - one of `PAGE_SIZES`. */
		function pageSizeSave(size) {
			var value = Number(size);
			textSave(PAGE_SIZE_STORAGE_KEY, String(PAGE_SIZES.indexOf(value) === -1 ? DEFAULT_PAGE_SIZE : value));
		}

		/** @returns the remembered model on the price page; `''` when unset. */
		function pricesModelStored() {
			return textOf(PRICES_MODEL_STORAGE_KEY, '');
		}

		/** @param key - route key, or `''` to forget the selection. */
		function pricesModelSave(key) {
			textSave(PRICES_MODEL_STORAGE_KEY, key);
		}

		/** Host registered-model catalog for the price page dropdown. */
		var catalogStore = createSnapshotStore({ value: null, loading: false, error: null });

		/** @param listener - change callback. @returns an unsubscribe function. */
		function catalogSubscribe(listener) {
			return catalogStore.subscribe(listener);
		}

		/** @returns the current catalog state (the same object until it changes). */
		function catalogSnapshot() {
			return catalogStore.getSnapshot();
		}

		/** @returns the current catalog record. */
		function catalogRecord() {
			return catalogStore.getSnapshot();
		}

		/**
		 * Merge one catalog update and notify.
		 * @param patch - partial state.
		 */
		function catalogPatch(patch) {
			patchRecord(catalogStore, patch);
		}

		/** Fetch the host's registered-model catalog once. */
		async function loadModels(force) {
			if (catalogRecord().loading) return;
			catalogPatch({ loading: true, error: null });
			try {
				var result = await requestJson(MODELS_PATH + (force ? '?refresh=1' : ''));
				var payload = result.data;
				if (payload !== null && typeof payload === 'object' && payload.ok === true) {
					catalogPatch({ value: payload, loading: false, error: null });
				} else {
					catalogPatch({
						loading: false,
						error: payload !== null && typeof payload === 'object' && payload.error === 'unavailable' ? 'label.modelsEmpty' : 'error.models',
					});
				}
			} catch (error) {
				catalogPatch({ loading: false, error: 'error.models' });
			}
		}

		/** Memo behind `modelLabels`: one route index per catalog payload. */
		var labelMemo = { source: null, index: {} };

		/**
		 * Route key → the host's display name for that model.
		 *
		 * Prices and usage are keyed by route, so the model id stays the identity;
		 * this only decides what the reader sees. One index per catalog payload,
		 * reused until the host answers again.
		 * @param catalog - a catalog payload (`catalogSnapshot()`), or `null`.
		 * @returns the index; empty until a catalog arrives.
		 */
		function modelLabels(catalog) {
			var models = catalog !== null && catalog !== undefined && Array.isArray(catalog.models) ? catalog.models : null;
			if (models === null || labelMemo.source === models) return labelMemo.index;
			var index = {};
			for (var at = 0; at < models.length; at += 1) {
				var item = models[at];
				if (item === null || typeof item !== 'object') continue;
				if (typeof item.provider !== 'string' || typeof item.model !== 'string') continue;
				// A nameless model is reported as its own id; the fallback covers it.
				if (typeof item.label !== 'string' || item.label === '' || item.label === item.model) continue;
				var key = routeKeyOf(item.provider, item.model);
				// One route listed twice keeps the first name: usage of both rows is
				// aggregated under that one route anyway.
				if (index[key] !== undefined) continue;
				index[key] = item.label;
			}
			labelMemo = { source: models, index: index };
			return index;
		}

		/**
		 * What to call one model: the host's display name when the catalog knows the
		 * route, the model id otherwise — a provider that is not mounted right now, a
		 * session recorded before the catalog answered, or a route added by hand.
		 * @param provider - provider route.
		 * @param model - provider-owned model id.
		 * @returns the display text.
		 */
		function modelLabelOf(provider, model) {
			var id = typeof model === 'string' ? model : '';
			if (id === '') return '';
			var label = modelLabels(catalogStore.getSnapshot().value)[routeKeyOf(provider, id)];
			return typeof label === 'string' && label !== '' ? label : id;
		}

		/**
		 * One model as a hint: its display name, and the route behind it when the two
		 * differ — so a reader who sees `OpenAI: GPT-6 Luna` can still find the
		 * `openrouter-proxy / openai/gpt-6` row that price entries are keyed by.
		 * @param provider - provider route.
		 * @param model - provider-owned model id.
		 * @returns the hint text.
		 */
		function modelHintOf(provider, model) {
			var id = typeof model === 'string' ? model : '';
			var label = modelLabelOf(provider, id);
			if (id === '' || label === id) return label;
			var owner = typeof provider === 'string' && provider !== '' ? provider + ' / ' : '';
			return label + ' \u00b7 ' + owner + id;
		}

		/**
		 * Re-render the calling component when the model catalog arrives or refreshes,
		 * so a display name replaces an id the moment the host answers.
		 */
		function useModelCatalog() {
			React.useSyncExternalStore(catalogSubscribe, catalogSnapshot);
		}

		//#endregion
		//#region primitives
		/**
		 * Pick a host primitive, or a local fallback.
		 * @param name - export name.
		 * @param fallback - replacement component.
		 * @returns a renderable component.
		 */
		function primitive(name, fallback) {
			var value = P[name];
			if (typeof value === 'function') return value;
			if (value !== null && typeof value === 'object' && (typeof value.$$typeof === 'symbol' || typeof value.$$typeof === 'number')) return value;
			return fallback;
		}

		/** @param props - children plus optional variant. @returns a plain button. */
		var FallbackButton = React.forwardRef(function FallbackButton(props, ref) {
			var children = props.children;
			var rest = { ref: ref };
			for (var key in props) {
				if (key === 'children' || key === 'variant' || key === 'size' || key === 'icon' || key === 'ref') continue;
				rest[key] = props[key];
			}
			rest.className = 'uq-btn ' + (props.className || '') + (props.variant === 'primary' ? ' uq-btnPrimary' : '');
			rest.type = 'button';
			return h('button', rest, props.icon === undefined ? null : props.icon, children);
		});

		/** @param props - input props. @returns a plain input wrapper. */
		function FallbackInput(props) {
			var rest = {};
			for (var key in props) {
				if (key === 'icon' || key === 'className') continue;
				rest[key] = props[key];
			}
			return h('span', { className: 'uq-input uq-inputFallback ' + (props.className || '') }, h('input', rest));
		}

		/** @param props - children / active / onClick / title. @returns a plain pill. */
		function FallbackPill(props) {
			if (typeof props.onClick === 'function') {
				return h('button', {
					type: 'button',
					className: 'uq-pill ' + (props.className || ''),
					'data-active': props.active === true ? '1' : undefined,
					title: props.title,
					onClick: props.onClick,
				}, props.children);
			}
			return h('span', { className: 'uq-pill ' + (props.className || '') }, props.children);
		}

		/** @param props - children and tone. @returns a plain tag. */
		function FallbackTag(props) {
			return h('span', { className: 'uq-tag ' + (props.className || '') }, props.children);
		}

		/** @param props - `{checked, label, onChange}`. @returns a plain checkbox row. */
		function FallbackCheckbox(props) {
			return h('label', { className: 'uq-check' },
				h('input', {
					type: 'checkbox',
					checked: props.checked === true,
					onChange: function (event) {
						if (typeof props.onChange === 'function') props.onChange(event.target.checked);
					},
				}),
				h('span', null, props.label));
		}

		/**
		 * The one hand-rolled tab strip: used only when the host ships no
		 * `SegmentedTabs`, so the two paths cannot drift.
		 * @param props - `{items, value, onChange, label}`.
		 * @returns the strip element.
		 */
		function TabStripView(props) {
			var items = Array.isArray(props.items) ? props.items : [];
			return h('div', { className: 'uq-tabs', role: 'tablist', 'aria-label': props.label },
				items.map(function (item) {
					return h('button', {
						key: item.value,
						type: 'button',
						role: 'tab',
						className: 'uq-tab',
						'data-active': item.value === props.value ? '1' : undefined,
						'aria-selected': item.value === props.value,
						onClick: function () {
							if (typeof props.onChange === 'function') props.onChange(item.value);
						},
					}, item.label);
				}));
		}

		/** @param props - `{state}`. @returns the plain dot used when the host has no `StateDot`. */
		function FallbackDot(props) {
			return h('span', { className: 'uq-dot', 'data-on': props.state === 'done' ? '1' : '0' });
		}

		/** @param props - `{className, children}`. @returns the children in one plain list box. */
		function PlainRows(props) {
			return h('div', { className: props.className }, props.children);
		}

		/** @param props - `{className, children}`. @returns a plain, unstyled shimmer. */
		function FallbackShimmer(props) {
			return h('span', { className: 'uq-shimmer ' + (props.className || '') }, props.children);
		}

		var Button = primitive('Button', FallbackButton);
		var Input = primitive('Input', FallbackInput);
		var Pill = primitive('Pill', FallbackPill);
		var Tag = primitive('Tag', FallbackTag);
		var Checkbox = primitive('Checkbox', FallbackCheckbox);
		/** Host dropdown; absent in an old build, where the manual form still works. */
		var Menu = primitive('Menu', null);
		/** One on/off switch; degrades to the checkbox row. */
		var Switch = primitive('Switch', FallbackCheckbox);
		/** Self-dismissing notice; absent only in an old build. */
		var Toast = primitive('Toast', null);
		var TextShimmer = primitive('TextShimmer', FallbackShimmer);
		var StateDot = primitive('StateDot', FallbackDot);
		var AnimatedRows = primitive('AnimatedRows', PlainRows);

		/**
		 * Icon components, taken straight off the host module so a mistyped name
		 * fails at load instead of rendering nothing at runtime.
		 */
		var IconGauge = P.IconGaugeOutlineRegular || null;
		var IconChevronLeft = P.IconChevronLeftOutlineRegular || null;
		var IconWarning = P.IconWarningOutlineRegular || null;
		var IconRefresh = P.IconRefreshOutlineRegular || null;
		var IconSettings = P.IconSettingsOutlineRegular || null;
		var IconPlus = P.IconPlusOutlineRegular || null;
		var IconTrash = P.IconTrashOutlineRegular || null;
		var IconCheck = P.IconCheckOutlineRegular || null;

		/**
		 * Render one resolved icon at a pixel size.
		 * @param Component - icon component, or `null`.
		 * @param size - pixel size.
		 * @returns the icon element, or `null`.
		 */
		function iconAt(Component, size) {
			return Component === null ? null : h(Component, { size: size });
		}

		/** Isolates a primitive failure so the surrounding slot entry survives. */
		var Boundary = class extends React.Component {
			/** @param props - children. */
			constructor(props) {
				super(props);
				this.state = { failed: false };
			}

			/**
			 * React error hook.
			 * @returns the next state.
			 */
			static getDerivedStateFromError() {
				return { failed: true };
			}

			/**
			 * Render children or the fallback.
			 * @returns the element tree.
			 */
			render() {
				if (this.state.failed) return this.props.fallback === undefined ? null : this.props.fallback;
				return this.props.children;
			}
		};
		//#endregion
		//#region styles
		var CSS = [
			// Chart palette, declared once for both surfaces (see `SERIES` in
			// constants.js). The five theme state hues are real colours in both
			// schemes; the brand alias is deliberately absent — it is the neutral
			// text colour, and a series painted with it disappeared into the card.
			'.uq-page,.uq-side{--uq-series-0:var(--dsw-alias-state-success-primary);--uq-series-1:var(--dsw-alias-state-business-primary);--uq-series-2:var(--dsw-alias-state-warn-primary);--uq-series-3:var(--dsw-alias-state-done-primary);--uq-series-4:var(--dsw-alias-state-error-primary);--uq-series-5:color-mix(in oklab,var(--dsw-alias-state-success-primary) 60%,var(--dsw-alias-state-business-primary));--uq-series-6:color-mix(in oklab,var(--dsw-alias-state-warn-primary) 55%,var(--dsw-alias-state-done-primary));--uq-series-7:color-mix(in oklab,var(--dsw-alias-label-secondary) 70%,transparent);--uq-heat-hue:var(--dsw-alias-state-business-primary)}',
			// The sidebar footer is a host-owned, nowrap flex row. This entry asks
			// for its own share of that row and truncates its own label; it never
			// writes to the parent's layout — the parent is not this plugin's DOM.
			// Sized to the host's own panel row: 36px min height, 14px text, 22px
			// line box, 6px gap and a 3px transparent inline border for the hover
			// paint inset. Those numbers are this plugin's own; the sidebar bundle's
			// private custom properties are not a contract.
			'.uq-side{flex:1 1 auto;min-width:0;display:flex;margin:0}',
			// One row-button contract for every clickable row on both pages: the
			// sidebar entry and the price page's model list differ only in how they
			// place their two lines, never in hover, focus or radius.
			'.uq-rowBtn{display:flex;width:100%;box-sizing:border-box;margin:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer;min-width:0;border-radius:var(--dsw-radius-sm,8px)}',
			'.uq-rowBtn:hover{background-color:var(--dsw-alias-interactive-bg-hover)}',
			'.uq-rowBtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
			'.uq-sideBtn{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:6px;min-height:36px;padding:7px 9px;border-inline:3px solid transparent;background:padding-box;font-size:14px;line-height:22px}',
			'.uq-sideIcon{display:inline-flex;flex:0 0 auto;color:var(--dsw-alias-label-secondary)}',
			'.uq-sideLabel{flex:0 1 auto;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-sideValue{flex:0 0 auto;margin-left:auto;font-size:12px;line-height:22px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);max-width:52%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-sideValue[data-money="1"]{color:var(--dsw-alias-label-primary);font-weight:600}',
			'.uq-sideRail{flex:0 0 auto;width:36px;height:36px;margin:0 auto}',
			'.uq-sideRail .uq-sideBtn{justify-content:center;padding:0;gap:0}',
			'.uq-page{height:100%;overflow:auto;scrollbar-gutter:stable;container-type:inline-size;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
			'.uq-wrap{width:100%;max-width:1620px;margin:0 auto;padding:20px 32px 48px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}',
			'.uq-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap}',
			'.uq-headMain{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:3px}',
			'.uq-title{margin:0;font-size:17px;line-height:24px;font-weight:600;letter-spacing:.1px}',
			'.uq-sub{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
			'.uq-headActions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
			'.uq-toggle{display:inline-flex;align-items:center;gap:6px;flex-wrap:nowrap}',
			'.uq-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}',
			'.uq-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}',
			'.uq-btn[disabled]{opacity:.5;cursor:default}',
			'.uq-btnPrimary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}',
			'.uq-tabs{display:flex;gap:4px;padding:3px;border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-layer-1);border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);align-self:flex-start}',
			'.uq-tab{height:26px;padding:0 12px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}',
			'.uq-tab[data-active="1"]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.12)}',
			'.uq-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
			'.uq-kpi{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-lg,16px);padding:11px 12px;display:flex;flex-direction:column;gap:4px;min-width:0}',
			'.uq-kpiLabel{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-kpiValue{font-size:19px;line-height:26px;font-weight:600;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-kpiValue[data-tone="muted"]{color:var(--dsw-alias-label-secondary);font-size:15px;font-weight:500}',
			'.uq-kpiHint{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-card{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:var(--dsw-radius-lg,16px);padding:12px 14px;display:flex;flex-direction:column;gap:9px;min-width:0;--uq-cols:minmax(0,1fr) minmax(64px,110px) 52px 62px 66px}',
			'.uq-cardHead{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}',
			'.uq-cardTitle{margin:0;font-size:13px;line-height:19px;font-weight:600}',
			'.uq-cardNote{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-cardAside{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-cardAside[data-tail="1"]{margin-left:0}',
			'.uq-cardActions{display:flex;align-items:center;flex:0 0 auto;margin-left:auto;align-self:center}',
			// The host strip bolds the selected item, so the whole control changes
			// width on every switch — the "button grows" twitch. The indicator
			// already marks the selection, so the weight stays put and the control
			// keeps its size. Scoped to the plugin's own page.
			'.uq-page [role="tab"],.uq-page [role="tab"][aria-selected="true"]{font-weight:400}',
			'.uq-order{flex:0 0 auto}',
			// Provider summary: its own card under the two tables. Seven equal tracks
			// with one gap, so every column sits the same distance from the next; the
			// header and rows are the shared table grid with that column template.
			'.uq-prov{display:flex;flex-direction:column;gap:0;--uq-cols:repeat(7,minmax(0,1fr))}',
			'.uq-pName{font-size:12px;line-height:17px;min-width:0}',
			'.uq-pNum{font-size:12px;line-height:17px;text-align:right;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-pNum[data-muted="1"]{color:var(--dsw-alias-label-secondary)}',
			'.uq-pager{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between;border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);margin-top:auto;padding-top:8px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-pagerInfo{font-variant-numeric:tabular-nums}',
			'.uq-pagerCtl{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}',
			'.uq-pagerLabel{white-space:nowrap}',
			'.uq-jump{width:52px;flex:0 0 auto}',
			'.uq-stack{display:flex;height:10px;border-radius:var(--dsw-radius-sm,8px);overflow:hidden;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l2)}',
			'.uq-stackPart{height:100%;min-width:2px}',
			'.uq-legend{display:flex;gap:10px 14px;flex-wrap:wrap}',
			'.uq-legendItem{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;min-width:0}',
			'.uq-weekLegend{display:flex;gap:6px 16px;flex-wrap:wrap;margin-top:8px}',
			'.uq-legendSwatch{width:10px;height:10px;border-radius:2px;flex:0 0 auto}',
			'.uq-legendSwatchOff{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}',
			'.uq-legendValue{color:var(--dsw-alias-label-primary)}',
			'.uq-note{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-swatch{width:8px;height:8px;border-radius:2px;flex:0 0 auto}',
			'.uq-rows{display:flex;flex-direction:column}',
			// One table contract for every header and data row on the page: the
			// column template lives on the card, `--uq-cols`, so the model, session
			// and provider tables share spacing and only differ in that template.
			'.uq-tHead{display:grid;grid-template-columns:var(--uq-cols);gap:10px;align-items:center;padding:0 0 5px;font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary)}',
			'.uq-tHeadNum{text-align:right}',
			// A header cell may shrink and clip like a data cell, so the provider
			// card's seven tracks never push a label past the card edge.
			'.uq-tHead>*, .uq-tRow>*{min-width:0}',
			'.uq-tHead>span, .uq-tHead>*>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-tRow{display:grid;grid-template-columns:var(--uq-cols);gap:10px;align-items:center;padding:7px 0;border-top:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);min-width:0}',
			'.uq-tRow:first-child,.uq-rows>:first-child .uq-tRow{border-top:0}',
			'.uq-rowName{display:flex;flex-direction:column;gap:2px;min-width:0}',
			'.uq-nameLine{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden}',
			// Second line: the state tags, then the count/age text, which truncates.
			'.uq-metaLine{display:flex;align-items:center;gap:4px;min-width:0;overflow:hidden}',
			'.uq-rowMeta{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:0 1 auto}',
			'.uq-rowTitle{font-size:12px;line-height:17px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-break{font-size:10px;line-height:14px}',
			'.uq-rowNum{font-size:12px;line-height:17px;font-variant-numeric:tabular-nums;text-align:right;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-rowNum[data-muted="1"]{color:var(--dsw-alias-label-secondary)}',
			'.uq-share{display:flex;align-items:center;gap:8px;min-width:0}',
			'.uq-sharePct{flex:0 0 auto;min-width:34px;text-align:right;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-track{height:8px;border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-2);overflow:hidden;flex:1 1 auto;min-width:14px;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l2)}',
			'.uq-trackFill{height:100%;border-radius:4px;background:var(--uq-series-0)}',
			// A session's share cell is the composition card's `StackedBar`, so it
			// only has to take the track's slot in the row.
			'.uq-share .uq-stack{flex:1 1 0;min-width:14px}',
			'.uq-list{display:flex;flex-direction:column;gap:0}',
			'.uq-item{padding:0}',
			// The row stays a plain grid so every column lands under its header; the
			// expand control is a host Button whose only own styling is the rotation.
			'.uq-itemToggle{height:auto;min-height:0;padding:0 2px;color:var(--dsw-alias-label-secondary);flex:0 0 auto}',
			'.uq-chevron{display:inline-flex;transform:rotate(-90deg);transition:transform .12s ease}',
			'.uq-chevron[data-open="1"]{transform:rotate(90deg)}',
			'.uq-list>:first-child .uq-tRow{border-top:0}',
			'.uq-subList{display:flex;flex-direction:column;gap:2px;padding:0 0 8px}',
			'.uq-subRow{display:grid;grid-template-columns:var(--uq-cols);gap:10px;align-items:center;padding:3px 0;font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			// The child block keeps the parent's tracks — only the name cell is inset,
			// so its numbers sit in exactly the same columns as the row above.
			'.uq-subName{display:flex;flex-direction:column;gap:1px;min-width:0;padding-left:20px}',
			'.uq-subBreak{font-size:10px;line-height:13px;color:var(--dsw-alias-label-secondary)}',
			'.uq-subNum{text-align:right;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			// One width for both activity views. Height is what may change between
			// them — 24 hour columns or ~53 week columns, square cells — but the
			// block must not jump in width when the reader switches 周/月.
			'.uq-centerHeat{width:100%;max-width:2000px;margin-left:auto;margin-right:auto}',
			'.uq-centerWide{width:100%;max-width:2000px;margin-left:auto;margin-right:auto}',
			'.uq-chart{display:block;width:100%;height:auto;overflow:visible;margin-bottom:6px}',
			'.uq-chartWrap{position:relative}',
			'.uq-chartCursor{stroke:var(--dsw-alias-border-l4);stroke-width:1;stroke-dasharray:3 3}',
			'.uq-tipCard{position:absolute;top:6px;min-width:210px;max-width:320px;padding:8px 10px;border-radius:var(--dsw-radius-md,10px);border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px color-mix(in oklab, #000 24%, transparent);pointer-events:none;display:flex;flex-direction:column;gap:4px;z-index:3}',
			'.uq-tipHead{display:flex;justify-content:space-between;gap:12px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-tipSum{color:var(--dsw-alias-label-primary);font-weight:600}',
			'.uq-tipRow{display:grid;grid-template-columns:8px minmax(0,1fr) auto auto;gap:8px;align-items:center;font-size:11px;line-height:16px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
			'.uq-tipDot{width:8px;height:8px;border-radius:2px}',
			'.uq-tipName{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}',
			'.uq-tipNum{color:var(--dsw-alias-label-primary)}',
			'.uq-tipEmpty{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-chartGrid{stroke:var(--dsw-alias-border-l2);stroke-width:.5}',
			'.uq-chartAxis{fill:var(--dsw-alias-label-secondary);font-size:10px;font-variant-numeric:tabular-nums}',
			'.uq-chartLine{fill:none;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}',
			'.uq-chartDot{pointer-events:none}',
			'.uq-grid{display:grid;gap:4px;align-items:center;width:100%}',
			'.uq-gridCorner{font-size:9px;line-height:11px;color:var(--dsw-alias-label-secondary);text-align:center;overflow-wrap:anywhere}',
			'.uq-gridCol{font-size:10px;line-height:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;justify-self:start}',
			'.uq-gridRow{font-size:10px;line-height:12px;color:var(--dsw-alias-label-secondary);text-align:right;padding-right:3px}',
			'.uq-cell{min-width:0;border-radius:2px;background:var(--dsw-alias-bg-layer-2)}',
			// Every heat-map cell is a keyboard stop with its own accessible name, so
			// a value is reachable without hovering. The ring is what makes that
			// focus visible on a grid of coloured squares.
			'.uq-cell[tabindex]:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
			'.uq-cellSquare{aspect-ratio:1}',
			'.uq-gridBlank{aspect-ratio:1;min-width:0}',
			'.uq-pill,.uq-tag{display:inline-flex;align-items:center;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
			'.uq-pill{gap:5px;height:20px;font-variant-numeric:tabular-nums}',
			'.uq-tag{height:18px;line-height:17px}',
			'.uq-input{min-width:0}',
			'.uq-input input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-variant-numeric:tabular-nums}',
			'.uq-inputFallback{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 8px;border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-layer-1);box-sizing:border-box;min-width:0}',
			'.uq-num{width:88px}',
			'.uq-numSmall{width:74px}',
			'.uq-time{width:84px}',
			'.uq-name{width:100%;min-width:120px}',
			'.uq-grid2{display:grid;grid-template-columns:minmax(min(180px,100%),232px) minmax(0,1fr);gap:14px;align-items:start}',
			// `min(430px,100%)` is what keeps the pair from overflowing a narrow
			// panel: below 430px of content the two cards stack instead of each
			// track staying 430px wide and spilling out of the page.
			'.uq-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(430px,100%),1fr));gap:14px;align-items:stretch}',
			// The page is the query container, so the panel width — not the window
			// width — decides when the layout tightens.
			'@container (max-width:760px){.uq-wrap{padding:14px 16px 32px}}',
			'@container (max-width:560px){.uq-grid2{grid-template-columns:minmax(0,1fr)}}',
			'.uq-sideList{display:flex;flex-direction:column;gap:2px;max-height:420px;overflow:auto;padding-right:2px}',
			// The model list is a real list (one entry per model, keyboard reachable
			// through its buttons); only the browser's bullets and margins go away.
			'.uq-plainList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}',
			// Layout only: hover, focus and radius come from `.uq-rowBtn`, which the
			// host Button also draws, so this row behaves like every other button.
			// The doubled selector keeps the two-line shape against Button's own
			// fixed row height.
			'.uq-sideRow.uq-sideRow{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:1px;height:auto;min-height:0;padding:6px 8px}',
			'.uq-sideRow[data-active="1"]{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}',
			'.uq-sideRowName{display:flex;align-items:center;gap:6px;font-size:12px;line-height:17px;width:100%;min-width:0}',
			'.uq-sideRowModel{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0}',
			'.uq-sideRowMeta{font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
			'.uq-dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:var(--dsw-alias-state-idle-primary)}',
			'.uq-dot[data-on="1"]{background:var(--dsw-alias-state-success-primary)}',
			'.uq-form{display:flex;flex-direction:column;gap:12px;min-width:0}',
			'.uq-field{display:flex;flex-direction:column;gap:5px;min-width:0}',
			'.uq-fieldLabel{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-rateGrid{display:flex;gap:8px;flex-wrap:wrap}',
			'.uq-rateItem{display:flex;flex-direction:column;gap:3px}',
			'.uq-rateLabel{font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary)}',
			'.uq-periods{display:flex;flex-direction:column;gap:8px}',
			'.uq-period{border:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md,12px);padding:9px 10px;display:flex;flex-direction:column;gap:8px;background:var(--dsw-alias-bg-base)}',
			'.uq-period[data-invalid="1"]{border-color:var(--dsw-alias-state-error-primary)}',
			'.uq-periodTop{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
			'.uq-periodName{flex:1 1 160px;min-width:120px}',
			'.uq-daysPick{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
			'.uq-pill[data-active="1"]{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}',
			'.uq-inline{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
			'.uq-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
			'.uq-error{font-size:11px;line-height:16px;color:var(--dsw-alias-state-error-primary)}',
			'.uq-page .uq-danger{color:var(--dsw-alias-state-error-primary)}',
			'.uq-warnRow{display:flex;gap:6px;align-items:center;font-size:11px;line-height:16px;color:var(--dsw-alias-state-warn-primary)}',
			'.uq-week{display:grid;gap:1px;font-size:10px;line-height:12px;grid-template-columns:34px repeat(24,minmax(0,1fr))}',
			'.uq-weekHead{color:var(--dsw-alias-label-secondary);text-align:center;font-variant-numeric:tabular-nums;padding-bottom:2px;font-size:9px}',
			'.uq-weekDay{color:var(--dsw-alias-label-secondary);display:flex;align-items:center;font-size:10px}',
			'.uq-week .uq-cell{height:15px}',
			'.uq-overflow{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
			'.uq-split{display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
			// One row that keeps its shape whatever the editor below does: the strip
			// keeps its intrinsic width, the trailing action is pinned to the right
			// edge, and the row is as tall as the strip so hiding that action cannot
			// move anything. It still wraps, but only on a panel too narrow to hold
			// both — and the action stays right-aligned on its own line.
			'.uq-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;min-height:42px}',
			'.uq-toolbarMain{flex:0 1 auto;min-width:0}',
			'.uq-toolbarEnd{margin-left:auto;flex:0 0 auto}',
			'.uq-grow{flex:1 1 auto;min-width:0}',
			'.uq-empty{border:var(--dsh-hairline-width,.5px) dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,12px);padding:18px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px}',
			'.uq-loading{display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
			'.uq-shimmer{opacity:.85}',
		].join('');

		/** Install the stylesheet; returns its remover. */
		function installStyles() {
			try {
				if (typeof document === 'undefined' || document === null) return function () {};
				var tag = document.createElement('style');
				tag.setAttribute('data-usage-quota', '');
				tag.textContent = CSS;
				document.head.appendChild(tag);
				return function () {
					try {
						tag.remove();
					} catch (error) {
						// already detached
					}
				};
			} catch (error) {
				return function () {};
			}
		}
		//#endregion
		//#region small components
		/**
		 * One KPI card.
		 * @param props - `{label, value, hint, tone, tip}`.
		 * @returns the card element.
		 */
		function Kpi(props) {
			return tipped(h('div', { className: 'uq-kpi' },
				h('span', { className: 'uq-kpiLabel' }, props.label),
				h('span', { className: 'uq-kpiValue', 'data-tone': props.tone === 'muted' ? 'muted' : undefined }, props.value),
				props.hint === undefined ? null : h('span', { className: 'uq-kpiHint' }, props.hint)), props.tip);
		}

		/**
		 * A 100%-width segmented bar.
		 * @param props - `{segments, height}`; a segment may carry its own `title`.
		 * @returns the bar element.
		 */
		function StackedBar(props) {
			var segments = Array.isArray(props.segments) ? props.segments : [];
			var sum = 0;
			segments.forEach(function (segment) {
				sum += Math.max(0, segment.value || 0);
			});
			var height = props.height === undefined ? 10 : props.height;
			if (sum <= 0) return h('div', { className: 'uq-stack', style: { height: height } });
			return h('div', { className: 'uq-stack', style: { height: height } },
				segments.filter(function (segment) {
					return (segment.value || 0) > 0;
				}).map(function (segment, index) {
					var key = segment.key === undefined ? String(index) : segment.key;
					var label = segment.title === undefined ? segment.label + ' · ' + fmtTokens(segment.value) : segment.title;
					return h(React.Fragment, { key: key },
						tipped(h('div', {
							className: 'uq-stackPart',
							style: { width: (Math.max(0, segment.value) / sum) * 100 + '%', background: segment.color },
						}), label));
				}));
		}

		/**
		 * Legend matching one stacked bar.
		 * @param props - `{segments}`; a segment may carry `valueText` and `title`.
		 * @returns the legend element.
		 */
		function Legend(props) {
			return h('div', { className: 'uq-legend' }, (props.segments || []).map(function (segment, index) {
				var key = segment.key === undefined ? String(index) : segment.key;
				return h(React.Fragment, { key: key },
					tipped(h('span', { className: 'uq-legendItem' },
						h('span', { className: 'uq-swatch', style: { background: segment.color } }),
						segment.label,
						h('span', { className: 'uq-legendValue' }, segment.valueText === undefined ? fmtTokens(segment.value) : segment.valueText)), segment.title));
			}));
		}

		/**
		 * A horizontal ranking track.
		 * @param props - `{ratio, color}`; `color` is the row's own series colour,
		 * so a share bar reads as the same model the composition card paints.
		 * @returns the track element.
		 */
		function Track(props) {
			var ratio = typeof props.ratio === 'number' && Number.isFinite(props.ratio) ? Math.max(0, Math.min(1, props.ratio)) : 0;
			return h('div', { className: 'uq-track' },
				h('div', {
					className: 'uq-trackFill',
					style: {
						width: Math.max(ratio * 100, ratio > 0 ? 1.5 : 0) + '%',
						background: props.color === undefined || props.color === null ? undefined : props.color,
					},
				}));
		}

		/**
		 * The input side of one record: everything that was sent, cached or not.
		 * @param record - `{uncachedInput, cacheRead}`.
		 * @returns the token count.
		 */
		function inputSideOf(record) {
			var source = record === null || record === undefined ? {} : record;
			return (source.uncachedInput || 0) + (source.cacheRead || 0);
		}

		/**
		 * The `输入 / 输出` pair of one record, the form the provider table and its
		 * tooltip both report.
		 * @param record - one token total record.
		 * @returns the display text.
		 */
		function ioText(record) {
			var source = record === null || record === undefined ? {} : record;
			return fmtTokens(inputSideOf(source)) + ' / ' + fmtTokens(source.output || 0);
		}

		/**
		 * Hover hint through the host's own Tooltip primitive, so the popup keeps
		 * the DSH look instead of the browser's bare title bubble. A host that
		 * predates the primitive still gets the plain `title` attribute.
		 * @param element - the element to hint.
		 * @param label - tooltip content; missing or empty leaves the element as is.
		 * @returns the hinted element.
		 */
		function tipped(element, label) {
			if (label === undefined || label === null || label === '') return element;
			var Tooltip = P.Tooltip;
			if (typeof Tooltip !== 'function' && (Tooltip === null || typeof Tooltip !== 'object')) {
				return React.cloneElement(element, { title: label });
			}
			return h(Tooltip, {
				label: label,
				side: 'top',
				delayMs: 150,
				maxWidth: 360,
			}, element);
		}

		/**
		 * One share column cell: the ranking track plus its percentage.
		 *
		 * Two fillings share the cell so both tables keep one column width. A
		 * model row fills its track by that model's share of the page; a session
		 * row hands over `segments` instead, and the cell draws the composition
		 * card's own bar — one colour per model, its length that model's share of
		 * this session. The printed percentage stays the row's share of the page
		 * in both cases, so the column keeps one meaning.
		 * @param props - `{share, color, segments}`; `segments` uses the same shape
		 * `StackedBar` already takes (`key`, `value`, `color`, `title`).
		 * @returns the cell element.
		 */
		function ShareCell(props) {
			var share = typeof props.share === 'number' && Number.isFinite(props.share) ? Math.max(0, props.share) : 0;
			var label = fmtPercent(share);
			var filled = (Array.isArray(props.segments) ? props.segments : []).filter(function (segment) {
				return (segment.value || 0) > 0;
			});
			if (filled.length > 0) {
				// Not a second segmented bar: the card's bar, at the row's height.
				return h('div', { className: 'uq-share' },
					h(StackedBar, { segments: filled, height: 8 }),
					h('span', { className: 'uq-sharePct' }, label));
			}
			return tipped(h('div', { className: 'uq-share' },
				h(Track, { ratio: share, color: props.color }),
				h('span', { className: 'uq-sharePct' }, label)), label);
		}

		/**
		 * Column header for a data list: name, share, requests, tokens, money.
		 * Ordering is one control for both tables, not a click per column.
		 * @param props - `{first}`.
		 * @returns the header row element.
		 */
		function RowHead(props) {
			return h('div', { className: 'uq-tHead' },
				h('span', null, props.first),
				h('span', null, t('col.share')),
				h('span', { className: 'uq-tHeadNum' }, t('col.requests')),
				h('span', { className: 'uq-tHeadNum' }, t('col.tokens')),
				h('span', { className: 'uq-tHeadNum' }, t('col.money')));
		}

		/**
		 * Section shell with a title, an aside and optional header actions.
		 * @param props - `{title, note, aside, actions, children}`; `actions` is
		 * rendered at the right edge of the header, after the aside.
		 * @returns the card element.
		 */
		function Card(props) {
			return h('section', { className: 'uq-card' },
				h('div', { className: 'uq-cardHead' },
					h('h3', { className: 'uq-cardTitle' }, props.title),
					props.note === undefined ? null : h('p', { className: 'uq-cardNote' }, props.note),
					props.aside === undefined ? null : h('span', {
						className: 'uq-cardAside',
						// With actions in the row, the count sits next to them instead of
						// splitting the free space with them.
						'data-tail': props.actions === undefined ? undefined : '1',
					}, props.aside),
					props.actions === undefined ? null : h('div', { className: 'uq-cardActions' }, props.actions)),
				props.children);
		}

		/** @param props - `{text, tone}`. @returns an empty-state block. */
		function Empty(props) {
			return h('div', { className: 'uq-empty' }, props.text);
		}

		/**
		 * The single two-way choice control on both pages: the host's segmented tabs
		 * with the `label` / `id` / `panelId` the host itself passes, so the switch
		 * reads and announces the same way everywhere.
		 * @param props - `{id, label, items, value, onChange}`.
		 * @returns the tab element.
		 */
		function Tabs(props) {
			var SegmentedTabs = P.SegmentedTabs;
			var source = Array.isArray(props.items) ? props.items : [];
			var items = source.map(function (item) {
				return {
					value: item.value,
					label: item.label,
					id: props.id + '-' + item.value,
					panelId: props.id + '-panel-' + item.value,
				};
			});
			// The host strip slides its active pill by `index * 100%`, so a value
			// the items do not carry is index -1 and paints the pill outside the
			// strip — a stray floating box. Never hand it an unknown value.
			var value = props.value;
			var known = source.some(function (item) {
				return item.value === value;
			});
			if (known !== true) value = source.length === 0 ? undefined : source[0].value;
			if (typeof SegmentedTabs === 'function' || (SegmentedTabs !== null && typeof SegmentedTabs === 'object')) {
				return h(SegmentedTabs, {
					label: props.label,
					items: items,
					value: value,
					onChange: props.onChange,
				});
			}
			return TabStripView({ items: items, value: value, onChange: props.onChange, label: props.label });
		}

		/**
		 * The week/month switch both overview cards use: the host tab strip plus a
		 * one-line caption naming the current window, so the two cards cannot drift
		 * in wording or layout.
		 * @param props - `{id, label, value, onChange, caption}`.
		 * @returns the toggle row.
		 */
		function WeekMonthToggle(props) {
			return h('div', { className: 'uq-split', style: { marginBottom: '8px' } },
				h(Tabs, {
					id: props.id,
					label: props.label,
					items: [
						{ value: 'week', label: t('mode.week') },
						{ value: 'month', label: t('mode.month') },
					],
					value: props.value,
					onChange: props.onChange,
				}),
				h('span', { className: 'uq-grow' }),
				h('span', { className: 'uq-note' }, props.caption));
		}
		//#endregion
		//#region sidebar entry
		/**
		 * Sidebar footer row: icon, label, and the measured usage on the right.
		 * The measurement scope comes from the price page (`session` or `total`).
		 * @param props - `{wide, openPanel, t}`.
		 * @returns the row element.
		 */
		function SidebarAction(props) {
			var wide = props.wide !== false;
			var value = React.useSyncExternalStore(trackerSubscribe, trackerSnapshot);
			var doc = React.useSyncExternalStore(pricesSubscribe, pricesSnapshot);
			var view = React.useSyncExternalStore(settingsSubscribe, settingsSnapshot);
			var snapshot = React.useSyncExternalStore(snapsSubscribe, snapsSnapshot);
			// The hint names the model the way the composer does; this only redraws
			// the row when that name arrives.
			useModelCatalog();
			var scope = view.scope === 'total' ? 'total' : 'session';
			var openPanel = props.openPanel;
			var routeKey = value.hasModel ? routeKeyOf(value.provider, value.model) : null;
			// In total mode the row reads the corpus snapshot. Keep it warm from the
			// tracker's own changes — no timer, and the host memoizes the read.
			React.useEffect(function () {
				if (scope !== 'total') return;
				if (snapsRecord().value === null || Date.now() - snapsRecord().fetchedAt > 12000) void loadSnapshot(false);
			}, [scope, value.total, value.bandCount]);
			// Total mode answers one question: what *this* model has cost across
			// every session — never what the whole corpus cost. The model's row is
			// looked up by route key, so switching model moves the number.
			var corpus = React.useMemo(function () {
				if (scope !== 'total' || routeKey === null || snapshot === null || snapshot === undefined) return null;
				var derived = deriveUsage(snapshot, doc, SERIES);
				var row = null;
				for (var index = 0; index < derived.models.length; index += 1) {
					if (derived.models[index].model.key === routeKey) {
						row = derived.models[index];
						break;
					}
				}
				return { row: row, exact: row === null || row.exact !== false };
			}, [scope, routeKey, snapshot, doc]);
			var sessionMoney = null;
			if (value.hasModel) {
				var rules = null;
				if (doc !== null && doc !== undefined) {
					var models = doc.models !== undefined && doc.models !== null ? doc.models : {};
					rules = models[routeKeyOf(value.provider, value.model)] || null;
				}
				var sessionCost = moneyOf(rules, value.buckets, value.bands === null || value.bands === undefined ? null : value.bands);
				if (sessionCost !== null) sessionMoney = sessionCost.value;
			}
			var money = null;
			var text = '—';
			var amount = 0;
			if (scope === 'total') {
				// No model selected means no per-model figure exists: say so instead of
				// falling back to the corpus total, which is a different number.
				if (routeKey === null) text = '—';
				else if (snapshot === null || snapshot === undefined) text = '…';
				else if (corpus === null || corpus.row === null) text = '—';
				else {
					amount = corpus.row.model.total || 0;
					money = corpus.row.money;
					text = money === null ? fmtTokens(amount) : fmtMoney(money);
				}
			} else if (value.hasModel) {
				amount = value.total;
				money = sessionMoney;
				text = money === null ? fmtTokens(amount) : fmtMoney(money);
			}
			var scopeLabel = scope === 'total' ? t('scope.total') : t('scope.session');
			var modelHint = value.hasModel ? modelHintOf(value.provider, value.model) : '';
			var tooltip;
			if (routeKey === null) {
				tooltip = t('sidebar.noModel');
			} else if (scope === 'total') {
				tooltip = modelHint + (value.title === null ? '' : ' · ' + value.title)
					+ ' · ' + t('scope.total')
					+ ' · ' + (corpus === null || corpus.row === null ? '—' : fmtTokens(amount) + ' ' + t('label.tokens'))
					+ (money === null ? '' : ' · ' + t('kpi.cost') + ' ' + fmtMoney(money))
					+ (corpus !== null && (corpus.exact !== true || snapshot.bandsDropped === true) ? ' · ' + t('warn.omitted') : '');
			} else if (value.hasModel) {
				tooltip = modelHint + (value.title === null ? '' : ' · ' + value.title)
					+ ' · ' + t('scope.session') + ' · ' + fmtTokens(amount) + ' ' + t('label.tokens')
					+ (money === null ? '' : ' · ' + t('kpi.cost') + ' ' + fmtMoney(money));
			} else {
				tooltip = t('sidebar.noModel');
			}
			var onClick = function () {
				if (typeof openPanel === 'function') openPanel('usage-quota');
			};
			var shown = text;
			var button = h('button', {
				type: 'button',
				className: 'uq-rowBtn uq-sideBtn',
				'aria-label': t('name') + ' ' + scopeLabel + ' ' + shown,
				onClick: onClick,
			},
				h('span', { className: 'uq-sideIcon' }, iconAt(IconGauge, wide ? 16 : 18)),
				wide ? h('span', { className: 'uq-sideLabel' }, t('name')) : null,
				wide ? h('span', { className: 'uq-sideValue', 'data-money': money === null ? '0' : '1' }, shown) : null);
			// The sidebar foot row belongs to the sidebar bundle. This entry fits
			// itself into that row — it takes its own share of the width and clips its
			// own label — and never edits the parent's inline style: an outside
			// writer would fight the host for the same property on every mount.
			return h('div', { className: wide ? 'uq-side' : 'uq-side uq-sideRail' }, tipped(button, tooltip));
		}

		/**
		 * Last-resort sidebar row used when a host primitive throws.
		 * @param props - `{openPanel}`.
		 * @returns the fallback row.
		 */
		function SidebarFallback(props) {
			return h('div', { className: 'uq-side' },
				h('button', {
					type: 'button',
					className: 'uq-rowBtn uq-sideBtn',
					onClick: function () {
						if (typeof props.openPanel === 'function') props.openPanel('usage-quota');
					},
				},
					h('span', { className: 'uq-sideLabel' }, t('name')),
					h('span', { className: 'uq-sideValue' }, '—')));
		}

		/**
		 * Session-scoped tracker: publishes the open session's route and usage.
		 * The route is the recorded selection when the session has one, and the
		 * model seat's own answer when it does not. Renders nothing.
		 * @param props - session slot props, plus the injected `routeSourceOf`.
		 * @returns `null`.
		 */
		function Tracker(props) {
			var useProjection = props.useProjection;
			var selection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined;
			var usage = typeof useProjection === 'function' ? useProjection(PROJECTION_KEY) : undefined;
			var sessionId = typeof props.sessionId === 'string' ? props.sessionId : null;
			// The projection answers "which model this session has recorded"; a brand
			// new session has recorded nothing, so its model comes from the same
			// per-session directory the composer's model seat renders. Both hooks run
			// on every render — the directory is optional, so its absence is a
			// null-safe view rather than a branch around a hook.
			var source = React.useMemo(function () {
				return typeof props.routeSourceOf === 'function' ? props.routeSourceOf(sessionId) : null;
			}, [sessionId]);
			var seatSubscribe = React.useMemo(function () {
				if (source === null) return function () { return function () {}; };
				return function (listener) { return source.subscribe(listener); };
			}, [source]);
			var seatSnapshot = React.useMemo(function () {
				if (source === null) return function () { return null; };
				return function () { return source.snapshot(); };
			}, [source]);
			var seatRoute = React.useSyncExternalStore(seatSubscribe, seatSnapshot);
			// One catalog read per session: the seat renders from the same entry, so
			// this shares its load instead of asking the host a second time.
			React.useEffect(function () {
				if (source !== null) source.load();
			}, [source]);
			var projected = selection !== null && selection !== undefined
				? (selection.next !== null && selection.next !== undefined ? selection.next : selection.lastUsed)
				: null;
			// A recorded route always wins: the directory's `current` is null until its
			// catalog arrives, and preferring it would blank a route already known.
			var route = projected === null || projected === undefined ? seatRoute : projected;
			var provider = route !== null && route !== undefined && typeof route.provider === 'string' ? route.provider : null;
			var model = route !== null && route !== undefined && typeof route.model === 'string' ? route.model : null;
			var title = usage !== null && usage !== undefined && typeof usage.title === 'string' ? usage.title : null;
			var entry = null;
			if (provider !== null && model !== null && usage !== null && usage !== undefined
				&& usage.models !== null && usage.models !== undefined) {
				var found = usage.models[routeKeyOf(provider, model)];
				if (found !== undefined && found !== null) entry = found;
			}
			var hasModel = provider !== null && model !== null;
			React.useEffect(function () {
				trackerSet({
					hasModel: hasModel,
					sessionId: sessionId,
					provider: provider,
					model: model,
					title: title,
					total: entry === null ? 0 : entry.total || 0,
					buckets: entry === null ? null : {
						uncachedInput: entry.uncachedInput || 0,
						output: entry.output || 0,
						cacheRead: entry.cacheRead || 0,
					},
					bands: entry === null ? null : entry.bands || null,
					bandCount: entry === null || entry.bands === null || entry.bands === undefined ? 0 : Object.keys(entry.bands).length,
				});
			}, [hasModel, sessionId, provider, model, title, entry]);
			// One bounded retry when the projection has not reached this session
			// yet (a plugin installed while the page was open), never a poll.
			React.useEffect(function () {
				if (usage !== undefined || typeof props.refresh !== 'function' || sessionId === null) return undefined;
				var timer = setTimeout(function () {
					try {
						props.refresh(sessionId);
					} catch (error) {
						// a failed nudge only delays the next natural push
					}
				}, 1200);
				return function () {
					clearTimeout(timer);
				};
			}, [usage === undefined, sessionId]);
			return null;
		}
		//#endregion
		//#region usage page
		// `deriveUsage` and `estimateModel` live in usage-core.js: one pure money
		// path shared with the sidebar and imported directly by tests.

		/**
		 * The denominator of every cache-hit rate on the page: cache read against
		 * the whole input side.
		 * @param record - `{uncachedInput, cacheRead}`.
		 * @returns the input-side token count.
		 */
		function cacheBaseOf(record) {
			return inputSideOf(record);
		}

		/**
		 * Cache hit rate of one record.
		 * @param record - `{uncachedInput, cacheRead}`.
		 * @returns a 0–1 ratio.
		 */
		function cacheHitOf(record) {
			var base = cacheBaseOf(record);
			return base > 0 ? ((record === null || record === undefined ? 0 : record.cacheRead) || 0) / base : 0;
		}

		/**
		 * Fold the per-model rows into one row per provider, so a card can report
		 * what the provider was actually asked for — money included, since the
		 * price rules are resolved per model.
		 * @param modelRows - `derived.models`, one `{model, money}` per model.
		 * @returns provider rows, heaviest first.
		 */
		function providerRows(modelRows) {
			var rows = Array.isArray(modelRows) ? modelRows : [];
			var map = {};
			rows.forEach(function (entry) {
				var model = entry === null || entry === undefined ? null : entry.model;
				if (model === null || model === undefined) return;
				var name = typeof model.provider === 'string' && model.provider !== '' ? model.provider : '—';
				var row = map[name];
				if (row === undefined) {
					row = map[name] = {
						provider: name,
						requests: 0,
						total: 0,
						uncachedInput: 0,
						output: 0,
						cacheRead: 0,
						models: 0,
						priced: 0,
						money: 0,
					};
				}
				row.requests += model.requests || 0;
				row.total += model.total || 0;
				row.uncachedInput += model.uncachedInput || 0;
				row.output += model.output || 0;
				row.cacheRead += model.cacheRead || 0;
				row.models += 1;
				if (typeof entry.money === 'number' && Number.isFinite(entry.money)) {
					row.priced += 1;
					row.money += entry.money;
				}
			});
			return Object.keys(map)
				.map(function (name) {
					return map[name];
				})
				.sort(function (left, right) {
					return right.total - left.total;
				});
		}

		/**
		 * Provider summary: requests, tokens, share, input/output and cache hit
		 * rate per provider — the columns a billing console shows.
		 * @param props - `{rows, total}`; `total` is the page-wide token total.
		 * @returns the table element.
		 */
		function ProviderTable(props) {
			var rows = Array.isArray(props.rows) ? props.rows : [];
			if (rows.length === 0) return null;
			var total = props.total || 0;
			return h('div', { className: 'uq-prov' },
				h('div', { className: 'uq-tHead' },
					h('span', null, t('col.provider')),
					h('span', { className: 'uq-tHeadNum' }, t('col.requests')),
					h('span', { className: 'uq-tHeadNum' }, t('col.totalToken')),
					h('span', { className: 'uq-tHeadNum' }, t('col.share')),
					tipped(h('span', { className: 'uq-tHeadNum' }, t('col.io')), t('tip.io')),
					tipped(h('span', { className: 'uq-tHeadNum' }, t('col.cacheHit')), t('tip.cacheHit')),
					h('span', { className: 'uq-tHeadNum' }, t('col.money'))),
				rows.map(function (row) {
					var io = ioText(row);
					var priced = typeof row.priced === 'number' ? row.priced : 0;
					var moneyText = priced === 0 ? t('label.unpriced') : fmtMoney(row.money || 0);
					var moneyTip = priced === 0
						? t('label.unpriced')
						: t('label.priced') + ' ' + priced + ' / ' + (row.models || 0);
					return h('div', { key: row.provider, className: 'uq-tRow' },
						tipped(h('span', { className: 'uq-pName uq-overflow' }, row.provider), t('tip.provider')),
						h('span', { className: 'uq-pNum' }, String(row.requests || 0)),
						h('span', { className: 'uq-pNum' }, fmtTokens(row.total || 0)),
						h('span', { className: 'uq-pNum' }, fmtPercent(shareOf(row.total || 0, total))),
						tipped(h('span', { className: 'uq-pNum' }, io), io + '\n' + t('tip.io')),
						h('span', { className: 'uq-pNum' }, fmtPercent(cacheHitOf(row))),
						tipped(h('span', { className: 'uq-pNum', 'data-muted': priced === 0 ? '1' : '0' }, moneyText), moneyTip));
				}));
		}
		/**
		 * Table footer pager: row count, page-size picker, jump box and the two
		 * step buttons in one wrapping row.
		 * @param props - `{total, page, pageSize, onPage, onSize}`.
		 * @returns the footer element.
		 */
		function Pager(props) {
			var total = typeof props.total === 'number' && Number.isFinite(props.total) ? props.total : 0;
			var size = PAGE_SIZES.indexOf(props.pageSize) === -1 ? DEFAULT_PAGE_SIZE : props.pageSize;
			var pages = Math.max(1, Math.ceil(total / size));
			var page = Math.min(Math.max(1, props.page || 1), pages);
			var from = total === 0 ? 0 : (page - 1) * size + 1;
			var to = Math.min(total, page * size);
			var jumpState = React.useState(String(page));
			var jump = jumpState[0];
			var setJump = jumpState[1];
			var menuState = React.useState(false);
			var menuOpen = menuState[0];
			var setMenuOpen = menuState[1];
			React.useEffect(function () {
				setJump(String(page));
			}, [page]);
			var go = function (next) {
				var value = Math.min(Math.max(1, Math.round(next)), pages);
				if (value !== page && typeof props.onPage === 'function') props.onPage(value);
			};
			var commit = function () {
				var parsed = parseInt(jump, 10);
				if (isNaN(parsed)) {
					setJump(String(page));
					return;
				}
				go(parsed);
				setJump(String(Math.min(Math.max(1, parsed), pages)));
			};
			var unit = t('pager.unit');
			var sizeText = String(size);
			var pickSize = function (next) {
				setMenuOpen(false);
				if (PAGE_SIZES.indexOf(next) === -1 || next === size) return;
				if (typeof props.onSize === 'function') props.onSize(next);
			};
			var trigger = h(Button, {
				variant: 'outline',
				size: 'sm',
				onClick: function () {
					setMenuOpen(!menuOpen);
				},
			}, sizeText);
			var fallback = h(Button, {
				variant: 'outline',
				size: 'sm',
				onClick: function () {
					var index = PAGE_SIZES.indexOf(size);
					pickSize(PAGE_SIZES[(index + 1) % PAGE_SIZES.length]);
				},
			}, sizeText);
			var picker = Menu === null
				? fallback
				: h(Boundary, { fallback: fallback }, h(Menu, {
					open: menuOpen,
					anchor: trigger,
					items: PAGE_SIZES.map(function (value) {
						return { id: String(value), label: unit === '' ? String(value) : value + ' ' + unit };
					}),
					selectedId: String(size),
					align: 'start',
					portal: true,
					onSelect: function (id) {
						pickSize(parseInt(id, 10));
					},
					onClose: function () {
						setMenuOpen(false);
					},
				}));
			return h('div', { className: 'uq-pager' },
				h('span', { className: 'uq-pagerInfo' }, t('pager.total', { total: total }) + ' · ' + t('pager.range', { from: from, to: to })),
				h('div', { className: 'uq-pagerCtl' },
					h('span', { className: 'uq-pagerLabel' }, t('pager.perPage')),
					picker,
					unit === '' ? null : h('span', { className: 'uq-pagerLabel' }, unit),
					h('span', { className: 'uq-pagerLabel' }, t('pager.jumpTo')),
					h(Input, {
						className: 'uq-input uq-jump',
						value: jump,
						inputMode: 'numeric',
						// The visible "跳至" is a sibling, not a label: without this a
						// screen reader announces a nameless edit box.
						'aria-label': t('pager.jumpTo') + ' ' + t('pager.pageUnit'),
						onChange: function (event) {
							setJump(event.target.value);
						},
						onKeyDown: function (event) {
							if (event.key === 'Enter') commit();
						},
						onBlur: commit,
					}),
					h('span', { className: 'uq-pagerLabel' }, t('pager.pageUnit')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						disabled: page <= 1,
						onClick: function () {
							go(page - 1);
						},
					}, t('pager.prev')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						disabled: page >= pages,
						onClick: function () {
							go(page + 1);
						},
					}, t('pager.next')),
					h('span', { className: 'uq-pagerLabel' }, t('pager.of', { page: page, pages: pages }))));
		}

		/**
		 * @param props - `{data, total}`.
		 * @returns the model composition card.
		 */
		function ModelComposition(props) {
			var total = props.total || 0;
			var segments = props.data.map(function (row, index) {
				var share = shareOf(row.model.total || 0, total);
				return {
					key: row.model.key,
					label: modelLabelOf(row.model.provider, row.model.model),
					value: row.model.total,
					color: row.color === undefined || row.color === null ? SERIES[index % SERIES.length] : row.color,
					title: modelHintOf(row.model.provider, row.model.model) + ' · ' + fmtTokens(row.model.total) + ' · ' + fmtPercent(share),
					valueText: fmtTokens(row.model.total) + ' · ' + fmtPercent(share),
				};
			});
			if (segments.length === 0) return h(Empty, { text: t('empty.models') });
			return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
				h('p', { className: 'uq-note' }, t('note.composition')),
				h(StackedBar, { segments: segments, height: 12 }),
				h(Legend, { segments: segments }));
		}

		/**
		 * One table row: name block, share bar, tokens, money. The model table and
		 * the session table are the same four columns, so both draw this one.
		 * @param props - `{name, share, color, segments, requests, total, money}`;
		 * `color` is the row's single model colour, `segments` the per-model split
		 * a session row draws instead.
		 * @returns the row element.
		 */
		function DataRow(props) {
			return h('div', { className: 'uq-tRow' },
				h('div', { className: 'uq-rowName' }, props.name),
				h(ShareCell, { share: props.share, color: props.color, segments: props.segments }),
				h('span', { className: 'uq-rowNum' }, String(props.requests === undefined ? 0 : props.requests)),
				h('span', { className: 'uq-rowNum' }, fmtTokens(props.total)),
				h('span', { className: 'uq-rowNum', 'data-muted': props.money === null ? '1' : '0' },
					props.money === null ? t('label.unpriced') : fmtMoney(props.money)));
		}

		/**
		 * @param props - `{row, total}`; `total` is the corpus token total, so the
		 * share column reads this model against every token on the page.
		 * @returns the model row element.
		 */
		function ModelRow(props) {
			var row = props.row;
			var total = row.model.total || 0;
			var share = shareOf(total, props.total);
			var breakdown = bucketText(row.model);
			var label = modelLabelOf(row.model.provider, row.model.model);
			var rowTitle = modelHintOf(row.model.provider, row.model.model)
				+ '\n' + t('col.tokens') + ' ' + fmtTokens(total) + ' · ' + t('label.share') + ' ' + fmtPercent(share)
				+ '\n' + (row.money === null ? t('label.unpriced') : t('kpi.cost') + ' ' + fmtMoney(row.money))
				+ '\n' + (row.model.sessions || 0) + ' ' + t('col.sessions') + ' · ' + (row.model.requests || 0) + ' ' + t('label.requests')
				+ '\n' + breakdown;
			return h(DataRow, {
				share: share,
				// The row's bar is painted by the same colour the composition card
				// gives this model, so the two blocks can be read against each other.
				color: row.color,
				total: total,
				requests: row.model.requests || 0,
				money: row.money,
				name: [
					tipped(h('span', { className: 'uq-rowTitle' }, label), rowTitle),
					h('span', { className: 'uq-rowMeta' }, row.model.provider + ' · ' + (row.model.sessions || 0) + ' ' + t('col.sessions')),
					tipped(h('span', { className: 'uq-rowMeta uq-break' }, breakdown), breakdown),
				],
			});
		}

		/**
		 * @param props - `{row, total, colors, priceModels}`; `total` is the
		 * corpus token total the session share is measured against, `colors` the
		 * model-key → series colour map the share track is painted with.
		 * @returns one session row with an expandable model breakdown.
		 */
		function SessionRow(props) {
			var expanded = React.useState(false);
			var open = expanded[0];
			var setOpen = expanded[1];
			var session = props.row.session;
			var models = Array.isArray(session.models) ? session.models : [];
			var total = session.total || 0;
			var share = shareOf(total, props.total);
			var money = props.row.money;
			var colors = props.colors === null || props.colors === undefined ? {} : props.colors;
			var colorOf = function (model) {
				var color = colors[model.key];
				return color === undefined || color === null ? SERIES[0] : color;
			};
			// The session's track is the composition bar, scoped to this session:
			// one segment per model it used, each length that model's share of the
			// session's own tokens. The printed percentage stays the row's share of
			// the whole page, as in the model table.
			var segments = models.map(function (model) {
				var modelShare = shareOf(model.total || 0, total);
				var modelLabel = modelLabelOf(model.provider, model.model);
				return {
					key: model.key,
					value: model.total || 0,
					color: colorOf(model),
					title: modelLabel + ' · ' + fmtTokens(model.total || 0) + ' · ' + fmtPercent(modelShare),
				};
			});
			var title = session.title !== null && session.title !== '' ? session.title : (session.cwd || session.sessionId.slice(0, 12));
			var age = fmtAge(session.updatedAt);
			var stamp = fmtStamp(session.updatedAt);
			var meta = models.length + ' ' + t('label.model') + (age === '' ? '' : ' · ' + age);
			var tags = [];
			if (session.deleted === true) tags.push(h(Tag, { key: 'deleted', tone: 'warning' }, t('label.deleted')));
			else if (session.archived === true) tags.push(h(Tag, { key: 'archived', tone: 'neutral' }, t('label.archived')));
			if (session.origin === 'subagent') tags.push(h(Tag, { key: 'subagent', tone: 'neutral' }, t('label.subagent')));
			if (session.live === true) tags.push(h(Tag, { key: 'live', tone: 'success' }, t('label.live')));
			// The expand control is a host Button, not a drawn chevron: it keeps the
			// table row a plain grid, so every column stays where the header says.
			var toggle = h(Button, {
				variant: 'ghost',
				size: 'sm',
				className: 'uq-itemToggle',
				icon: h('span', { className: 'uq-chevron', 'data-open': open ? '1' : '0' }, iconAt(IconChevronLeft, 12)),
				'aria-expanded': open,
				'aria-label': t('col.model'),
				onClick: function () {
					setOpen(!open);
				},
			});
			return h('div', { className: 'uq-item' },
				h(DataRow, {
					share: share,
					segments: segments,
					total: total,
					requests: session.requests || 0,
					money: money,
					name: [
						h('div', { className: 'uq-nameLine' },
							tipped(toggle, open ? t('action.close') : t('col.model')),
							tipped(h('span', { className: 'uq-rowTitle' }, title), title)),
						h('div', { className: 'uq-metaLine' },
							tags,
							tipped(h('span', { className: 'uq-rowMeta uq-overflow' }, meta), stamp === '' ? meta : stamp)),
					],
				}),
				open
					? h('div', { className: 'uq-subList' },
						models.map(function (model) {
							var rules = props.priceModels[model.key] || null;
							var modelMoney = moneyOf(rules, model);
							var modelShare = shareOf(model.total || 0, total);
							var modelBreak = bucketText(model);
							var modelLabel = modelLabelOf(model.provider, model.model);
							var modelHint = modelHintOf(model.provider, model.model);
							return h('div', { key: model.key, className: 'uq-subRow' },
								h('div', { className: 'uq-subName' },
									tipped(h('span', { className: 'uq-overflow' }, modelLabel), modelHint),
									tipped(h('span', { className: 'uq-subBreak uq-overflow' }, modelBreak), modelBreak)),
								h(ShareCell, { share: modelShare, color: colorOf(model) }),
								h('span', { className: 'uq-subNum' }, String(model.requests || 0)),
								h('span', { className: 'uq-subNum' }, fmtTokens(model.total)),
								h('span', { className: 'uq-subNum' }, modelMoney === null ? '' : fmtMoney(modelMoney.value)));
						}))
					: null);
		}

		/**
		 * Order rows by one column. Values the getter reports as `null`/`undefined`
		 * (an unpriced row, a model with no timestamp) sink to the bottom in both
		 * directions instead of pretending to be zero.
		 * @param rows - rows in their default order.
		 * @param sort - `{key, dir}` where `dir` is -1 or 1, or `null`.
		 * @param sorts - column key to value getter.
		 * @returns a new array, or `rows` itself when nothing is sorted.
		 */
		function sortRowsOf(rows, sort, sorts) {
			if (sort === null || sort === undefined) return rows;
			var getter = sorts === null || sorts === undefined ? undefined : sorts[sort.key];
			if (typeof getter !== 'function') return rows;
			var copy = rows.slice();
			copy.sort(function (left, right) {
				var a = getter(left);
				var b = getter(right);
				var aEmpty = a === null || a === undefined;
				var bEmpty = b === null || b === undefined;
				if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : (aEmpty ? 1 : -1);
				if (a === b) return 0;
				return a < b ? -sort.dir : sort.dir;
			});
			return copy;
		}

		/**
		 * The order control drawn in a card header: 「按时间」 or 「按 token」. Each
		 * table gets its own instance, so one card's order never moves the other's.
		 * @param props - `{id, value, onChange}`; `value` is `'time'` or `'tokens'`.
		 * @returns the control element.
		 */
		function OrderTabs(props) {
			return h('div', { className: 'uq-order' },
				h(Tabs, {
					id: props.id,
					label: t('label.order'),
					items: [
						{ value: 'time', label: t('order.time') },
						{ value: 'tokens', label: t('order.tokens') },
					],
					value: props.value,
					onChange: props.onChange,
				}));
		}

		/**
		 * One page of rows with the pager pinned to the card foot, so two
		 * side-by-side cards line up however few rows they hold. Both tables draw
		 * this, which is what keeps page state, slicing, sorting and the footer
		 * identical.
		 * @param props - `{title, unit, empty, first, className, rows, keyOf, sort, sorts, renderRow}`.
		 * @returns the card element.
		 */
		function PagedCard(props) {
			var rows = Array.isArray(props.rows) ? props.rows : [];
			var pageState = React.useState(1);
			var sizeState = React.useState(pageSizeStored());
			var size = sizeState[0];
			var sort = props.sort === undefined ? null : props.sort;
			// Reordering must not leave the reader on a page that now means something
			// else, so a changed order starts again at the first page.
			var sortKey = sort === null ? '' : sort.key + ':' + sort.dir;
			React.useEffect(function () {
				pageState[1](1);
			}, [sortKey]);
			var order = sortRowsOf(rows, sort, props.sorts);
			var pages = Math.max(1, Math.ceil(order.length / size));
			var page = Math.min(pageState[0], pages);
			var from = (page - 1) * size;
			var slice = order.slice(from, page * size);
			var keyOf = typeof props.keyOf === 'function' ? props.keyOf : function () { return ''; };
			var keys = slice.map(keyOf);
			return h(Card, { title: props.title, aside: rows.length + ' ' + props.unit, actions: props.actions },
				rows.length === 0 ? h(Empty, { text: props.empty })
					: h(React.Fragment, null,
						h(RowHead, { first: props.first }),
						h(AnimatedRows, {
							className: props.className,
							rowKeys: keys,
							ready: true,
							resetKey: '',
						}, slice.map(props.renderRow)),
						h(Pager, {
							total: rows.length,
							page: page,
							pageSize: size,
							onPage: function (next) {
								pageState[1](next);
							},
							onSize: function (next) {
								sizeState[1](next);
								pageSizeSave(next);
								pageState[1](1);
							},
						})));
		}

		/**
		 * Provider card: the per-provider summary on its own row under the two
		 * tables, so it reads as a block of its own instead of a footnote.
		 * @param props - `{rows, total}`.
		 * @returns the card element.
		 */
		function ProviderCard(props) {
			var rows = Array.isArray(props.rows) ? props.rows : [];
			if (rows.length === 0) return null;
			return h(Card, { title: t('title.byProvider'), aside: rows.length + ' ' + t('label.items') },
				h(ProviderTable, { rows: rows, total: props.total }));
		}

		/**
		 * Split one series into the runs that may be drawn as a line.
		 *
		 * A day with no tokens sits exactly on the axis, so a segment between two
		 * such days IS the axis: drawn, it paints a second baseline in the series
		 * colour and buries the axis labels under a coloured ruler. Those segments
		 * are dropped; every other segment — including the one that leaves or
		 * rejoins the baseline — is kept, so a peak still rises out of the axis
		 * instead of floating free.
		 * @param values - one series, day by day.
		 * @returns point runs (index lists, each at least two long).
		 */
		function lineRuns(values) {
			var runs = [];
			var current = null;
			for (var index = 0; index < values.length - 1; index += 1) {
				if (!(values[index] > 0) && !(values[index + 1] > 0)) {
					current = null;
					continue;
				}
				if (current === null) {
					current = [index];
					runs.push(current);
				}
				current.push(index + 1);
			}
			return runs;
		}

		/**
		 * Daily tokens per model over the selected chart span (7 or 30 days), one
		 * line per model. The window constants come from `lib/shared.js`, the same
		 * source the host uses for its history limits.
		 *
		 * The window is the HOST's calendar day, not the browser's: the host
		 * buckets every token into its own local day, so a browser in another time
		 * zone would otherwise shift the whole chart by a day (and label the points
		 * with the wrong weekday). `timezone` is `snapshot.timezone`.
		 *
		 * Hovering anywhere in the plot draws a vertical cursor at the nearest day
		 * and opens one panel with that day's total and every model's tokens and
		 * share, so a glance gives the whole picture instead of one point at a
		 * time. When the corpus carries no per-model days (an older host), the
		 * chart falls back to one aggregate line from `totals`.
		 * @param props - `{models, totals, timezone}`; `totals` is `snapshot.days`.
		 * @returns the chart element.
		 */
		function ModelDayChart(props) {
			var spanState = React.useState(spanModeStored);
			var span = spanState[0];
			var setSpan = spanState[1];
			var spanDays = span === 'week' ? CHART_WEEK_DAYS : CHART_DAYS;
			var days = dayWindow(hostToday(props.timezone), spanDays);
			var series = (Array.isArray(props.models) ? props.models : []).map(function (row, index) {
				var byDay = row.model.days !== null && typeof row.model.days === 'object' ? row.model.days : {};
				return {
					key: row.model.key,
					label: modelLabelOf(row.model.provider, row.model.model),
					color: row.color === undefined || row.color === null ? SERIES[index % SERIES.length] : row.color,
					values: days.map(function (day) {
						return typeof byDay[day] === 'number' ? byDay[day] : 0;
					}),
					total: row.model.total || 0,
				};
			});
			var max = 0;
			var peakOf = function (lines) {
				var peak = 0;
				lines.forEach(function (line) {
					line.values.forEach(function (value) {
						if (value > peak) peak = value;
					});
				});
				return peak;
			};
			max = peakOf(series);
			if (max <= 0) {
				var provided = {};
				(Array.isArray(props.totals) ? props.totals : []).forEach(function (entry) {
					if (entry === null || typeof entry !== 'object' || typeof entry.day !== 'string') return;
					var value = typeof entry.total === 'number' && Number.isFinite(entry.total) ? entry.total : 0;
					provided[entry.day] = (provided[entry.day] || 0) + value;
				});
				var fallback = days.map(function (day) {
					return provided[day] || 0;
				});
				var fallbackTotal = fallback.reduce(function (sum, value) {
					return sum + value;
				}, 0);
				series = fallbackTotal > 0
					? [{ key: '__all__', label: t('scope.total'), color: SERIES[0], values: fallback, total: fallbackTotal }]
					: [];
				max = peakOf(series);
			}
			var hoverState = React.useState(null);
			var hover = hoverState[0];
			var setHover = hoverState[1];
			if (series.length === 0 || max <= 0) return h(Empty, { text: t('empty.days') });
			var dayTotals = days.map(function (_day, index) {
				var sum = 0;
				series.forEach(function (line) {
					sum += line.values[index];
				});
				return sum;
			});
			var dayLabels = days.map(function (day) {
				return fmtDay(day) + ' ' + t('weekday.' + DAY_KEYS[weekdayOfDay(day)]);
			});
			var W = 1560;
			var H = 200;
			var left = 68;
			var right = 20;
			var top = 14;
			var bottom = 30;
			var plotWidth = W - left - right;
			var plotHeight = H - top - bottom;
			var xOf = function (index) {
				return left + (days.length <= 1 ? 0 : (index / (days.length - 1)) * plotWidth);
			};
			var yOf = function (value) {
				return top + plotHeight - (max > 0 ? (value / max) * plotHeight : 0);
			};
			var axis = [0, 0.5, 1].map(function (ratio) {
				var y = yOf(max * ratio);
				return h('g', { key: 'g' + ratio },
					h('line', { className: 'uq-chartGrid', x1: left, x2: W - right, y1: y, y2: y }),
					h('text', { className: 'uq-chartAxis', x: left - 10, y: y + 4, textAnchor: 'end' }, fmtTokens(max * ratio)));
			});
			var tickIndexes = days.length <= 7
				? days.map(function (_day, index) {
					return index;
				})
				: [0, 5, 10, 15, 20, 25, 29].filter(function (index) {
					return index < days.length;
				});
			var ticks = tickIndexes.map(function (index) {
				return h('text', { key: 'x' + index, className: 'uq-chartAxis', x: xOf(index), y: H - 10, textAnchor: 'middle' }, fmtDay(days[index]));
			});
			var onMove = function (event) {
				var box = event.currentTarget.getBoundingClientRect();
				if (!(box.width > 0) || days.length <= 1) return;
				var x = ((event.clientX - box.left) / box.width) * W;
				var index = Math.round(((x - left) / plotWidth) * (days.length - 1));
				setHover(Math.max(0, Math.min(days.length - 1, index)));
			};
			var onLeave = function () {
				setHover(null);
			};
			var cursor = hover === null ? null : h('g', null,
				h('line', {
					className: 'uq-chartCursor',
					x1: xOf(hover),
					x2: xOf(hover),
					y1: top,
					y2: top + plotHeight,
				}),
				series.map(function (line) {
					// The cursor marks the day's real values; a zero day has no mark
					// to point at, and one on the axis would read as a plotted zero.
					if (!(line.values[hover] > 0)) return null;
					return h('circle', {
						key: 'hv' + line.key,
						cx: xOf(hover),
						cy: yOf(line.values[hover]),
						r: 3.6,
						fill: line.color,
					});
				}));
			var popup = null;
			if (hover !== null) {
				var percent = (xOf(hover) / W) * 100;
				var flip = percent > 62;
				var shown = series
					.filter(function (line) {
						return line.values[hover] > 0;
					})
					.sort(function (leftLine, rightLine) {
						return rightLine.values[hover] - leftLine.values[hover];
					});
				popup = h('div', {
					className: 'uq-tipCard',
					style: {
						left: percent + '%',
						transform: 'translate(' + (flip ? '-100%' : '0') + ', 0)',
					},
				},
					h('div', { className: 'uq-tipHead' },
						h('span', null, dayLabels[hover]),
						h('span', { className: 'uq-tipSum' }, fmtTokens(dayTotals[hover]) + ' ' + t('label.tokens'))),
					shown.length === 0
						? h('div', { className: 'uq-tipEmpty' }, t('label.noUsage'))
						: shown.map(function (line) {
							var share = shareOf(line.values[hover], dayTotals[hover]);
							return h('div', { className: 'uq-tipRow', key: line.key },
								h('span', { className: 'uq-tipDot', style: { background: line.color } }),
								tipped(h('span', { className: 'uq-tipName' }, line.label), line.label),
								h('span', { className: 'uq-tipNum' }, fmtTokens(line.values[hover])),
								h('span', { className: 'uq-tipNum' }, fmtPercent(share)));
						}));
			}
			return h('div', { className: 'uq-centerWide' },
				h(WeekMonthToggle, {
					id: 'uq-span',
					label: t('title.daily'),
					value: span,
					onChange: function (next) {
						var chosen = next === 'month' ? 'month' : 'week';
						setSpan(chosen);
						spanModeSave(chosen);
					},
					caption: span === 'week' ? t('desc.dailyWeek') : t('desc.dailyMonth'),
				}),
				h('div', { className: 'uq-chartWrap' },
					h('svg', {
						className: 'uq-chart',
						viewBox: '0 0 ' + W + ' ' + H,
						role: 'img',
						'aria-label': t('title.daily'),
						onMouseMove: onMove,
						onMouseLeave: onLeave,
					},
						axis,
						ticks,
						series.map(function (line) {
							return h('g', { key: line.key },
								lineRuns(line.values).map(function (run) {
									return h('polyline', {
										key: 'l' + run[0],
										className: 'uq-chartLine',
										points: run.map(function (index) {
											return xOf(index) + ',' + yOf(line.values[index]);
										}).join(' '),
										stroke: line.color,
									});
								}),
								// No marker on a zero day: it would sit on the axis, the
								// very overlap the line runs above already avoid.
								line.values.map(function (value, index) {
									if (!(value > 0)) return null;
									return h('circle', {
										key: 'p' + index,
										className: 'uq-chartDot',
										cx: xOf(index),
										cy: yOf(value),
										r: hover === index ? 0 : 2.2,
										fill: line.color,
									});
								}));
						}),
						cursor),
					popup),
				h(Legend, {
					segments: series.map(function (line) {
						return { key: line.key, label: line.label, value: line.total, color: line.color };
					}),
				}));
		}

		/**
		 * Paint one heat cell from its share of the peak.
		 *
		 * One hue with a ramp of mixes, not a categorical colour: intensity is the
		 * value being encoded, and a neutral brand alias would make the whole grid
		 * read as "empty" on the dark theme.
		 * @param ratio - cell value ÷ peak, in `[0,1]`.
		 * @returns a `background` value, or `undefined` for an empty cell.
		 */
		function heatFill(ratio) {
			if (!(ratio > 0)) return undefined;
			return 'color-mix(in oklab, ' + HEAT_HUE + ' ' + Math.round(10 + ratio * 80) + '%, var(--dsw-alias-bg-layer-2))';
		}

		/**
		 * One cell tip, worded the same way in both views.
		 * @param scope - what the cell covers, e.g. `周一 09:00` or `2026-11-13 周五`.
		 * @param total - tokens in the cell.
		 * @param ratio - cell value ÷ peak.
		 * @returns the tooltip text.
		 */
		function heatTip(scope, total, ratio) {
			return scope + ' · ' + fmtTokens(total) + ' ' + t('label.tokens')
				+ (total > 0 ? ' · ' + fmtPercent(ratio) + ' ' + t('label.ofPeak') : ' · ' + t('label.noUsage'));
		}

		/**
		 * The single heat grid both activity views draw: one corner cell, a header
		 * row of column labels, then a label plus cells for each weekday. Week and
		 * month only differ in what they feed it — 24 hour columns of a week, or one
		 * column per week of a year — so cell size, gap, corner and tooltip stay
		 * identical across the two views.
		 * @param props - `{corner, cols, colLabel, rowLabel, cell, peak, labelWidth}`;
		 * `labelWidth` widens the weekday column where a row label carries a mark.
		 * @returns the grid element.
		 */
		function HeatGrid(props) {
			var nodes = [h('div', { key: 'corner', className: 'uq-gridCorner' }, props.corner || '')];
			for (var column = 0; column < props.cols; column += 1) {
				nodes.push(h('div', { key: 'c' + column, className: 'uq-gridCol' }, props.colLabel(column)));
			}
			WEEK_ORDER.forEach(function (weekday, row) {
				nodes.push(h('div', { key: 'r' + weekday, className: 'uq-gridRow' }, props.rowLabel(row, weekday)));
				for (var column = 0; column < props.cols; column += 1) {
					var cell = props.cell(column, row, weekday);
					if (cell === null) {
						nodes.push(h('div', { key: 'e' + row + '-' + column, className: 'uq-gridBlank' }));
						continue;
					}
					var ratio = props.peak > 0 ? cell.total / props.peak : 0;
					var tip = heatTip(cell.scope, cell.total, ratio);
					nodes.push(tipped(h('div', {
						key: cell.key,
						className: 'uq-cell uq-cellSquare',
						style: { background: heatFill(ratio) },
						// A tooltip is a mouse affordance. These two attributes are the
						// keyboard and screen-reader equivalent: every cell is a tab stop
						// that announces its own date and numbers.
						tabIndex: 0,
						role: 'img',
						'aria-label': tip,
					}), tip));
				}
			});
			return h('div', {
				className: 'uq-grid',
				role: 'group',
				'aria-label': props.label,
				style: { gridTemplateColumns: (props.labelWidth === undefined ? 26 : props.labelWidth) + 'px repeat(' + props.cols + ', minmax(0,1fr))' },
			}, nodes);
		}

		/**
		 * Week view: 24 hour columns over the all-history weekday rhythm.
		 *
		 * The block's width belongs to the card, not to this view (see
		 * `ActivityHeatmap`): the week is the tall one because its 24 columns are
		 * wide, and the width never changes when the reader switches to 月.
		 * @param props - `{bands, timezone}`; merged hour-of-week bands keyed by
		 * model, and the host's calendar zone, which decides "today's weekday".
		 * @returns the grid element.
		 */
		function WeekHeat(props) {
			var bands = props.bands !== null && typeof props.bands === 'object' ? props.bands : {};
			var totals = new Array(168).fill(0);
			for (var key in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, key)) continue;
				var slots = bands[key];
				if (slots === null || typeof slots !== 'object') continue;
				for (var slot in slots) {
					if (!Object.prototype.hasOwnProperty.call(slots, slot)) continue;
					var index = Number(slot);
					if (!Number.isInteger(index) || index < 0 || index > 167) continue;
					var value = slots[slot];
					if (!Array.isArray(value)) continue;
					totals[index] += (value[0] || 0) + (value[1] || 0) + (value[2] || 0);
				}
			}
			var max = 0;
			totals.forEach(function (total) {
				if (total > max) max = total;
			});
			if (max <= 0) return h(Empty, { text: t('empty.days') });
			// Monday-first grid: every weekday after today's has not happened yet this
			// week, so what its row shows is that day of last week. The row says so in
			// full — 上周四 — painted red, instead of a separate mark beside the name.
			var todayIndex = (weekdayOfDay(hostToday(props.timezone)) + 6) % 7;
			return h(React.Fragment, null,
				h('p', { className: 'uq-note', style: { marginBottom: '6px' } },
					t('label.max') + ' ' + fmtTokens(max) + ' ' + t('label.tokens')),
				h(HeatGrid, {
					corner: '',
					cols: 24,
					peak: max,
					// Room for a three-character label: 上周四.
					labelWidth: 34,
					label: t('title.heatmap') + ' · ' + t('heat.weekCaption'),
					colLabel: function (hour) {
						return hour % 3 === 0 ? String(hour).padStart(2, '0') + ':00' : '';
					},
					rowLabel: function (row, weekday) {
						var label = t('weekday.' + DAY_KEYS[weekday]);
						if (!((weekday + 6) % 7 > todayIndex)) return label;
						return h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, t('label.lastWeek') + label);
					},
					cell: function (hour, row, weekday) {
						return {
							key: weekday + '-' + hour,
							scope: t('weekday.' + DAY_KEYS[weekday]) + ' ' + String(hour).padStart(2, '0') + ':00',
							total: totals[weekday * 24 + hour],
						};
					},
				}));
		}

		/**
		 * Month view: one column per week of the past year, one cell per day, with
		 * the month written over the column where it starts.
		 *
		 * Pure day-key arithmetic on the host's calendar: a `Date` here would be
		 * read in the browser's time zone, which is exactly the off-by-one this view
		 * must not have.
		 * @param props - `{days, timezone}`; `snapshot.days` day totals and
		 * `snapshot.timezone`.
		 * @returns the grid element.
		 */
		function MonthHeat(props) {
			var totals = {};
			(Array.isArray(props.days) ? props.days : []).forEach(function (entry) {
				if (entry === null || typeof entry !== 'object' || typeof entry.day !== 'string') return;
				var value = typeof entry.total === 'number' && Number.isFinite(entry.total) ? entry.total : 0;
				totals[entry.day] = (totals[entry.day] || 0) + value;
			});
			var today = hostToday(props.timezone);
			var start = shiftDay(today, -364);
			// Rewind to the Monday that opens that week, so every column is a week.
			start = shiftDay(start, -((weekdayOfDay(start) + 6) % 7));
			var weeks = [];
			for (var cursor = start; cursor <= today; cursor = shiftDay(cursor, 7)) {
				var column = [];
				for (var step = 0; step < 7; step += 1) {
					var day = shiftDay(cursor, step);
					column.push(day <= today ? day : null);
				}
				weeks.push(column);
			}
			var max = 0;
			weeks.forEach(function (column) {
				column.forEach(function (day) {
					if (day === null) return;
					var total = totals[day] || 0;
					if (total > max) max = total;
				});
			});
			if (max <= 0) return h(Empty, { text: t('empty.days') });
			var labels = {};
			var lastMonth = -1;
			var lastLabel = -8;
			weeks.forEach(function (column, index) {
				var firstDay = null;
				column.forEach(function (day) {
					if (firstDay === null && day !== null) firstDay = day;
				});
				if (firstDay === null) return;
				var month = Number(firstDay.slice(5, 7));
				if (month === lastMonth) return;
				lastMonth = month;
				if (index - lastLabel < 3) return;
				lastLabel = index;
				labels[index] = fmtMonthShort(month);
			});
			return h(React.Fragment, null,
				h('p', { className: 'uq-note', style: { marginBottom: '6px' } },
					start + ' – ' + today + ' · ' + t('label.max') + ' ' + fmtTokens(max) + ' ' + t('label.tokens')),
				h(HeatGrid, {
					corner: '',
					cols: weeks.length,
					peak: max,
					label: t('title.heatmap') + ' · ' + t('heat.monthCaption'),
					colLabel: function (index) {
						return labels[index] || '';
					},
					rowLabel: function (row, weekday) {
						return weekday === 1 || weekday === 3 || weekday === 5 ? t('wds.' + DAY_KEYS[weekday]) : '';
					},
					cell: function (column, row, weekday) {
						var day = weeks[column][row];
						if (day === null) return null;
						return {
							key: day,
							scope: day + ' ' + t('weekday.' + DAY_KEYS[weekday]),
							total: totals[day] || 0,
						};
					},
				}));
		}

		/**
		 * Activity card body: the weekday × hour rhythm, or one year of days laid
		 * out by week with the months on top. The toggle is the page tab strip, so
		 * it reads as the same control as the 概览/模型/会话 switch above it.
		 *
		 * One wrapper, one width: both views share `uq-centerHeat`, so switching
		 * 周/月 only changes the height of the block — the week's 24 columns are
		 * wide cells, the month's ~53 are narrow ones.
		 * @param props - `{bands, days, timezone}`.
		 * @returns the heatmap element.
		 */
		function ActivityHeatmap(props) {
			var modeState = React.useState(heatModeStored);
			var mode = modeState[0];
			var setMode = modeState[1];
			return h('div', { className: 'uq-centerHeat' },
				h(WeekMonthToggle, {
					id: 'uq-heat',
					label: t('title.heatmap'),
					value: mode,
					onChange: function (next) {
						var chosen = next === 'month' ? 'month' : 'week';
						setMode(chosen);
						heatModeSave(chosen);
					},
					caption: mode === 'week' ? t('heat.weekCaption') : t('heat.monthCaption'),
				}),
				mode === 'week'
					? h(WeekHeat, { bands: props.bands, timezone: props.timezone })
					: h(MonthHeat, { days: props.days, timezone: props.timezone }));
		}

		/**
		 * The usage page.
		 * @param props - slot props plus our injected helpers.
		 * @returns the page element.
		 */
		function UsagePage(props) {
			var snapshot = React.useSyncExternalStore(snapsSubscribe, snapsSnapshot);
			var doc = React.useSyncExternalStore(pricesSubscribe, pricesSnapshot);
			// Every model row is titled by its display name; this only redraws them
			// when the catalog answers.
			useModelCatalog();
			var archiveState = React.useState(archiveStored());
			var archiveMode = archiveState[0];
			var setArchiveMode = archiveState[1];
			// Each table owns its order, and the choice survives leaving the page.
			var modelOrderState = React.useState(modelOrderStored());
			var modelOrder = modelOrderState[0];
			var setModelOrder = modelOrderState[1];
			var sessionOrderState = React.useState(sessionOrderStored());
			var sessionOrder = sessionOrderState[0];
			var setSessionOrder = sessionOrderState[1];
			var switchArchive = function (next) {
				var mode = next === 'exclude' ? 'exclude' : 'include';
				if (mode === archiveMode) return;
				archiveSave(mode);
				setArchiveMode(mode);
				void loadSnapshot(true);
			};
			React.useEffect(function () {
				void loadSnapshot(false);
				var onFocus = function () {
					if (snapsRecord().value === null || Date.now() - snapsRecord().fetchedAt > 15000) void loadSnapshot(true);
				};
				window.addEventListener('focus', onFocus);
				return function () {
					window.removeEventListener('focus', onFocus);
				};
			}, []);
			var openPanel = props.openPanel;
			var snapshotValue = snapshot;
			var derived = React.useMemo(function () {
				if (snapshotValue === null) return null;
				return deriveUsage(snapshotValue, doc, SERIES);
			}, [snapshotValue, doc]);
			var header = h('header', { className: 'uq-head' },
				h('div', { className: 'uq-headMain' },
					h('h2', { className: 'uq-title' }, t('name')),
					h('p', { className: 'uq-sub' }, t('subtitle'))),
				h('div', { className: 'uq-headActions' },
					tipped(h('span', { className: 'uq-toggle' },
						h('span', { className: 'uq-note' }, archiveMode === 'include' ? t('archive.include') : t('archive.exclude')),
						h(Switch, {
							checked: archiveMode === 'include',
							label: archiveMode === 'include' ? t('archive.include') : t('archive.exclude'),
							onChange: function (next) {
								switchArchive(next === true ? 'include' : 'exclude');
							},
						})), t('tip.archive')),
					snapshotValue !== null ? h(Pill, null, t('label.updated') + ' ' + fmtAge(snapshotValue.generatedAt)) : null,
					snapshotValue !== null && snapshotValue.partial === true
						? h('span', { className: 'uq-warnRow' }, iconAt(IconWarning, 12), t('warn.partial'))
						: null,
					h(Button, {
						variant: 'outline',
						size: 'sm',
						icon: iconAt(IconRefresh, 13),
						onClick: function () {
							void loadSnapshot(true);
						},
					}, t('action.refresh')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						icon: iconAt(IconSettings, 13),
						onClick: function () {
							if (typeof openPanel === 'function') openPanel('usage-quota-prices');
						},
					}, t('action.prices'))));
			var body;
			if (derived === null) {
				body = snapsRecord().error !== null
					? h(Card, { title: t('error.snapshot') }, h('p', { className: 'uq-hint' }, t(snapsRecord().error === 'warn.noSessionQuery' ? 'warn.noSessionQuery' : 'error.snapshot')),
						h(Button, { variant: 'outline', size: 'sm', onClick: function () { void loadSnapshot(true); } }, t('action.refresh')))
					: h(Card, { title: t('name') }, h('div', { className: 'uq-loading' }, h(TextShimmer, { active: true }, t('label.estimating'))));
			} else {
				var totals = snapshotValue.totals || {};
				var total = totals.total || 0;
				var pricedTotal = derived.priced;
				var cacheBase = cacheBaseOf(totals);
				var hitRate = cacheHitOf(totals);
				var kpis = h('div', { className: 'uq-kpis' },
					h(Kpi, {
						label: t('kpi.total'),
						value: fmtTokens(total),
						hint: (totals.requests || 0) + ' ' + t('label.requests'),
						tip: t('tip.total'),
					}),
					h(Kpi, {
						label: t('kpi.uncached'),
						value: fmtTokens(totals.uncachedInput || 0),
						hint: fmtPercent(shareOf(totals.uncachedInput, total)) + ' ' + t('label.share'),
						tip: t('tip.uncached'),
					}),
					h(Kpi, {
						label: t('kpi.output'),
						value: fmtTokens(totals.output || 0),
						hint: fmtPercent(shareOf(totals.output, total)) + ' ' + t('label.share'),
						tip: t('tip.output'),
					}),
					h(Kpi, {
						label: t('kpi.cacheHit'),
						value: fmtPercent(hitRate),
						hint: fmtTokens(totals.cacheRead || 0) + ' / ' + fmtTokens(cacheBase),
						tip: t('tip.cacheHit'),
					}),
					h(Kpi, {
						label: t('kpi.cost'),
						value: pricedTotal > 0 ? fmtMoney(derived.money) : t('label.unpriced'),
						tone: pricedTotal > 0 ? undefined : 'muted',
						hint: t('label.priced') + ' ' + pricedTotal + ' / ' + (totals.models || 0),
						tip: t('tip.cost'),
					}),
					h(Kpi, {
						label: t('kpi.sessions'),
						value: (totals.sessions || 0) + ' / ' + (totals.models || 0),
						tip: t('tip.sessions'),
					}));
				var warnings = [];
				if (snapshotValue.partial === true) warnings.push(t('warn.partial'));
				if (derived.partialMoney) warnings.push(t('warn.omitted'));
				var composition = h(Card, {
					title: t('col.model'),
					aside: fmtTokens(total) + ' ' + t('label.tokens'),
				}, h(ModelComposition, { data: derived.models, total: total }));
				var providers = providerRows(derived.models);
				// One control per card, each ordering only its own table: 「按时间」 uses
				// that row's own clock — a model's last use, a session's last activity —
				// and 「按 token」 uses its token total.
				var modelSort = { key: modelOrder === 'time' ? 'first' : 'tokens', dir: -1 };
				var sessionSort = { key: sessionOrder === 'time' ? 'first' : 'tokens', dir: -1 };
				body = h(React.Fragment, null,
					kpis,
					warnings.length > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, warnings.map(function (text) {
						return h('div', { key: text, className: 'uq-warnRow' }, iconAt(IconWarning, 12), text);
					})) : null,
					composition,
					h('div', { className: 'uq-cols' },
						h(PagedCard, {
							title: t('title.byModel'),
							unit: t('label.model'),
							empty: t('empty.models'),
							first: t('col.model'),
							actions: h(OrderTabs, {
								id: 'uq-order-model',
								value: modelOrder,
								onChange: function (next) {
									var mode = next === 'time' ? 'time' : 'tokens';
									setModelOrder(mode);
									modelOrderSave(mode);
								},
							}),
							className: 'uq-rows',
							rows: derived.models,
							keyOf: function (row) {
								return row.model.key;
							},
							// 「按时间」 is this model's last use; 「按 token」 is what it spent.
							sort: modelSort,
							sorts: {
								first: function (row) {
									return row.model.lastAt === undefined ? null : row.model.lastAt;
								},
								tokens: function (row) {
									return row.model.total || 0;
								},
							},
							renderRow: function (row) {
								return h(ModelRow, { key: row.model.key, rowKey: row.model.key, row: row, total: total });
							},
						}),
						h(PagedCard, {
							title: t('title.bySession'),
							unit: t('label.session'),
							empty: t('empty.sessions'),
							first: t('col.session'),
							actions: h(OrderTabs, {
								id: 'uq-order-session',
								value: sessionOrder,
								onChange: function (next) {
									var mode = next === 'time' ? 'time' : 'tokens';
									setSessionOrder(mode);
									sessionOrderSave(mode);
								},
							}),
							className: 'uq-list',
							rows: derived.sessions,
							keyOf: function (row) {
								return row.session.sessionId;
							},
							// 「按时间」 is this session's last activity; 「按 token」 is what it spent.
							sort: sessionSort,
							sorts: {
								first: function (row) {
									return row.session.updatedAt === undefined ? null : row.session.updatedAt;
								},
								tokens: function (row) {
									return row.session.total || 0;
								},
							},
							renderRow: function (row) {
								return h(SessionRow, {
									key: row.session.sessionId,
									rowKey: row.session.sessionId,
									row: row,
									total: total,
									colors: derived.colors,
									priceModels: doc !== null && doc !== undefined ? doc.models || {} : {},
								});
							},
						})),
					h(ProviderCard, { rows: providers, total: total }),
					h(Card, { title: t('title.heatmap'), note: t('desc.heatmap') },
						h(ActivityHeatmap, {
							bands: derived.bands,
							days: snapshotValue.days || [],
							timezone: snapshotValue.timezone === undefined ? null : snapshotValue.timezone,
						})),
					h(Card, { title: t('title.daily'), note: t('desc.daily') + zoneNote(snapshotValue.timezone) },
						h(ModelDayChart, {
							models: derived.models,
							totals: snapshotValue.days || [],
							timezone: snapshotValue.timezone === undefined ? null : snapshotValue.timezone,
						})));
			}
			return h('div', { className: 'uq-page' },
				h('div', { className: 'uq-wrap' }, header, body));
		}
		//#endregion
		//#region price page
		/**
		 * Weekday selector: the host's own buttons, so the chips are the same
		 * rounded rectangle as every other action on the page — no bespoke styling.
		 * @param props - `{days, onChange}`.
		 * @returns the chip row.
		 */
		function DayPicker(props) {
			var days = Array.isArray(props.days) ? props.days : [];
			var toggle = function (index) {
				var next = days.slice();
				var position = next.indexOf(index);
				if (position === -1) next.push(index);
				else next.splice(position, 1);
				next.sort();
				props.onChange(next);
			};
			var all = days.length === 0;
			return h('div', { className: 'uq-daysPick' },
				h(Button, {
					size: 'sm',
					variant: all ? 'primary' : 'outline',
					onClick: function () {
						props.onChange([]);
					},
				}, t('label.allDays')),
				WEEK_ORDER.map(function (index) {
					var key = DAY_KEYS[index];
					return h(Button, {
						key: key,
						size: 'sm',
						variant: days.indexOf(index) !== -1 ? 'primary' : 'outline',
						onClick: function () {
							toggle(index);
						},
					}, t('day.' + key));
				}));
		}

		/**
		 * The three rate inputs of one period or of the all-day template.
		 * @param props - `{values, className, onChange(field, text)}`.
		 * @returns the rate row.
		 */
		function RateFields(props) {
			return h('div', { className: 'uq-rateGrid' }, RATE_KEYS.map(function (field) {
				return h('div', { key: field, className: 'uq-rateItem' },
					h('span', { className: 'uq-rateLabel' }, t('th.rate.' + field)),
					h(Input, {
						className: 'uq-input ' + (props.className || 'uq-numSmall'),
						value: props.values[field],
						inputMode: 'decimal',
						placeholder: '0',
						'aria-label': t('th.rate.' + field),
						onChange: function (event) {
							props.onChange(field, event.target.value);
						},
					}));
			}));
		}

		/**
		 * One period editor row.
		 * @param props - `{period, index, invalid, error, onChange, onRemove}`.
		 * @returns the row element.
		 */
		function PeriodRow(props) {
			var period = props.period;
			var update = function (patch) {
				var next = {};
				for (var key in period) {
					if (Object.prototype.hasOwnProperty.call(period, key)) next[key] = period[key];
				}
				for (var patchKey in patch) {
					if (Object.prototype.hasOwnProperty.call(patch, patchKey)) next[patchKey] = patch[patchKey];
				}
				props.onChange(next);
			};
			return h('div', { className: 'uq-period', 'data-invalid': props.invalid ? '1' : undefined },
				h('div', { className: 'uq-periodTop' },
					h(Input, {
						className: 'uq-input uq-periodName',
						value: period.label,
						placeholder: t('th.period') + ' ' + (props.index + 1),
						'aria-label': t('th.period') + ' ' + (props.index + 1),
						onChange: function (event) {
							update({ label: event.target.value });
						},
					}),
					h(DayPicker, {
						days: period.days,
						onChange: function (days) {
							update({ days: days });
						},
					}),
					h(Button, {
						variant: 'ghost',
						size: 'sm',
						icon: iconAt(IconTrash, 12),
						onClick: props.onRemove,
						'aria-label': t('action.delete') + ' ' + (props.index + 1),
						title: t('action.delete'),
					})),
				h('div', { className: 'uq-inline' },
					h(Checkbox, {
						checked: period.allDay === true,
						label: t('label.allDay'),
						onChange: function (checked) {
							update({ allDay: checked });
						},
					}),
					period.allDay ? null : h(Input, {
						className: 'uq-input uq-time',
						value: period.start,
						placeholder: '09:00',
						'aria-label': t('th.period') + ' ' + (props.index + 1) + ' ' + t('th.start'),
						onChange: function (event) {
							update({ start: event.target.value });
						},
					}),
					period.allDay ? null : h('span', { className: 'uq-hint' }, '→'),
					period.allDay ? null : h(Input, {
						className: 'uq-input uq-time',
						value: period.end,
						placeholder: '18:00',
						'aria-label': t('th.period') + ' ' + (props.index + 1) + ' ' + t('th.end'),
						onChange: function (event) {
							update({ end: event.target.value });
						},
					})),
				h(RateFields, {
					values: period,
					onChange: function (field, text) {
						update({ [field]: text });
					},
				}),
				props.error === undefined ? null : h('span', { className: 'uq-error' }, props.error));
		}

		/**
		 * The period list of one model, with each row's error message resolved from
		 * the document-wide validation result.
		 * @param props - `{periods, errorFor, onChange, onRemove}` where
		 * `errorFor(index)` returns an error text or `undefined`.
		 * @returns the list element.
		 */
		function PeriodEditor(props) {
			var periods = Array.isArray(props.periods) ? props.periods : [];
			return h('div', { className: 'uq-periods' }, periods.map(function (period, index) {
				return h(PeriodRow, {
					key: period.id,
					period: period,
					index: index,
					invalid: props.errorFor(index) !== undefined,
					error: props.errorFor(index),
					onChange: function (next) {
						props.onChange(index, next);
					},
					onRemove: function () {
						props.onRemove(index);
					},
				});
			}));
		}

		/**
		 * Week coverage grid for one draft entry: which period prices which hour.
		 * @param props - `{periods}`.
		 * @returns the grid element.
		 */
		function WeekGrid(props) {
			var periods = Array.isArray(props.periods) ? props.periods : [];
			var rows = WEEK_ORDER.map(function (weekday) {
				var cells = [];
				for (var hour = 0; hour < 24; hour += 1) {
					var found = -1;
					for (var index = 0; index < periods.length; index += 1) {
						if (periodCovers(periods[index], weekday, hour)) {
							found = index;
							break;
						}
					}
					var label = (periods[found] === undefined ? '' : (periods[found].label || t('th.period') + ' ' + (found + 1))) + ' '
						+ t('day.' + DAY_KEYS[weekday]) + ' ' + String(hour).padStart(2, '0') + ':00';
					cells.push(h(React.Fragment, { key: hour },
						tipped(h('div', {
							className: 'uq-cell',
							style: { background: found === -1 ? undefined : SERIES[found % SERIES.length], opacity: found === -1 ? 0.5 : 1 },
							// Reachable without a mouse: the coverage grid is the only
							// place a period's hours are spelled out.
							tabIndex: 0,
							role: 'img',
							'aria-label': (found === -1 ? t('label.uncovered') : label) + ' · ' + (found === -1 ? t('label.noCharge') : periodRangeText(periods[found])),
						}), label)));
				}
				return h(React.Fragment, { key: weekday },
					h('div', { className: 'uq-weekDay' }, t('day.' + DAY_KEYS[weekday])),
					cells);
			});
			var ticks = [0, 1, 2, 3, 4, 5, 6, 7].map(function (step) {
				var hour = step * 3;
				return h('div', { key: 't' + hour, className: 'uq-weekHead', style: { gridColumn: String(hour + 2) + ' / span 3' } }, String(hour).padStart(2, '0'));
			});
			return h('div', null,
				h('div', { className: 'uq-week', role: 'group', 'aria-label': t('label.preview') },
					h('div', null),
					ticks,
					rows),
				h('div', { className: 'uq-weekLegend' },
					periods.map(function (period, index) {
						return h('span', { key: period.id || 'legend' + index, className: 'uq-legendItem' },
							h('span', { className: 'uq-legendSwatch', style: { background: SERIES[index % SERIES.length] } }),
							h('span', { className: 'uq-overflow' },
								(period.label || t('th.period') + ' ' + (index + 1)) + ' · ' + periodRangeText(period)));
					}),
					h('span', { className: 'uq-legendItem' },
						h('span', { className: 'uq-legendSwatch uq-legendSwatchOff' }),
						h('span', null, t('label.uncovered') + ' · ' + t('label.noCharge')))));
		}

		/**
		 * The price draft: a detached editable copy of the document plus the edits
		 * the editor is allowed to make.
		 *
		 * It is a hook rather than page state so the editing rules — clone on a new
		 * document, replace one entry immutably, switch a pricing template, apply
		 * one entry to every model — are one testable unit instead of twelve inline
		 * closures inside a 560-line component.
		 * @param doc - the stored price document.
		 * @returns the draft state and its operations.
		 */
		function usePriceDraft(doc) {
			var savedDraft = React.useMemo(function () {
				return cloneDraft(doc);
			}, [doc]);
			var draftState = React.useState(savedDraft);
			var draft = draftState[0];
			var setDraft = draftState[1];
			React.useEffect(function () {
				setDraft(savedDraft);
			}, [savedDraft]);
			var dirty = draft !== null && savedDraft !== null && JSON.stringify(draft) !== JSON.stringify(savedDraft);
			var validation = draft === null ? { ok: true } : validateDraft(draft);

			/** @param key - route key. @returns the draft entry, or `undefined`. */
			function entryFor(key) {
				if (draft === null || draft === undefined || draft.models === null || draft.models === undefined) return undefined;
				return draft.models[key];
			}

			/**
			 * Replace one model entry in the draft.
			 * @param key - route key.
			 * @param entry - the next entry.
			 */
			function setEntry(key, entry) {
				if (draft === null) return;
				var models = {};
				for (var existing in draft.models) {
					if (Object.prototype.hasOwnProperty.call(draft.models, existing)) models[existing] = draft.models[existing];
				}
				models[key] = entry;
				setDraft({ version: draft.version, currency: draft.currency, unit: draft.unit, models: models });
			}

			/**
			 * Replace the whole model map — the bulk edits (apply to all, clear one).
			 * @param models - the next map.
			 */
			function replaceModels(models) {
				if (draft === null) return;
				setDraft({ version: draft.version, currency: draft.currency, unit: draft.unit, models: models });
			}

			/**
			 * Drop one model from the draft.
			 * @param key - route key.
			 */
			function removeModel(key) {
				if (draft === null) return;
				var models = {};
				for (var existing in draft.models) {
					if (!Object.prototype.hasOwnProperty.call(draft.models, existing)) continue;
					if (existing === key) continue;
					models[existing] = draft.models[existing];
				}
				replaceModels(models);
			}

			/**
			 * Read one entry, creating an empty one in the draft when absent.
			 * @param key - route key.
			 * @returns the entry.
			 */
			function ensureEntry(key) {
				var current = entryFor(key);
				if (current !== undefined) return current;
				var created = cloneEntry(null);
				setEntry(key, created);
				return created;
			}

			/**
			 * Patch fields of one entry.
			 * @param key - route key.
			 * @param patch - fields to replace.
			 */
			function updateEntry(key, patch) {
				var current = entryFor(key) || cloneEntry(null);
				var next = { default: current.default, periods: current.periods };
				for (var field in patch) {
					if (Object.prototype.hasOwnProperty.call(patch, field)) next[field] = patch[field];
				}
				setEntry(key, next);
			}

			/**
			 * Rebuild the draft from the saved document.
			 */
			function reset() {
				setDraft(savedDraft);
			}

			/**
			 * Declare the document's currency; rates keep their numbers.
			 * @param code - `CNY` or `USD`.
			 */
			function setCurrency(code) {
				if (draft === null) return;
				var next = normalizeCurrency(code);
				if (next === '' || next === draft.currency) return;
				setDraft({ version: draft.version, currency: next, unit: draft.unit, models: draft.models });
			}

			return {
				draft: draft,
				savedDraft: savedDraft,
				dirty: dirty,
				validation: validation,
				entryFor: entryFor,
				setEntry: setEntry,
				ensureEntry: ensureEntry,
				updateEntry: updateEntry,
				replaceModels: replaceModels,
				removeModel: removeModel,
				reset: reset,
				setCurrency: setCurrency,
			};
		}

		/**
		 * The model list on the left of the price page: every model the corpus
		 * reported, every model the document prices, and every model the draft
		 * added — one row each, most-used first.
		 * @param props - `{items, activeKey, pricedOf, onSelect, footer, note}`.
		 * @returns the card element.
		 */
		function PriceModelList(props) {
			var items = Array.isArray(props.items) ? props.items : [];
			var rows = items.map(function (item) {
				var active = item.key === props.activeKey;
				var usageText = item.total > 0 ? fmtTokens(item.total) : t('label.noUsageForModel');
				var label = modelLabelOf(item.provider, item.model);
				return h('li', { key: item.key },
					h(Button, {
						variant: 'ghost',
						size: 'sm',
						className: 'uq-sideRow',
						'data-active': active ? '1' : undefined,
						'aria-current': active ? 'true' : undefined,
						onClick: function () {
							props.onSelect(item.key);
						},
					},
						h('span', { className: 'uq-sideRowName' },
							// `ongoing` is the host's spinning ring, not a settled state:
							// a priced model is `done`, an unpriced one still warns.
							h(StateDot, { state: props.pricedOf(item.key) ? 'done' : 'warning' }),
							tipped(h('span', { className: 'uq-sideRowModel' }, label), modelHintOf(item.provider, item.model))),
						h('span', { className: 'uq-sideRowMeta' }, item.provider + ' · ' + usageText)));
			});
			var body = items.length === 0
				? h(Empty, { text: t('empty.models') })
				: h('div', { className: 'uq-sideList' }, h('ul', { className: 'uq-plainList' }, rows));
			return h('div', { className: 'uq-card' },
				h('div', { className: 'uq-cardHead' },
					h('h3', { className: 'uq-cardTitle' }, t('col.model')),
					h('span', { className: 'uq-cardAside' }, String(items.length))),
				h('p', { className: 'uq-cardNote' }, props.note === undefined ? t('desc.models') : props.note),
				body,
				props.footer);
		}

		/**
		 * The price page: model list plus the schedule editor.
		 * @param props - slot props plus `openPanel`.
		 * @returns the page element.
		 */
		function PricesPage(props) {
			var snapshot = React.useSyncExternalStore(snapsSubscribe, snapsSnapshot);
			var doc = React.useSyncExternalStore(pricesSubscribe, pricesSnapshot);
			var prices = React.useSyncExternalStore(pricesSubscribe, pricesRecord);
			// The model this page opens on survives leaving the page.
			var storedModel = pricesModelStored();
			var selectedState = React.useState(storedModel === '' ? null : storedModel);
			var selected = selectedState[0];
			var setSelected = selectedState[1];
			// Deleting a row is a draft edit, never a corpus edit: the saved document
			// still names the model until the next save, so this visit keeps the row
			// away instead of asking the file again on every render.
			var hiddenState = React.useState([]);
			var hidden = hiddenState[0];
			var setHidden = hiddenState[1];
			// A delete that would throw a price away asks once; one that throws only an
			// empty draft row does not.
			var confirmState = React.useState(null);
			var confirmKey = confirmState[0];
			var setConfirmKey = confirmState[1];
			/** Select a model, and remember it for the next visit. */
			var chooseModel = function (key) {
				setSelected(key);
				pricesModelSave(key);
				// A pending confirmation belongs to the model it was asked about.
				setConfirmKey(null);
			};
			/**
			 * Add or drop one route in this visit's hide list.
			 * @param key - route key.
			 * @param hide - `true` to leave it out of the list, `false` to bring it back.
			 */
			var markHidden = function (key, hide) {
				var present = hidden.indexOf(key) !== -1;
				if (present === hide) return;
				var next = hidden.filter(function (item) {
					return item !== key;
				});
				if (hide) next.push(key);
				setHidden(next);
			};
			/** Drop the draft entry and keep the row out of the list. */
			var removeFromList = function (key) {
				if (key === null) return;
				draftActions.removeModel(key);
				markHidden(key, true);
			};
			/**
			 * Whether deleting this route would throw a price away — the only case that
			 * is worth a confirmation.
			 * @param key - route key.
			 * @returns whether a price, saved or drafted, would go with it.
			 */
			var wouldDropPrice = function (key) {
				var drafted = draft !== null && draft !== undefined && draft.models !== null && draft.models !== undefined ? draft.models[key] : undefined;
				var saved = doc !== null && doc !== undefined && doc.models !== null && doc.models !== undefined ? doc.models[key] : undefined;
				return shouldConfirmRemove(drafted, saved);
			};
			/**
			 * The editor's delete: immediate when nothing but an empty row would go.
			 * @param key - route key.
			 */
			var requestRemove = function (key) {
				if (key === null) return;
				if (!wouldDropPrice(key)) {
					removeFromList(key);
					return;
				}
				setConfirmKey(key);
			};
			/** The confirmation: delete the row the prompt was asked about. */
			var confirmRemove = function () {
				if (confirmKey === null) return;
				removeFromList(confirmKey);
				setConfirmKey(null);
			};
			var statusState = React.useState(null);
			var status = statusState[0];
			var setStatus = statusState[1];
			var addOpenState = React.useState(false);
			var addOpen = addOpenState[0];
			var setAddOpen = addOpenState[1];
			var addProviderState = React.useState('');
			var addProvider = addProviderState[0];
			var setAddProvider = addProviderState[1];
			var addRouteState = React.useState('');
			var addRoute = addRouteState[0];
			var setAddRoute = addRouteState[1];
			var catalogView = React.useSyncExternalStore(catalogSubscribe, catalogSnapshot);
			var settingsView = React.useSyncExternalStore(settingsSubscribe, settingsSnapshot);
			var menuState = React.useState(false);
			var menuOpen = menuState[0];
			var setMenuOpen = menuState[1];
			var draftActions = usePriceDraft(doc);
			var draft = draftActions.draft;
			React.useEffect(function () {
				void loadSnapshot(false);
				// A failed read must be retried: a draft built from the local cache
				// would otherwise overwrite the real file on the next save.
				if (pricesRecord().loaded !== true
					&& pricesRecord().status !== 'loading' && pricesRecord().status !== 'saving') void loadPrices();
				if (catalogRecord().value === null && catalogRecord().loading !== true) void loadModels(false);
			}, []);
			var modelList = React.useMemo(function () {
				var list = [];
				var seen = {};
				var usage = snapshot !== null && Array.isArray(snapshot.models) ? snapshot.models : [];
				usage.forEach(function (model) {
					seen[model.key] = true;
					list.push({ key: model.key, provider: model.provider, model: model.model, total: model.total });
				});
				var priced = doc !== null && doc !== undefined && doc.models !== null && typeof doc.models === 'object' ? doc.models : {};
				Object.keys(priced).forEach(function (key) {
					if (seen[key] === true) return;
					seen[key] = true;
					var parts = key.split('\u0000');
					list.push({ key: key, provider: parts[0] || '', model: parts[1] || key, total: 0 });
				});
				var extra = draft !== null && draft !== undefined && draft.models !== null ? draft.models : {};
				Object.keys(extra).forEach(function (key) {
					if (seen[key] === true) return;
					seen[key] = true;
					var parts = key.split('\u0000');
					list.push({ key: key, provider: parts[0] || '', model: parts[1] || key, total: 0 });
				});
				list.sort(function (left, right) {
					return (right.total || 0) - (left.total || 0) || left.model.localeCompare(right.model);
				});
				return list.filter(function (item) {
					return hidden.indexOf(item.key) === -1;
				});
			}, [snapshot, doc, draft, hidden]);
			var activeKey = selected;
			// A remembered model that has left the corpus falls back to the first row
			// instead of opening an empty editor.
			var knownSelection = activeKey !== null && modelList.some(function (item) {
				return item.key === activeKey;
			});
			if (!knownSelection) activeKey = modelList.length > 0 ? modelList[0].key : null;
			var activeEntry = draft !== null && draft !== undefined && draft.models !== null ? draft.models[activeKey] : undefined;
			var savedEntry = doc !== null && doc !== undefined && doc.models !== null ? doc.models[activeKey] : undefined;
			var validation = draftActions.validation;
			var pricedOf = function (key) {
				var entry = draft !== null && draft !== undefined && draft.models !== null ? draft.models[key] : undefined;
				return draftEntryHasPrice(entry);
			};
			// The draft and the saved document each get their own estimate from the
			// same pure path as the usage tables: sessions without hour bands (or
			// whose bands were truncated) fall back to the first priced period.
			var draftEstimate = activeEntry === undefined ? null : estimateModel(snapshot, activeKey, activeEntry);
			var savedEstimate = estimateModel(snapshot, activeKey, savedEntry);
			var addPeriod = function () {
				var current = draftActions.ensureEntry(activeKey);
				var periods = Array.isArray(current.periods) ? current.periods.slice() : [];
				periods.push({
					id: 'p' + (periods.length + 1) + '-' + Date.now().toString(36).slice(-4),
					label: '',
					days: [],
					allDay: false,
					start: '09:00',
					end: '18:00',
					input: '',
					output: '',
					cacheRead: '',
				});
				draftActions.updateEntry(activeKey, { periods: periods });
			};
			var removePeriod = function (index) {
				var current = draftActions.ensureEntry(activeKey);
				var periods = current.periods.slice();
				periods.splice(index, 1);
				draftActions.updateEntry(activeKey, { periods: periods });
			};
			var changePeriod = function (index, next) {
				var current = draftActions.ensureEntry(activeKey);
				var periods = current.periods.slice();
				periods[index] = next;
				draftActions.updateEntry(activeKey, { periods: periods });
			};
			/**
			 * Switch the price shape of the selected model. A template replaces the
			 * period list in place — the editor below is the whole form, nothing is
			 * opened — and the current rate is carried into every new period so a
			 * switch never silently drops the numbers already typed.
			 * @param kind - `'allday'`, `'peak'`, `'weekday'`, or `'custom'`.
			 */
			var setMode = function (kind) {
				// `custom` is not a template: it names the shape the user already
				// has, so picking it must not rebuild the periods.
				if (kind === 'custom') return;
				var current = draftActions.ensureEntry(activeKey);
				// Re-clicking the active mode must not rebuild the periods: that
				// would overwrite the per-period rates the user just typed.
				if (modeOf(current.periods) === kind) return;
				var periods = Array.isArray(current.periods) ? current.periods : [];
				var seed = periods.length > 0 ? periods[0] : null;
				if (kind === 'weekday') {
					draftActions.updateEntry(activeKey, {
						periods: [
							draftPeriod('weekday', t('label.weekdays'), [1, 2, 3, 4, 5], true, '00:00', '24:00', seed),
							draftPeriod('weekend', t('label.weekend'), [0, 6], true, '00:00', '24:00', seed),
						],
					});
					return;
				}
				if (kind === 'peak') {
					draftActions.updateEntry(activeKey, {
						periods: [
							draftPeriod('peak', t('period.peak'), [1, 2, 3, 4, 5], false, '09:00', '18:00', seed),
							draftPeriod('offpeak', t('period.offpeak'), [], false, '18:00', '09:00', seed),
						],
					});
					return;
				}
				draftActions.updateEntry(activeKey, {
					periods: [draftPeriod('allday', t('label.allDay'), [], true, '00:00', '24:00', seed)],
				});
			};
			var copyToAll = function () {
				if (draft === null || activeEntry === undefined) return;
				var template = {
					default: {
						input: activeEntry.default.input,
						output: activeEntry.default.output,
						cacheRead: activeEntry.default.cacheRead,
					},
					periods: activeEntry.periods.map(function (period) {
						var copy = {};
						for (var field in period) {
							if (Object.prototype.hasOwnProperty.call(period, field)) copy[field] = period[field];
						}
						copy.days = Array.isArray(period.days) ? period.days.slice() : [];
						return copy;
					}),
				};
				var keys = {};
				modelList.forEach(function (item) {
					keys[item.key] = true;
				});
				var existing = draft.models === null || draft.models === undefined ? {} : draft.models;
				Object.keys(existing).forEach(function (key) {
					keys[key] = true;
				});
				var models = {};
				Object.keys(keys).forEach(function (key) {
					if (key === activeKey && existing[key] !== undefined) {
						models[key] = existing[key];
						return;
					}
					models[key] = {
						default: { input: template.default.input, output: template.default.output, cacheRead: template.default.cacheRead },
						periods: template.periods.map(function (period) {
							return Object.assign({}, period);
						}),
					};
				});
				draftActions.replaceModels(models);
			};
			var save = async function () {
				if (draft === null) return;
				var record = pricesRecord();
				if (record.status === 'saving') return;
				if (record.loaded !== true) {
					setStatus({ tone: 'error', text: t('tip.saveBlocked') });
					return;
				}
				var check = validateDraft(draft);
				if (check.ok !== true) {
					setStatus({ tone: 'error', text: t(check.error) });
					return;
				}
				setStatus({ tone: 'pending', text: t('label.estimating') });
				var result = await savePrices(draftPayload(draft));
				if (result.ok === true) {
					setStatus({ tone: 'ok', text: t('label.savedAt') });
					void loadSnapshot(true);
				} else {
					setStatus({
						tone: 'error',
						text: result.error === 'prices-unreadable'
							? t('error.pricesUnreadable')
							: t('error.save') + (result.error === undefined || result.error === 'error.save' ? '' : ' · ' + String(result.error)),
					});
				}
			};
			var commitAddModel = function () {
				var provider = addProvider.trim();
				var route = addRoute.trim();
				if (provider === '' || route === '') return;
				var key = routeKeyOf(provider, route);
				if (draftActions.entryFor(key) === undefined) draftActions.setEntry(key, cloneEntry(null));
				markHidden(key, false);
				chooseModel(key);
				setAddOpen(false);
				setAddProvider('');
				setAddRoute('');
				setStatus({ tone: 'ok', text: provider + ' / ' + route });
			};
			var registeredModels = catalogView.value !== null && catalogView.value !== undefined && Array.isArray(catalogView.value.models)
				? catalogView.value.models
				: [];
			var menuItems = [{ type: 'label', id: 'uq-models-head', text: t('label.registered') }];
			if (catalogView.loading === true && registeredModels.length === 0) {
				menuItems.push({ type: 'label', id: 'uq-models-loading', text: t('label.modelsLoading') });
			} else if (registeredModels.length === 0) {
				menuItems.push({
					type: 'label',
					id: 'uq-models-empty',
					text: catalogView.error === null ? t('label.modelsEmpty') : t('error.models'),
				});
			}
			registeredModels.forEach(function (item) {
				var providerLabel = typeof item.providerName === 'string' && item.providerName !== '' ? item.providerName : item.provider;
				var modelLabel = typeof item.label === 'string' && item.label !== '' ? item.label : item.model;
				menuItems.push({
					id: routeKeyOf(item.provider, item.model),
					// The picker names models the way the composer does; the route a
					// price entry is keyed by stays visible in the row's hint.
					label: modelLabel + ' — ' + providerLabel,
				});
			});
			menuItems.push({ type: 'separator', id: 'uq-models-sep' });
			menuItems.push({ id: '__manual__', label: t('action.manualModel') });
			var handleMenuSelect = function (id) {
				setMenuOpen(false);
				if (id === '__manual__') {
					setAddOpen(true);
					return;
				}
				if (draftActions.entryFor(id) === undefined) draftActions.setEntry(id, cloneEntry(null));
				// A route picked on purpose comes back even if it was removed earlier.
				markHidden(id, false);
				chooseModel(id);
			};
			// The host Menu renders its trigger as the first child of its root span
			// (`anchor` is a React element, not a DOM node), so the button lives here.
			var menuTrigger = h(Button, {
				variant: 'outline',
				size: 'sm',
				icon: iconAt(IconPlus, 12),
				onClick: function () {
					if (catalogRecord().value === null && catalogRecord().loading !== true) void loadModels(false);
					setMenuOpen(!menuOpen);
				},
			}, t('action.chooseModel'));
			var menuFallback = h(Button, {
				variant: 'outline',
				size: 'sm',
				icon: iconAt(IconPlus, 12),
				onClick: function () {
					setAddOpen(true);
				},
			}, t('action.manualModel'));
			var menuNode = Menu === null
				? menuFallback
				: h(Boundary, { fallback: menuFallback }, h(Menu, {
					open: menuOpen,
					anchor: menuTrigger,
					items: menuItems,
					selectedId: activeKey,
					align: 'start',
					portal: true,
					onSelect: handleMenuSelect,
					onClose: function () {
						setMenuOpen(false);
					},
				}));
			var scopeControl = h(Tabs, {
				id: 'uq-scope',
				label: t('label.scope'),
				value: settingsView.scope === 'total' ? 'total' : 'session',
				items: [
					{ value: 'session', label: t('scope.session') },
					{ value: 'total', label: t('scope.total') },
				],
				onChange: function (next) {
					setScope(next);
				},
			});
			var currencyControl = h(Tabs, {
				id: 'uq-currency',
				label: t('label.currencyCode'),
				value: draft === null ? DEFAULT_CURRENCY : codeOf(draft),
				items: SUPPORTED_CURRENCIES.map(function (code) {
					return { value: code, label: currencySymbol(code) + ' ' + code };
				}),
				onChange: function (next) {
					draftActions.setCurrency(next);
				},
			});
			var settingsCard = h('section', { className: 'uq-card' },
				h('div', { className: 'uq-cardHead' },
					h('h3', { className: 'uq-cardTitle' }, t('label.scope')),
					h('span', { className: 'uq-cardAside' }, t('label.showing') + ' ' + (settingsView.scope === 'total' ? t('scope.total') : t('scope.session')))),
				h('div', { className: 'uq-split' },
					h(Boundary, { fallback: null }, scopeControl),
					h('span', { className: 'uq-note uq-grow' }, t('note.scope'))),
				h('div', { className: 'uq-split' },
					h('span', { className: 'uq-fieldLabel' }, t('label.currencyCode')),
					h(Boundary, { fallback: null }, currencyControl),
					h('span', { className: 'uq-note uq-grow' }, t('label.currency'))));
			// The save button stays inert until a document has really been read and
			// while a save or reload is in flight: a cached draft must never replace
			// the file, and a double click must not send two bodies.
			var canSave = canSavePrices(prices, draftActions.dirty);
			var saveButton = h(Button, {
				variant: 'primary',
				size: 'sm',
				icon: iconAt(IconCheck, 13),
				disabled: canSave !== true,
				onClick: function () {
					void save();
				},
			}, t('action.save'));
			var header = h('header', { className: 'uq-head' },
				h('div', { className: 'uq-headMain' },
					h('h2', { className: 'uq-title' }, t('title.settings')),
					h('p', { className: 'uq-sub' }, t('desc.periods') + zoneNote(priceZone(snapshot)))),
				h('div', { className: 'uq-headActions' },
					h(Button, {
						variant: 'outline',
						size: 'sm',
						icon: iconAt(IconChevronLeft, 13),
						onClick: function () {
							if (typeof props.openPanel === 'function') props.openPanel('usage-quota');
						},
					}, t('action.back')),
					prices.loaded !== true
						? tipped(saveButton, t('tip.saveBlocked'))
						: prices.status === 'saving' ? tipped(saveButton, t('label.saving')) : saveButton,
					h(Button, {
						variant: 'outline',
						size: 'sm',
						disabled: draftActions.dirty !== true,
						onClick: function () {
							draftActions.reset();
							setStatus(null);
						},
					}, t('action.reset'))));
			// A save or reset result is an event, not a page state: the host's Toast
			// carries it and dismisses itself. A failed price read is page state and
			// stays inline, where it can be read again.
			var banner = null;
			if (pricesRecord().error !== null) {
				var priceFile = pricesRecord().file;
				banner = h('div', { className: 'uq-error' },
					t(pricesRecord().error)
					+ (priceFile === null || priceFile === undefined ? '' : ' · ' + priceFile)
					// A read failure is also why saving stays disabled; say it here,
					// because a disabled button cannot be hovered for its tooltip.
					+ (prices.loaded === true ? '' : ' · ' + t('tip.saveBlocked')),
					prices.loaded === true ? null : h(Button, {
						variant: 'outline',
						size: 'sm',
						onClick: function () {
							void loadPrices();
						},
					}, t('action.refresh')));
			}
			var notice = null;
			if (status !== null && Toast !== null) {
				notice = h(Toast, {
					text: status.text,
					tone: status.tone === 'ok' ? 'success' : undefined,
					icon: status.tone === 'error' ? iconAt(IconWarning, 16) : undefined,
					holdMs: status.tone === 'error' ? 6000 : 3000,
					onDone: function () {
						setStatus(null);
					},
				});
			} else if (status !== null) {
				banner = h('div', { className: status.tone === 'error' ? 'uq-error' : 'uq-hint' }, status.text);
			}
			var manualLabels = manualModelLabels();
			var addControls = h('div', { className: 'uq-inline', style: { marginTop: '8px' } },
				addOpen
					? h(React.Fragment, null,
						h(Input, {
							className: 'uq-input uq-num',
							value: addProvider,
							placeholder: manualLabels.provider,
							'aria-label': manualLabels.provider,
							onChange: function (event) {
								setAddProvider(event.target.value);
							},
						}),
						h(Input, {
							className: 'uq-input uq-num',
							value: addRoute,
							placeholder: manualLabels.model,
							'aria-label': manualLabels.model,
							onChange: function (event) {
								setAddRoute(event.target.value);
							},
						}),
						h(Button, { variant: 'primary', size: 'sm', onClick: commitAddModel }, t('action.addModel')),
						h(Button, {
							variant: 'ghost',
							size: 'sm',
							onClick: function () {
								setAddOpen(false);
								setAddProvider('');
								setAddRoute('');
							},
						}, t('action.close')))
					: menuNode);
			var left = h(PriceModelList, {
				items: modelList,
				activeKey: activeKey,
				pricedOf: pricedOf,
				onSelect: chooseModel,
				// A provider that answered with no models makes the picker
				// incomplete; saying so is the only use of the catalog's flag.
				note: t('desc.models') + (catalogView.value !== null && catalogView.value !== undefined
					&& catalogView.value.partial === true ? ' · ' + t('label.modelsPartial') : ''),
				footer: addControls,
			});
			var editor;
			if (activeKey === null) editor = h('div', { className: 'uq-card' }, h(Empty, { text: t('empty.selection') }));
			else {
				var entry = activeEntry === undefined ? cloneEntry(null) : activeEntry;
				var entryMode = modeOf(entry.periods);
				// The editor is titled by display name; the route a price entry is
				// keyed by stays one hover away.
				var activeParts = activeKey.split('\u0000');
				var activeProvider = activeParts[0] || '';
				var activeModel = activeParts[1] || activeKey;
				// A hand-edited set matches no template, and the host strip paints its
				// active pill outside the group when it is handed an unknown value, so
				// that state gets a tab of its own.
				var modeValue = entryMode === null ? 'custom' : entryMode;
				var modeItems = [
					{ value: 'allday', label: t('help.allday') },
					{ value: 'peak', label: t('help.peak') },
					{ value: 'weekday', label: t('help.weekday') },
				];
				if (modeValue === 'custom') modeItems.push({ value: 'custom', label: t('help.custom') });
				// All-day pricing needs no schedule fields: one rate row bound to the
				// single all-day period.
				var allDayRates = entryMode === 'allday'
					? h(RateFields, {
						values: entry.periods[0],
						className: 'uq-num',
						onChange: function (field, text) {
							var next = {};
							for (var periodField in entry.periods[0]) {
								if (Object.prototype.hasOwnProperty.call(entry.periods[0], periodField)) {
									next[periodField] = entry.periods[0][periodField];
								}
							}
							next[field] = text;
							changePeriod(0, next);
						},
					})
					: null;
				var errorFor = function (index) {
					if (validation.ok !== false || validation.key !== activeKey) return undefined;
					if (validation.index === index) return t(validation.error);
					return undefined;
				};
				editor = h('div', { className: 'uq-card' },
					h('div', { className: 'uq-cardHead' },
						tipped(h('h3', { className: 'uq-cardTitle' }, modelLabelOf(activeProvider, activeModel)), modelHintOf(activeProvider, activeModel)),
						h('span', { className: 'uq-cardAside' }, t('label.currency'))),
					h('div', { className: 'uq-form' },
						h('div', { className: 'uq-field' },
							h('div', { className: 'uq-toolbar' },
								h('div', { className: 'uq-toolbarMain' },
									h(Tabs, {
										id: 'uq-mode',
										label: t('label.priceShape'),
										items: modeItems,
										value: modeValue,
										onChange: function (next) {
											setMode(next);
										},
									})),
								// All-day pricing is a single band: a second window can only
								// overlap it, so the button exists only where there is a
								// period list to extend.
								entryMode === 'allday' ? null : h(Button, {
									className: 'uq-toolbarEnd',
									variant: 'outline',
									size: 'sm',
									icon: iconAt(IconPlus, 12),
									onClick: addPeriod,
								}, t('action.addPeriod'))),
							entry.periods.length === 0
								? h('p', { className: 'uq-hint' }, t('desc.periods'))
								: entryMode === 'allday'
									? allDayRates
									: h(PeriodEditor, {
										periods: entry.periods,
										errorFor: errorFor,
										onChange: changePeriod,
										onRemove: removePeriod,
									})),
						entry.periods.length === 0 || entryMode === 'allday' ? null : h('div', { className: 'uq-field' },
							h('span', { className: 'uq-fieldLabel' }, t('label.preview')),
							h(WeekGrid, { periods: entry.periods })),
						h('div', { className: 'uq-split' },
							h('span', { className: 'uq-hint' }, t('label.estimate') + ': ' + (draftEstimate === null ? '—' : fmtMoney(draftEstimate.value))),
							h('span', { className: 'uq-hint' }, t('label.savedEstimate') + ': ' + (savedEstimate === null ? '—' : fmtMoney(savedEstimate.value)))),
						h('div', { className: 'uq-split' },
							h(Button, { variant: 'outline', size: 'sm', onClick: copyToAll }, t('action.applyAll')),
							h(Button, {
								variant: 'ghost',
								size: 'sm',
								icon: iconAt(IconTrash, 12),
								onClick: function () {
									draftActions.removeModel(activeKey);
								},
							}, t('action.clearModel')),
							// No icon: the trash above already means "drop the price", and
							// this one takes the row away too. Only a row that carries a
							// price asks before it goes.
							confirmKey === activeKey
								? h(React.Fragment, null,
									tipped(h(Button, {
										variant: 'outline',
										size: 'sm',
										className: 'uq-danger',
										onClick: confirmRemove,
									}, t('action.delete')), t('tip.removeConfirm')),
									h(Button, {
										variant: 'ghost',
										size: 'sm',
										onClick: function () {
											setConfirmKey(null);
										},
									}, t('action.cancel')))
								: tipped(h(Button, {
									variant: 'ghost',
									size: 'sm',
									className: 'uq-danger',
									onClick: function () {
										requestRemove(activeKey);
									},
								}, t('action.removeModel')), t('tip.removeModel')),
							h('span', { className: 'uq-grow' }),
							h('span', { className: 'uq-hint' }, draftActions.dirty ? t('label.draftDirty') : t('label.draftClean')))));
			}
			return h('div', { className: 'uq-page' },
				h('div', { className: 'uq-wrap' },
					header,
					notice,
					banner,
					settingsCard,
					h('div', { className: 'uq-grid2' }, left, editor)));
		}

		/**
		 * The host's pricing day basis for the price page: the price document
		 * declares no time zone of its own, so the schedule is read against the
		 * host's own clock and the page says which one that is.
		 * @param snapshot - corpus snapshot.
		 * @returns the zone descriptor, or `null`.
		 */
		function priceZone(snapshot) {
			return snapshot === null || snapshot === undefined || snapshot.timezone === undefined ? null : snapshot.timezone;
		}
		//#endregion
		//#region plugin
		return {
			inject: ['slots', 'locale'],
			/**
			 * Register dictionaries, styles and the three slot entries.
			 * @param ctx - client plugin context.
			 */
			apply(ctx) {
				var locale = ctx.get('locale');
				if (locale !== null && locale !== undefined && typeof locale.register === 'function') {
					try {
						locale.register(NS, { zh: TEXT.zh, en: TEXT.en });
						var bound = typeof locale.bind === 'function' ? locale.bind(NS) : null;
						setHostTranslate(typeof bound === 'function' ? bound : null);
					} catch (error) {
						setHostTranslate(null);
					}
				}
				bootstrapPrices();
				bootstrapScope();
				// The catalog names the models every surface shows; reading it once at
				// start means the sidebar hint already knows the display name and both
				// pages paint labels instead of ids.
				void loadModels(false);
				ctx.effect(installStyles, 'usage-quota: styles');
				var openPanel = function (panelId) {
					try {
						var layout = ctx.get('layout');
						if (layout !== null && layout !== undefined && typeof layout.selectPanel === 'function') layout.selectPanel(panelId);
					} catch (error) {
						// navigation is best effort; the panel stays where it is
					}
				};
				var refresh = function (sessionId) {
					try {
						var sessions = ctx.get('sessions');
						if (sessions !== null && sessions !== undefined && typeof sessions.refreshProjections === 'function') {
							void sessions.refreshProjections(sessionId);
						}
					} catch (error) {
						// a failed nudge only delays the next natural push
					}
				};
				/**
				 * Resolve the open session's model where the composer reads it.
				 *
				 * The session's durable `modelSelection` projection folds committed
				 * events only — `model/selection` when a model is picked, and
				 * `request/header` when a request is actually sent. A brand new
				 * session has neither, so its model is not in the log at all: it is
				 * the per-session model directory's `current`, which the model seat
				 * shows and which resolves to `recorded selection ?? deployment
				 * default`. Reading that same directory is what keeps the sidebar row
				 * and the seat on one number instead of inventing a second rule for
				 * the default model.
				 * @param sessionId - the open session, or `null` before one exists.
				 * @returns `{subscribe, snapshot, load}`, or `null` where the
				 * directory cannot answer (no model-selection plugin, an addressed
				 * subagent, or a session without a client scope yet) — the caller
				 * then stays on the projection.
				 */
				var routeSourceOf = function (sessionId) {
					if (typeof sessionId !== 'string' || sessionId === '') return null;
					try {
						var directories = ctx.get('modelDirectories');
						if (directories === null || directories === undefined || typeof directories.directoryFor !== 'function') return null;
						var directory = directories.directoryFor(sessionId);
						if (directory === null || directory === undefined) return null;
						var store = directory.store;
						if (store === null || store === undefined || typeof store.subscribe !== 'function' || typeof store.getSnapshot !== 'function') return null;
						return {
							subscribe: function (listener) {
								return store.subscribe(listener);
							},
							snapshot: function () {
								var state = store.getSnapshot();
								return state === null || state === undefined ? null : state.current;
							},
							load: function () {
								if (typeof directory.load !== 'function') return;
								void directory.load().catch(function () {
									// a catalog that never answers leaves the row on the projection
								});
							},
						};
					} catch (error) {
						// an unknown binding only costs the default-model fallback
						return null;
					}
				};
				var props = { openPanel: openPanel, refresh: refresh, routeSourceOf: routeSourceOf, t: t };
				ctx.slots.inject('sidebar.footer.action', function () {
					return ctx.slots.register({
						name: 'sidebar.footer.action',
						id: 'usage-quota',
						order: 26,
					}, function SidebarSlot(slotProps) {
						return h(Boundary, { fallback: h(SidebarFallback, props) }, h(SidebarAction, Object.assign({}, slotProps, props)));
					});
				});
				ctx.slots.inject('conversation.input.dock', function () {
					return ctx.slots.register({
						name: 'conversation.input.dock',
						id: 'usage-quota-tracker',
						order: 90,
					}, function TrackerSlot(slotProps) {
						return h(Boundary, { fallback: null }, h(Tracker, Object.assign({}, slotProps, props)));
					});
				});
				ctx.slots.inject('main', function () {
					var usage = ctx.slots.register({ name: 'main', key: 'usage-quota' }, function UsageSlot(slotProps) {
						return h(Boundary, { fallback: null }, h(UsagePage, Object.assign({}, slotProps, props)));
					});
					var pricesPage = ctx.slots.register({ name: 'main', key: 'usage-quota-prices' }, function PricesSlot(slotProps) {
						return h(Boundary, { fallback: null }, h(PricesPage, Object.assign({}, slotProps, props)));
					});
					return function () {
						try {
							usage();
						} catch (error) {
							// already released
						}
						try {
							pricesPage();
						} catch (error) {
							// already released
						}
					};
				});
			},
		};
		//#endregion
	},
});
