/**
 * Host half of the Tencent agent-memory integration.
 *
 * Responsibilities:
 *  - talk to the Memory Hub (`hubUrl`) with the configured instance id and user key
 *  - cache the team / agent lists so the composer selector can render them
 *  - keep the selected "expert" (team + agent) per session
 *  - recall that expert's memories for each user message and append them to the step
 *
 * The Client half only renders the selector; every Hub call happens here so the user
 * key never reaches the browser.
 */

import { randomUUID } from 'node:crypto';
import { appendFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import z from '@deepseek-ai/schemastery';

/** How long a team / agent list stays cached; the composer selector polls at the same rate. */
const DEFAULT_REFRESH_MS = 10 * 1000;
const LAYERS = ['L3', 'L2', 'L1', 'L0'];
const DEBUG_LOG_LIMIT = 256 * 1024;

/**
 * Configuration schema shown on this plugin's detail page and validated at activation.
 * `userKey` carries `role('secret')` so the GUI redacts it instead of echoing it back.
 */
export const Config = z.object({
	hubUrl: z
		.string()
		.default('')
		.description('Memory Hub 地址，例如 http://memhub.example.com:8125；留空则插件保持空闲'),
	instanceId: z.string().min(1).default('default').description('Memory Hub 实例 id（请求头 X-Tdai-Service-Id）'),
	userKey: z.string().role('secret').default('').description('Memory Hub userkey（请求头 X-Tdai-User-Key）'),
	defaultAgentId: z.string().default('').description('未选择专家时默认使用的 agent id；留空则等用户在面板里选择'),
	injectMemory: z.boolean().default(true).description('每轮对话前召回该专家的记忆并注入上下文'),
	writeMemory: z.boolean().default(false).description('每轮对话结束后把用户消息写回记忆库'),
	topK: z.number().min(1).max(10).step(1).default(4).description('每次召回的记忆条数'),
	timeoutMs: z.number().min(1000).step(500).default(6000).description('单次 Hub 请求超时（毫秒）'),
	refreshMs: z
		.number()
		.min(3000)
		.max(600000)
		.step(1000)
		.default(DEFAULT_REFRESH_MS)
		.description('团队/agent 列表缓存与选择器自动刷新的间隔（毫秒，默认 10 秒）'),
	debug: z.boolean().default(false).description('把召回/写回诊断写入 ~/.dsh/agent-memory-debug.log'),
});

function textOf(value) {
	if (typeof value === 'string') return value;
	if (!Array.isArray(value)) return '';
	return value
		.filter((block) => block && block.type === 'text' && typeof block.text === 'string')
		.map((block) => block.text)
		.join('\n');
}

function lastUserText(messages) {
	let fallback = '';
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (!message || message.role !== 'user') continue;
		if (message.source?.kind === 'agent-memory') continue;
		const text = textOf(message.content).trim();
		if (text === '') continue;
		if (message.source === undefined || message.source.kind === 'user') return text;
		if (fallback === '') fallback = text;
	}
	return fallback;
}

const WRITE_NOISE = [
	/^Background subagent /,
	/^The user changed the approval policy/,
	/^\[Scheduled message\]/,
	/^<skill_content>/,
];

function writeBackText(text) {
	const trimmed = text.trim();
	if (trimmed === '') return '';
	if (WRITE_NOISE.some((pattern) => pattern.test(trimmed))) return '';
	return trimmed
		.replace(/\n+Your final answer is delivered automatically[\s\S]*$/, '')
		.replace(/\n+If your last action is a message to your parent[\s\S]*$/, '')
		.trim();
}

function normalizeConfig(config) {
	const value = config ?? {};
	return {
		hubUrl: String(value.hubUrl ?? '').replace(/\/+$/, ''),
		instanceId: String(value.instanceId ?? 'default'),
		userKey: String(value.userKey ?? ''),
		defaultAgentId: typeof value.defaultAgentId === 'string' ? value.defaultAgentId : '',
		injectMemory: value.injectMemory !== false,
		writeMemory: value.writeMemory === true,
		topK: Number.isFinite(value.topK) ? Math.max(1, Math.min(10, value.topK)) : 4,
		timeoutMs: Number.isFinite(value.timeoutMs) ? Math.max(1000, value.timeoutMs) : 6000,
		refreshMs: Number.isFinite(value.refreshMs) ? Math.max(3000, Math.min(600000, value.refreshMs)) : DEFAULT_REFRESH_MS,
		debug: value.debug === true,
	};
}

