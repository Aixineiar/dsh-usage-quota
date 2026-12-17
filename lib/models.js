/**
 * Registered-model catalog for the price page.
 *
 * The price page must offer the models DSH already knows instead of asking the
 * user to type a provider and a model id by hand. `llm.listProviders()` names
 * the mounted adapter routes and `llm.listModels()` lists what each adapter
 * advertises; both are read here, cached, and bounded, because an adapter is
 * allowed to answer asynchronously (some interrogate an endpoint).
 *
 * @module dsh-usage-quota/models
 */

/** Reuse window for one catalog read. */
const MEMO_TTL_MS = 300_000;

/** Per-provider ceiling; a slow adapter must not hold the route open. */
const PER_PROVIDER_TIMEOUT_MS = 3_000;

/** @param value - any localized text. @returns a plain string or `undefined`. */
function textOf(value) {
	if (typeof value === 'string') return value;
	if (value !== null && typeof value === 'object' && typeof value.en === 'string') return value.en;
	return undefined;
}

/**
 * Build the model catalog source.
 * @param ctx - plugin context; `llm` is resolved optionally.
 * @returns `{ read }`.
 */
export function createModelCatalog(ctx) {
	let memo = null;
	let inflight = null;

	/**
	 * List one provider's models, giving up after the per-provider ceiling.
	 * @param llm - the llm service.
	 * @param provider - provider route.
	 * @returns the provider's models, or an empty list.
	 */
	async function modelsOf(llm, provider) {
		let timer;
		try {
			const timeout = new Promise((resolve) => {
				timer = setTimeout(() => resolve(null), PER_PROVIDER_TIMEOUT_MS);
			});
			const listed = await Promise.race([llm.listModels(provider), timeout]);
			return Array.isArray(listed) ? listed : [];
		} catch {
			return [];
		} finally {
			if (timer !== undefined) clearTimeout(timer);
		}
	}

	/**
	 * Read the catalog.
	 * @param options - `{ force }`.
	 * @returns `{ ok, generatedAt, providers, models, partial }` or `{ ok:false, error }`.
	 */
	async function read(options) {
		const force = options?.force === true;
		if (!force && memo !== null && Date.now() - memo.at < MEMO_TTL_MS) return memo.value;
		if (inflight !== null) return inflight;
		const llm = ctx.get('llm');
		if (llm === undefined) return { ok: false, error: 'unavailable' };
		inflight = (async () => {
			let providers = [];
			try {
				providers = typeof llm.listProviders === 'function' ? llm.listProviders() : [];
			} catch {
				providers = [];
			}
			if (!Array.isArray(providers)) providers = [];
			let declared = [];
			try {
				declared = typeof llm.listConfigurableProviders === 'function' ? llm.listConfigurableProviders() : [];
			} catch {
				declared = [];
			}
			const names = {};
			if (Array.isArray(declared)) {
				for (const entry of declared) {
					if (entry === null || typeof entry !== 'object') continue;
					if (typeof entry.provider !== 'string') continue;
					const display = typeof entry.displayName === 'string' ? entry.displayName : entry.provider;
					names[entry.provider] = display;
				}
			}
			const rows = [];
			let partial = false;
			const results = await Promise.all(providers.map(async (provider) => {
				const id = typeof provider?.id === 'string' ? provider.id : '';
				if (id === '') return { id: '', name: '', models: [] };
				const name = typeof provider?.name === 'string' ? provider.name : (names[id] ?? id);
				names[id] = name;
				const models = await modelsOf(llm, id);
				if (models.length === 0) partial = true;
				return { id, name, models };
			}));
			for (const result of results) {
				if (result.id === '') continue;
				if (!Array.isArray(result.models)) continue;
				for (const model of result.models) {
					const modelId = typeof model?.id === 'string' ? model.id : '';
					if (modelId === '') continue;
					const label = typeof model?.name === 'string' && model.name !== '' ? model.name : modelId;
					const badge = textOf(model?.badge?.text);
					rows.push({
						provider: result.id,
						providerName: result.name,
						model: modelId,
						label,
						...(badge === undefined ? {} : { badge }),
					});
				}
			}
			rows.sort((left, right) => {
				if (left.provider !== right.provider) return left.provider < right.provider ? -1 : 1;
				return left.label.localeCompare(right.label);
			});
			const value = {
				ok: true,
				generatedAt: Date.now(),
				providers: results
					.filter((result) => result.id !== '')
					.map((result) => ({ id: result.id, name: result.name })),
				models: rows,
				partial,
			};
			memo = { at: Date.now(), value };
			return value;
		})().finally(() => {
			inflight = null;
		});
		return inflight;
	}

	return { read };
}