export function apply(ctx, config) {
	const settings = normalizeConfig(config);
	// A published bundle ships no Hub address or key, so an unconfigured install must still
	// start: the routes below answer `/state` and `/config` so the settings form can be reached.
	const configured = settings.hubUrl !== '' && settings.userKey !== '';
	if (!configured) ctx.logger?.warn?.('[agent-memory] hubUrl/userKey missing; integration stays idle until configured');

	const headers = {
		'X-Tdai-Service-Id': settings.instanceId,
		'X-Tdai-User-Key': settings.userKey,
		'Content-Type': 'application/json',
	};

	const state = {
		teams: [],
		teamsAt: 0,
		agentsByTeam: new Map(),
		identity: null,
		selections: new Map(),
		blocks: new Map(),
		lastInjection: new Map(),
		lastUser: new Map(),
	};

	function debug(entry) {
		if (settings.debug === false) return;
		const file = `${homedir()}/.dsh/agent-memory-debug.log`;
		try {
			const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
			if (size > DEBUG_LOG_LIMIT) rmSync(file, { force: true });
			appendFileSync(file, `${new Date().toISOString()} ${JSON.stringify(entry)}\n`);
		} catch {
			/* diagnostics must never break recall */
		}
	}

	async function hub(rpc, body) {
		if (settings.hubUrl === '') throw new Error('Memory Hub 地址未配置：请先在插件设置里填 hubUrl');
		if (settings.userKey === '') throw new Error('Memory Hub userkey 未配置：请先在插件设置里填 userKey');
		const response = await fetch(`${settings.hubUrl}/api/v1/meta/${rpc}`, {
			method: 'POST',
			headers,
			body: JSON.stringify(body ?? {}),
			signal: AbortSignal.timeout(settings.timeoutMs),
		});
		const payload = await response.json().catch(() => null);
		if (payload === null || typeof payload !== 'object') throw new Error(`hub ${rpc}: unreadable response`);
		if (payload.code !== 0) throw new Error(`hub ${rpc}: ${payload.message ?? `code ${payload.code}`}`);
		return payload.data ?? {};
	}

	async function chatMemory(method, body) {
		const response = await fetch(`${settings.hubUrl}/api/v1/chat-memory/${method}`, {
			method: 'POST',
			headers,
			body: JSON.stringify(body ?? {}),
			signal: AbortSignal.timeout(settings.timeoutMs),
		});
		const payload = await response.json().catch(() => null);
		if (payload === null || typeof payload !== 'object') throw new Error(`chat-memory ${method}: unreadable response`);
		if (payload.code !== 0) throw new Error(`chat-memory ${method}: ${payload.message ?? `code ${payload.code}`}`);
		return payload.data ?? {};
	}

	async function identity() {
		if (state.identity !== null) return state.identity;
		const verified = await hub('auth/verify', { user_key: settings.userKey });
		const userId = verified?.user?.user_id;
		if (typeof userId !== 'string' || userId === '') throw new Error('auth/verify returned no user_id');
		state.identity = { userId, username: verified.user.username ?? '' };
		return state.identity;
	}

	async function teams() {
		if (state.teams.length > 0 && Date.now() - state.teamsAt < settings.refreshMs) return state.teams;
		const me = await identity();
		const data = await hub('team/list', { user_id: me.userId });
		state.teams = Array.isArray(data.items) ? data.items : [];
		state.teamsAt = Date.now();
		return state.teams;
	}

	async function agents(teamId) {
		const cached = state.agentsByTeam.get(teamId);
		if (cached !== undefined && Date.now() - cached.at < settings.refreshMs) return cached.items;
		const data = await hub('agent/list', { team_id: teamId, limit: 100 });
		const items = Array.isArray(data.items) ? data.items : [];
		state.agentsByTeam.set(teamId, { at: Date.now(), items });
		return items;
	}

	async function resolveAgent(teamId, agentId) {
		const still = await agents(teamId);
		return still.find((agent) => agent.agent_id === agentId);
	}

	async function selectionFor(sessionId) {
		const existing = state.selections.get(sessionId);
		if (existing !== undefined) return existing;
		if (settings.defaultAgentId === '') return null;
		const known = await teams();
		for (const team of known) {
			const found = await resolveAgent(team.team_id, settings.defaultAgentId);
			if (found === undefined) continue;
			const selection = {
				teamId: team.team_id,
				teamName: team.name,
				agentId: found.agent_id,
				agentName: found.name,
			};
			state.selections.set(sessionId, selection);
			return selection;
		}
		return null;
	}

	async function blockId(teamId, agentId) {
		const key = `${teamId}:${agentId}`;
		const cached = state.blocks.get(key);
		if (cached !== undefined) return cached;
		const data = await chatMemory('agent-fixed', { agent_id: agentId });
		const items = Array.isArray(data.items) ? data.items : [];
		const match = items.find((item) => item.agent_id === agentId) ?? items[0];
		if (match === undefined) throw new Error('agent has no memory block');
		state.blocks.set(key, match.id);
		return match.id;
	}

	async function recall(selection, query) {
		const block = await blockId(selection.teamId, selection.agentId);
		const collected = [];
		const seen = new Set();
		for (const layer of LAYERS) {
			let data;
			try {
				data = await chatMemory('search', {
					block_id: block,
					layer,
					query,
					limit: settings.topK,
				});
			} catch {
				continue;
			}
			const items = Array.isArray(data.items) ? data.items : [];
			for (const item of items) {
				const body = typeof item.body === 'string' ? item.body.trim() : '';
				if (body === '' || seen.has(body)) continue;
				seen.add(body);
				collected.push({ layer, body });
				if (collected.length >= settings.topK * 2) break;
			}
			if (collected.length >= settings.topK) break;
		}
		return collected;
	}

	function memoryBlock(selection, hits) {
		const lines = [
			`<agent-memory expert="${selection.agentName}" team="${selection.teamName}">`,
			'以下内容来自该专家的长期记忆库，仅在与当前问题相关时使用；若无关请忽略。',
		];
		hits.forEach((hit, index) => {
			lines.push(`${index + 1}. (${hit.layer}) ${hit.body}`);
		});
		lines.push('</agent-memory>');
		return lines.join('\n');
	}

	ctx.effect(() => {
		const listener = async function (payload, next) {
			debug({ at: 'pre-step-enter', agent: String(payload?.agent?.id ?? '') });
			const decision = await next();
			if (decision?.kind !== 'enter' || settings.injectMemory !== true || !configured) {
				debug({ at: 'skip-decision', kind: decision?.kind ?? null });
				return decision;
			}
			const messages = Array.isArray(decision.messages) ? decision.messages : [];
			const query = lastUserText(messages);
			if (query === '') return decision;
			const sessionId = String(payload?.agent?.id ?? '');
			if (sessionId === '') return decision;
			state.lastUser.set(sessionId, query);
			try {
				const selection = await selectionFor(sessionId);
				if (selection === null) {
					debug({ at: 'skip-no-selection', sessionId });
					return decision;
				}
				// The expert is part of the key: switching experts mid-session must re-recall even
				// when the user repeats the same question.
				const dedupeKey = `${sessionId}:${selection.agentId}:${query}`;
				if (state.lastInjection.get(sessionId) === dedupeKey) return decision;
				const hits = await recall(selection, query);
				debug({ at: 'recall', sessionId, agent: selection.agentId, query: query.slice(0, 60), hits: hits.length });
				if (hits.length === 0) return decision;
				state.lastInjection.set(sessionId, dedupeKey);
				return {
					...decision,
					messages: [
						...messages,
						{
							id: randomUUID(),
							role: 'user',
							content: [{ type: 'text', text: memoryBlock(selection, hits) }],
							source: { kind: 'agent-memory' },
						},
					],
				};
			} catch (error) {
				debug({ at: 'error', message: String(error?.message ?? error) });
				ctx.logger?.warn?.(`[agent-memory] recall skipped: ${error?.message ?? error}`);
				return decision;
			}
		};
		const off = ctx.on('agent/pre-step', listener, { global: true, prepend: true });
		return () => off();
	}, 'agent-memory: recall injection');

	ctx.effect(() => {
		const onTurnStopping = async function (payload) {
			if (settings.writeMemory !== true) return;
			const sessionId = String(payload?.agent?.id ?? '');
			if (sessionId === '') return;
			const text = writeBackText(state.lastUser.get(sessionId) ?? '');
			state.lastUser.delete(sessionId);
			if (text.length < 20) {
				debug({ at: 'write-skip', sessionId, reason: 'too-short', chars: text.length });
				return;
			}
			try {
				const selection = await selectionFor(sessionId);
				if (selection === null) return;
				const data = await chatMemory('import', {
					team_id: selection.teamId,
					agent_id: selection.agentId,
					session_id: sessionId,
					messages: [{ role: 'user', content: text }],
				});
				debug({
					at: 'write',
					sessionId,
					agent: selection.agentId,
					chars: text.length,
					accepted: data.accepted_count ?? null,
				});
			} catch (error) {
				debug({ at: 'write-error', sessionId, message: String(error?.message ?? error) });
			}
		};
		const off = ctx.on('agent/turn-stopping', onTurnStopping, { global: true });
		return () => off();
	}, 'agent-memory: memory write-back');

	const webServer = ctx.get('webServer');
	if (webServer === undefined) {
		ctx.logger?.warn?.('[agent-memory] webServer service unavailable; the composer selector stays hidden');
		return;
	}

	const origin = (() => {
		try {
			return webServer.getOrigin();
		} catch {
			return '';
		}
	})();

	/**
	 * These routes are same-origin browser calls, so only the transport address is a hard
	 * requirement; the fetch metadata headers merely veto a cross-site page. Electron's
	 * renderer sends neither `Sec-Fetch-Site` nor `Origin`, so a missing header must pass.
	 */
	function sameSite(request) {
		const address = request.socket?.remoteAddress ?? '';
		const loopback =
			address === '127.0.0.1' ||
			address === '::1' ||
			address === '::ffff:127.0.0.1' ||
			address.startsWith('127.');
		if (!loopback) return false;
		const fetchSite = request.headers['sec-fetch-site'];
		if (
			typeof fetchSite === 'string' &&
			fetchSite !== '' &&
			fetchSite !== 'same-origin' &&
			fetchSite !== 'same-site' &&
			fetchSite !== 'none'
		) {
			debug({ at: 'denied-fetch-site', fetchSite, url: String(request.url ?? '') });
			return false;
		}
		// Only a web origin can drive a cross-site request, so only a differing http(s)
		// origin is rejected; a custom-scheme or opaque origin from the desktop shell passes.
		const requestOrigin = request.headers.origin;
		const webOrigin =
			typeof requestOrigin === 'string' ? /^https?:\/\//i.test(requestOrigin) : false;
		if (webOrigin && requestOrigin !== origin) {
			debug({ at: 'denied-origin', requestOrigin, origin, url: String(request.url ?? '') });
			return false;
		}
		return true;
	}

	function reply(response, status, body) {
		const text = JSON.stringify(body);
		response.writeHead(status, {
			'Content-Type': 'application/json; charset=utf-8',
			'Cache-Control': 'no-store',
			'Content-Length': Buffer.byteLength(text),
		});
		response.end(text);
	}

	async function readJson(request) {
		const chunks = [];
		let size = 0;
		for await (const chunk of request) {
			size += chunk.length;
			if (size > 64 * 1024) throw new Error('request body too large');
			chunks.push(chunk);
		}
		if (chunks.length === 0) return {};
		return JSON.parse(Buffer.concat(chunks).toString('utf8'));
	}

	ctx.effect(
		() =>
			webServer.register({
				kind: 'exact',
				path: '/plugins/agent-memory/state',
				handler: async (request, response) => {
					if (!sameSite(request)) {
						reply(response, 403, { error: 'forbidden' });
						return;
					}
					const url = new URL(request.url ?? '/', 'http://localhost');
					const sessionId = url.searchParams.get('session') ?? '';
					try {
						let knownTeams = [];
						let loadError = '';
						try {
							knownTeams = await teams();
						} catch (error) {
							loadError = String(error?.message ?? error);
						}
						const selection = sessionId === '' ? null : await selectionFor(sessionId);
						reply(response, 200, {
							configured,
							teams: knownTeams.map((team) => ({ teamId: team.team_id, name: team.name })),
							selection,
							error: loadError,
							defaultAgentId: settings.defaultAgentId,
							config: {
								hubUrl: settings.hubUrl,
								instanceId: settings.instanceId,
								userKeySet: settings.userKey !== '',
								userKeyHint:
									settings.userKey === '' ? '' : `****${settings.userKey.slice(-4)}`,
								injectMemory: settings.injectMemory,
								writeMemory: settings.writeMemory,
								topK: settings.topK,
								refreshMs: settings.refreshMs,
								debug: settings.debug,
							},
						});
					} catch (error) {
						reply(response, 502, { error: String(error?.message ?? error) });
					}
				},
			}),
		'agent-memory: state route',
	);

	/** Connectivity probe used by the selector's settings panel and by the detail page. */
	ctx.effect(
		() =>
			webServer.register({
				kind: 'exact',
				path: '/plugins/agent-memory/health',
				handler: async (request, response) => {
					if (!sameSite(request)) {
						reply(response, 403, { error: 'forbidden' });
						return;
					}
					const startedAt = Date.now();
					try {
						const me = await identity();
						const knownTeams = await teams();
						let agentCount = 0;
						const teamDetails = [];
						for (const team of knownTeams) {
							const list = await agents(team.team_id);
							const owned = list.filter((agent) => agent.owner_user_id === me.userId).length;
							agentCount += list.length;
							teamDetails.push({
								teamId: team.team_id,
								name: team.name,
								agents: list.length,
								owned,
							});
						}
						reply(response, 200, {
							ok: true,
							hubUrl: settings.hubUrl,
							latencyMs: Date.now() - startedAt,
							user: { userId: me.userId, username: me.username },
							agents: agentCount,
							teams: teamDetails,
						});
					} catch (error) {
						reply(response, 502, { ok: false, error: String(error?.message ?? error) });
					}
				},
			}),
		'agent-memory: health route',
	);

	/**
	 * Saves the connection settings from the UI. The `configEditor` service owns the profile
	 * patch file; editing an ordinary field restarts this plugin so `apply` rebuilds state.
	 */
	ctx.effect(
		() =>
			webServer.register({
				kind: 'exact',
				path: '/plugins/agent-memory/config',
				handler: async (request, response) => {
					if (request.method !== 'POST') {
						reply(response, 405, { error: 'POST required' });
						return;
					}
					if (!sameSite(request)) {
						reply(response, 403, { error: 'forbidden' });
						return;
					}
					let body;
					try {
						body = await readJson(request);
					} catch (error) {
						reply(response, 400, { error: String(error?.message ?? error) });
						return;
					}
					const patch = {};
					if (typeof body.hubUrl === 'string' && body.hubUrl.trim() !== '') {
						patch.hubUrl = body.hubUrl.trim().replace(/\/+$/, '');
					}
					if (typeof body.instanceId === 'string' && body.instanceId.trim() !== '') {
						patch.instanceId = body.instanceId.trim();
					}
					if (typeof body.userKey === 'string' && body.userKey.trim() !== '') {
						patch.userKey = body.userKey.trim();
					}
					if (typeof body.defaultAgentId === 'string' && body.defaultAgentId.trim() !== '') {
						patch.defaultAgentId = body.defaultAgentId.trim();
					}
					if (typeof body.injectMemory === 'boolean') patch.injectMemory = body.injectMemory;
					if (typeof body.writeMemory === 'boolean') patch.writeMemory = body.writeMemory;
					if (Number.isFinite(body.topK)) patch.topK = Math.max(1, Math.min(10, body.topK));
					if (Number.isFinite(body.timeoutMs)) patch.timeoutMs = Math.max(1000, body.timeoutMs);
					if (Number.isFinite(body.refreshMs)) {
						patch.refreshMs = Math.max(3000, Math.min(600000, body.refreshMs));
					}
					if (typeof body.debug === 'boolean') patch.debug = body.debug;
					if (Object.keys(patch).length === 0) {
						reply(response, 400, { error: 'no editable field in request' });
						return;
					}
					const editor = ctx.get('configEditor');
					const entry = ctx.fiber?.entry;
					if (editor === undefined || entry === undefined) {
						reply(response, 501, {
							error: 'configEditor unavailable in this profile; edit cordis.patch.yml instead',
						});
						return;
					}
					debug({ at: 'config-save', fields: Object.keys(patch) });
					try {
						await editor.edit(entry, (current) => ({ ...current, ...patch }));
					} catch (error) {
						reply(response, 409, { error: String(error?.message ?? error) });
						return;
					}
					reply(response, 200, { saved: Object.keys(patch) });
				},
			}),
		'agent-memory: config route',
	);

	ctx.effect(
		() =>
			webServer.register({
				kind: 'exact',
				path: '/plugins/agent-memory/agents',
				handler: async (request, response) => {
					if (!sameSite(request)) {
						reply(response, 403, { error: 'forbidden' });
						return;
					}
					const url = new URL(request.url ?? '/', 'http://localhost');
					const teamId = url.searchParams.get('team') ?? '';
					if (teamId === '') {
						reply(response, 400, { error: 'team query parameter is required' });
						return;
					}
					try {
						const items = await agents(teamId);
						const me = await identity();
						reply(response, 200, {
							agents: items.map((agent) => ({
								agentId: agent.agent_id,
								name: agent.name,
								description: agent.description ?? '',
								status: agent.status ?? 'active',
								owned: agent.owner_user_id === me.userId,
							})),
						});
					} catch (error) {
						reply(response, 502, { error: String(error?.message ?? error) });
					}
				},
			}),
		'agent-memory: agents route',
	);

	ctx.effect(
		() =>
			webServer.register({
				kind: 'exact',
				path: '/plugins/agent-memory/select',
				handler: async (request, response) => {
					if (request.method !== 'POST') {
						reply(response, 405, { error: 'POST required' });
						return;
					}
					if (!sameSite(request)) {
						reply(response, 403, { error: 'forbidden' });
						return;
					}
					try {
						const body = await readJson(request);
						const sessionId = String(body.sessionId ?? '');
						const teamId = String(body.teamId ?? '');
						const agentId = String(body.agentId ?? '');
						if (sessionId === '') {
							reply(response, 400, { error: 'sessionId is required' });
							return;
						}
						if (teamId === '' || agentId === '') {
							state.selections.delete(sessionId);
							state.lastInjection.delete(sessionId);
							reply(response, 200, { selection: null });
							return;
						}
						const knownTeams = await teams();
						const team = knownTeams.find((item) => item.team_id === teamId);
						if (team === undefined) {
							reply(response, 404, { error: 'unknown team' });
							return;
						}
						const agent = await resolveAgent(teamId, agentId);
						if (agent === undefined) {
							reply(response, 404, { error: 'unknown agent for that team' });
							return;
						}
						const me = await identity();
						if (agent.owner_user_id !== me.userId) {
							reply(response, 403, { error: 'NOT_YOUR_AGENT' });
							return;
						}
						const selection = {
							teamId,
							teamName: team.name,
							agentId,
							agentName: agent.name,
						};
						state.selections.set(sessionId, selection);
						state.lastInjection.delete(sessionId);
						reply(response, 200, { selection });
					} catch (error) {
						reply(response, 400, { error: String(error?.message ?? error) });
					}
				},
			}),
		'agent-memory: select route',
	);

	ctx.effect(
		() =>
			webServer.register({
				kind: 'exact',
				path: '/plugins/agent-memory/preview',
				handler: async (request, response) => {
					if (!sameSite(request)) {
						reply(response, 403, { error: 'forbidden' });
						return;
					}
					const url = new URL(request.url ?? '/', 'http://localhost');
					const sessionId = url.searchParams.get('session') ?? '';
					const query = url.searchParams.get('q') ?? '';
					if (sessionId === '' || query === '') {
						reply(response, 400, { error: 'session and q are required' });
						return;
					}
					try {
						const selection = await selectionFor(sessionId);
						if (selection === null) {
							reply(response, 200, { selection: null, block: '' });
							return;
						}
						const hits = await recall(selection, query);
						reply(response, 200, {
							selection,
							hits,
							block: hits.length === 0 ? '' : memoryBlock(selection, hits),
						});
					} catch (error) {
						reply(response, 502, { error: String(error?.message ?? error) });
					}
				},
			}),
		'agent-memory: preview route',
	);
}