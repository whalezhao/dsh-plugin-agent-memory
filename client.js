/**
 * Client half: the "专家" (expert) selector at the left of the composer tool row.
 *
 * It renders the cached team / agent list served by this bundle's Host half and stores the
 * selection back through the same origin-scoped HTTP routes, so the Host can recall that
 * expert's memories on the next turn.
 */
// The loader keys modules by their package name, so this id must stay equal to package.json's
// `name`; a mismatch leaves the module registered under an id the boot graph never mounts.
window.__ModuleLoader__.load({
	id: 'dsh-plugin-agent-memory',
	factory(require) {
		const React = require('react');
		const h = React.createElement;

		const ROUTE = '/plugins/agent-memory';

		const chipStyle = {
			display: 'inline-flex',
			alignItems: 'center',
			gap: '6px',
			height: '28px',
			padding: '0 10px',
			borderRadius: '999px',
			border: '1px solid var(--dsw-alias-border-subtle, rgba(128,128,128,0.32))',
			background: 'transparent',
			color: 'var(--dsw-alias-text-secondary, #555)',
			font: 'inherit',
			fontSize: '12px',
			lineHeight: '1',
			cursor: 'pointer',
			maxWidth: '220px',
		};


		// Panel copy ships in both languages; the host half never renders text.
		const EN = {
			'Agent / 专家': 'Agents / experts',
			'Hub 地址': 'Hub URL',
			'专家记忆': 'Expert memory',
			'保存': 'Save',
			'保存中…': 'Saving…',
			'内核地址（选填，默认 Hub 主机名:8420）': 'Kernel URL (optional, defaults to the Hub host on 8420)',
			'列表刷新间隔（秒）': 'List refresh (seconds)',
			'加载中…': 'Loading…',
			'召回记忆并注入上下文': 'Recall memories into each turn',
			'团队 / 专家': 'Teams / experts',
			'实例 ID': 'Instance ID',
			'对话结束后写回记忆库': 'Write each turn back to memory',
			'把对话写回内核，用于技能自学习': 'Send each turn to the kernel for skill learning',
			'按语义检索这一层': 'Search this layer',
			'改写': 'rewrote',
			'无': 'none',
			'最近一次召回 / 写回 / 技能学习的结果': 'Last recall / write-back / skill-learning result',
			'未知用户': 'unknown user',
			'未配置：点右上「设置」填 Hub 地址与 userkey': 'Not configured: open Settings and enter the Hub URL and user key',
			'检测中…': 'Checking…',
			'检测连接': 'Test connection',
			'检索': 'Search',
			'每轮结束后把该轮对话（含工具调用与结果）写入内核，agent-memory 归档后抽取技能；内核按阈值归档，短回合不会立刻产出技能': 'Posts each finished turn (tool calls included) to the kernel so agent-memory can archive it and extract skills; archiving is threshold based, so a short turn produces nothing yet',
			'没有取到团队，请检查连接设置': 'No teams returned: check the connection settings',
			'清除选择': 'Clear selection',
			'记忆': 'Memory',
			'设置': 'Settings',
			'该团队下没有 agent': 'This team has no agents',
			'该团队下没有属于你的 agent，无法作为专家': 'This team has no agent owned by your user key',
			'请选择专家': 'Choose expert',
			'返回列表': 'Back',
			'这一层没有内容（L1/L2/L3 需要内核异步提炼后才有）': 'Nothing in this layer yet (L1/L2/L3 arrive after the kernel distils them)',
			'连接未检测': 'Not tested yet',
			'连接设置': 'Connection settings',
			'选择 agent-memory 专家': 'Pick an agent-memory expert',
			'先在列表里选一个专家': 'Pick an expert in the list first',
			'插件路由未就绪（404）：重新加载插件或刷新页面后重试': 'Plugin routes are not ready (404): reload the plugin or refresh the page',
			'已保存（留空不修改）': 'Saved (leave empty to keep)',
		};
		let panelLang = 'zh';
		const t = (zh) => (panelLang === 'en' ? (EN[zh] ?? zh) : zh);
		const msg = (zh, en) => (panelLang === 'en' ? en : zh);

		const panelStyle = {
			position: 'absolute',
			bottom: 'calc(100% + 8px)',
			left: '0',
			width: '320px',
			maxHeight: '70vh',
			overflowY: 'auto',
			padding: '6px',
			borderRadius: '10px',
			border: '1px solid var(--dsw-alias-border-subtle, rgba(128,128,128,0.32))',
			background: 'var(--dsw-alias-bg-elevated, #fff)',
			boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
			zIndex: 60,
			color: 'var(--dsw-alias-text-primary, #111)',
			fontSize: '12px',
		};

		const rowStyle = {
			display: 'block',
			width: '100%',
			textAlign: 'left',
			padding: '6px 8px',
			borderRadius: '6px',
			border: 'none',
			background: 'transparent',
			color: 'inherit',
			font: 'inherit',
			fontSize: '12px',
			cursor: 'pointer',
			whiteSpace: 'normal',
		};

		const mutedStyle = { padding: '6px 8px', opacity: 0.6, fontSize: '11px' };

		const inputStyle = {
			width: '100%',
			boxSizing: 'border-box',
			height: '26px',
			padding: '0 8px',
			borderRadius: '6px',
			border: '1px solid var(--dsw-alias-border-subtle, rgba(128,128,128,0.32))',
			background: 'var(--dsw-alias-bg-sunken, rgba(128,128,128,0.06))',
			color: 'inherit',
			font: 'inherit',
			fontSize: '12px',
		};

		const fieldStyle = { display: 'block', padding: '4px 8px' };

		const fieldLabelStyle = { display: 'block', fontSize: '11px', opacity: 0.65, marginBottom: '3px' };

		const buttonStyle = {
			display: 'inline-flex',
			alignItems: 'center',
			justifyContent: 'center',
			height: '26px',
			padding: '0 10px',
			borderRadius: '6px',
			border: '1px solid var(--dsw-alias-border-subtle, rgba(128,128,128,0.32))',
			background: 'transparent',
			color: 'inherit',
			font: 'inherit',
			fontSize: '12px',
			cursor: 'pointer',
		};

		const primaryButtonStyle = {
			...buttonStyle,
			border: '1px solid var(--dsw-alias-accent, #247bbf)',
			background: 'var(--dsw-alias-accent, #247bbf)',
			color: '#fff',
		};

		const linkButtonStyle = {
			border: 'none',
			background: 'transparent',
			color: 'var(--dsw-alias-accent, #247bbf)',
			font: 'inherit',
			fontSize: '11px',
			cursor: 'pointer',
			padding: '2px 4px',
		};

		async function json(url, init) {
			const response = await fetch(url, {
				credentials: 'same-origin',
				...init,
			});
			const payload = await response.json().catch(() => null);
			if (response.status === 404) {
				throw new Error(t('插件路由未就绪（404）：重新加载插件或刷新页面后重试'));
			}
			// A 405 here is DSH's static fallback answering a request no plugin route claimed:
			// the Host half never mounted, so point at activation instead of a bare status code.
			if (response.status === 405) {
				throw new Error(
					t(
						'插件的 Host 半侧没有挂上路由（405）：确认插件在该 profile 里已启用且 DSH 版本不低于引擎要求，然后重新加载插件',
					),
				);
			}
			if (!response.ok) throw new Error(payload?.error ?? `HTTP ${response.status}`);
			return payload;
		}

		// The panel unmounts when the user switches conversation, so an unsaved form would be
		// lost. Keep the draft in the plugin's client module: same page, different session.
		let formDraft = null;

		const editForm = (setForm, patch) => {
			setForm((previous) => {
				const next = { ...previous, ...patch };
				formDraft = next;
				return next;
			});
		};

		function ExpertSelector(props) {
			const sessionId = props.sessionId;
			const [open, setOpen] = React.useState(false);
			const [teams, setTeams] = React.useState([]);
			const [selection, setSelection] = React.useState(null);
			const [teamId, setTeamId] = React.useState('');
			const [agents, setAgents] = React.useState([]);
			const [error, setError] = React.useState('');
			const [busy, setBusy] = React.useState(false);
			const [view, setView] = React.useState('list');
			const [config, setConfig] = React.useState(null);
			const [configured, setConfigured] = React.useState(true);
			const [health, setHealth] = React.useState({ state: 'idle', text: t('连接未检测') });
			const [form, setForm] = React.useState(
				() => formDraft ?? { hubUrl: '', instanceId: '', kernelUrl: '', userKey: '' },
			);
			const [flags, setFlags] = React.useState({ injectMemory: true, writeMemory: false, skillLearning: false });
			const [refreshMs, setRefreshMs] = React.useState(10000);
			const [activity, setActivity] = React.useState(null);
			const [memory, setMemory] = React.useState({
				layer: 'L3',
				items: [],
				counts: null,
				query: '',
				loading: false,
				total: null,
			});
			const [saving, setSaving] = React.useState(false);

			// A background poll must never overwrite what the user is typing. The settings form is
			// only hydrated when that view is open and no field has focus.
			const viewRef = React.useRef('list');
			viewRef.current = view;
			const canHydrateForm = () => {
				if (viewRef.current !== 'settings') return false;
				try {
					const active = document.activeElement;
					return active === null || !/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
				} catch {
					return true;
				}
			};

			const loadState = React.useCallback(() => {
				let alive = true;
				json(`${ROUTE}/state?session=${encodeURIComponent(String(sessionId ?? ''))}`)
					.then((payload) => {
						if (!alive) return;
						setTeams(payload.teams ?? []);
						setSelection(payload.selection ?? null);
						// Keep the team the user is browsing; only fall back when it disappeared.
						setTeamId((prev) => {
							const teams = payload.teams ?? [];
							if (prev !== '' && teams.some((team) => team.teamId === prev)) return prev;
							return payload.selection?.teamId ?? teams[0]?.teamId ?? '';
						});
						setConfigured(payload.configured !== false);
						setActivity(payload.activity ?? null);
						if (Number.isFinite(payload.config?.refreshMs)) setRefreshMs(payload.config.refreshMs);
						if (typeof payload.error === 'string' && payload.error !== '') setError(payload.error);
						const current = payload.config ?? null;
						if (current) {
							setConfig(current);
						}
						if (current && canHydrateForm()) {
							setForm((previous) => {
								// A draft the user typed but has not saved outranks the stored values.
								if (formDraft !== null) return formDraft;
								return {
									hubUrl: String(current.hubUrl ?? ''),
									instanceId: String(current.instanceId ?? ''),
									kernelUrl: String(current.kernelUrl ?? ''),
									userKey: previous.userKey ?? '',
								};
							});
							setFlags({
								injectMemory: current.injectMemory !== false,
								writeMemory: current.writeMemory === true,
								skillLearning: current.skillLearning === true,
							});
						}
					})
					.catch((failure) => {
						if (alive) setError(String(failure.message ?? failure));
					});
				return () => {
					alive = false;
				};
			}, [sessionId]);

			const checkHealth = React.useCallback(function probe(retries = 0) {
				setHealth({ state: 'busy', text: t('检测中…') });
				json(`${ROUTE}/health`)
					.then((payload) => {
						const agents = (payload.teams ?? []).reduce((total, team) => total + (team.agents ?? 0), 0);
						const down = (payload.services ?? []).filter((service) => service.ok !== true);
						setHealth({
							state: down.length === 0 && payload.ok !== false ? 'ok' : 'bad',
							text:
								down.length === 0
									? msg(
										`已连接 · ${payload.user?.username ?? t(t('未知用户'))} · ${(payload.teams ?? []).length} 团队 / ${agents} agent`,
										`Connected · ${payload.user?.username ?? t(t('未知用户'))} · ${(payload.teams ?? []).length} teams / ${agents} agents`,
									)
									: msg(
										`部分服务不可用：${down.map((service) => `${service.name}(${service.detail})`).join('；')}`,
										`Some services are down: ${down.map((service) => `${service.name}(${service.detail})`).join('; ')}`,
									),
						});
					})
					.catch((failure) => {
						// Saving a field restarts this plugin, so its routes vanish for a moment.
						// Retrying beats reporting the restart as a failed connection.
						if (retries > 0) {
							setHealth({ state: 'busy', text: t('插件正在重启，稍后自动重试…') });
							window.setTimeout(() => probe(retries - 1), 900);
							return;
						}
						setHealth({ state: 'bad', text: msg(`连接失败：${String(failure.message ?? failure)}`, `Connection failed: ${String(failure.message ?? failure)}`) });
					});
			}, []);

			const saveConfig = React.useCallback(() => {
				setSaving(true);
				setError('');
				json(`${ROUTE}/config`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						hubUrl: form.hubUrl,
						instanceId: form.instanceId,
						kernelUrl: form.kernelUrl,
						userKey: form.userKey,
						injectMemory: flags.injectMemory,
						skillLearning: flags.skillLearning,
						refreshMs,
						writeMemory: flags.writeMemory,
					}),
				})
					.then((payload) => {
						formDraft = null;
						setView('list');
						setForm((previous) => ({ ...previous, userKey: '' }));
						// The Host restarts this plugin to apply an ordinary config field.
						window.setTimeout(() => {
							loadState();
							checkHealth(4);
						}, 1200);
						setHealth({ state: 'busy', text: msg(
							`已保存（${(payload.saved ?? []).join(', ')}），正在重启插件…`,
							`Saved (${(payload.saved ?? []).join(', ')}) — restarting the plugin…`,
						) });
					})
					.catch((failure) => setError(String(failure.message ?? failure)))
					.finally(() => setSaving(false));
			}, [form, flags, loadState, checkHealth]);

			React.useEffect(loadState, [loadState]);

			const loadAgents = React.useCallback((id) => {
				if (id === '') return;
				setBusy(true);
				json(`${ROUTE}/agents?team=${encodeURIComponent(id)}`)
					.then((payload) => {
						setAgents(payload.agents ?? []);
						setError('');
					})
					.catch((failure) => setError(String(failure.message ?? failure)))
					.finally(() => setBusy(false));
			}, []);

			// Escape is the documented way out of a popover; the panel is one.
			React.useEffect(() => {
				if (!open) return undefined;
				const onKey = (event) => {
					if (event.key === 'Escape') setOpen(false);
				};
				window.addEventListener('keydown', onKey);
				return () => window.removeEventListener('keydown', onKey);
			}, [open]);

			// Someone added to a team elsewhere (Hub console, another user) would otherwise keep
			// seeing the list from the moment this panel was first opened. Poll while the panel is
			// open; the Host caches with the same interval, so this costs one Hub round trip.
			React.useEffect(() => {
				if (!open) return undefined;
				const id = window.setInterval(() => {
					// Refreshing the agent list while the settings form is open is pointless and
					// risks re-rendering the fields the user is editing.
					if (viewRef.current === 'settings') return;
					loadState();
					if (teamId !== '') loadAgents(teamId);
				}, Math.max(5000, refreshMs));
				return () => window.clearInterval(id);
			}, [open, teamId, refreshMs, loadState, loadAgents]);

			// Only agents this user key owns can serve as an expert; the Hub refuses cross-owner
			// memory reads, so listing the rest would only offer dead entries.
			const visibleAgents = React.useMemo(
				() => agents.filter((agent) => agent.owned !== false),
				[agents],
			);

			const choose = React.useCallback(
				(agent) => {
					if (agent.owned === false) return;
					setBusy(true);
					json(`${ROUTE}/select`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ sessionId: String(sessionId ?? ''), teamId, agentId: agent.agentId }),
					})
						.then((payload) => {
							setSelection(payload.selection ?? null);
							setOpen(false);
						})
						.catch((failure) => setError(String(failure.message ?? failure)))
						.finally(() => setBusy(false));
				},
				[sessionId, teamId],
			);

			const loadMemory = React.useCallback(
				(layer, query, offset = 0) => {
					setMemory((prev) => ({ ...prev, layer, query, loading: true }));
					const session = encodeURIComponent(String(sessionId ?? ''));
					const q = encodeURIComponent(query);
					json(`${ROUTE}/memory?session=${session}&layer=${layer}&query=${q}&offset=${offset}`)
						.then((payload) => {
							const page = payload.items ?? [];
							setMemory((prev) => ({
								layer,
								query,
								items: offset === 0 ? page : [...prev.items, ...page],
								counts: payload.counts ?? prev.counts ?? null,
								total: Number.isFinite(payload.total) ? payload.total : null,
								loading: false,
							}));
						})
						.catch((failure) => {
							setMemory((prev) => (offset === 0 ? { ...prev, layer, query, items: [], loading: false } : { ...prev, loading: false }));
							setError(String(failure.message ?? failure));
						});
				},
				[sessionId],
			);

			const clear = React.useCallback(() => {
				json(`${ROUTE}/select`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ sessionId: String(sessionId ?? ''), teamId: '', agentId: '' }),
				})
					.then(() => {
						setSelection(null);
						setOpen(false);
					})
					.catch((failure) => setError(String(failure.message ?? failure)));
			}, [sessionId]);

			const label = selection ? msg(`专家：${selection.agentName}`, `Expert: ${selection.agentName}`) : t(t('请选择专家'));
			const healthColor =
				health.state === 'ok' ? '#2e7d32' : health.state === 'bad' ? '#c0392b' : 'rgba(128,128,128,0.85)';

			const chip = h(
				'button',
				{
					type: 'button',
					title: selection ? `${selection.teamName} / ${selection.agentName}` : t('选择 agent-memory 专家'),
					style: chipStyle,
					onClick: () => {
						const next = !open;
						setOpen(next);
						if (next) {
							loadAgents(teamId);
							checkHealth();
						}
					},
				},
				h(
					'svg',
					{
						width: 13,
						height: 13,
						viewBox: '0 0 16 16',
						'aria-hidden': true,
						style: {
							flex: '0 0 auto',
							color: selection
								? 'var(--dsw-alias-accent, #247bbf)'
								: 'var(--dsw-alias-text-secondary, currentColor)',
						},
					},
					h('path', {
						d: 'M6.6 3.6 9.4 3.1 M4.9 6.3 7.3 9.2 M10.9 5.2 9.1 9.1',
						stroke: 'currentColor',
						strokeWidth: 1.1,
						strokeLinecap: 'round',
						fill: 'none',
						opacity: 0.75,
					}),
					h('circle', { cx: 4.6, cy: 5, r: 2, fill: 'currentColor' }),
					h('circle', { cx: 11.6, cy: 4.2, r: 1.6, fill: 'currentColor', opacity: 0.8 }),
					h('circle', { cx: 8.2, cy: 11, r: 2.2, fill: 'currentColor', opacity: 0.95 }),
				),
				h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, label),
			);

			const healthLine = h(
				'div',
				{
					style: {
						display: 'flex',
						alignItems: 'center',
						gap: '6px',
						padding: '4px 8px 6px',
						fontSize: '11px',
						opacity: 0.85,
					},
				},
				h('span', {
					style: { width: '6px', height: '6px', borderRadius: '50%', flex: '0 0 auto', background: healthColor },
				}),
				h(
					'span',
					{ style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
					health.text,
				),
			);

			const activityText = (() => {
				if (!activity) return '';
				const parts = [];
				if (activity.recall) {
					parts.push(msg(
						`召回 ${activity.recall.hits} 条（${activity.recall.layers || t(t('无'))}）${activity.recall.ms}ms`,
						`recalled ${activity.recall.hits} (${activity.recall.layers || t(t('无'))}) ${activity.recall.ms}ms`,
					));
				}
				if (activity.write) {
					const write = activity.write;
					parts.push(
						write.ok === true
							? msg(
								`写回 ${write.chars ?? 0} 字${write.replyChars ? `+助手 ${write.replyChars} 字` : ''}`,
								`wrote back ${write.chars ?? 0} chars${write.replyChars ? ` (+${write.replyChars} from the reply)` : ''}`,
							)
							: write.skipped
								? msg(`写回跳过（${write.chars ?? 0} 字）`, `write-back skipped (${write.chars ?? 0} chars)`)
								: msg('写回失败', 'write-back failed'),
					);
				}
				if (activity.learn) {
					const learn = activity.learn;
					parts.push(
						learn.ok === true
							? msg(
								`学习 ${learn.status ?? 'ok'}${learn.tools ? `（${learn.tools} 工具）` : ''}`,
								`learned ${learn.status ?? 'ok'}${learn.tools ? ` (${learn.tools} tools)` : ''}`,
							)
							: msg('学习失败', 'skill learning failed'),
					);
				}
				if (activity.update) parts.push(msg(`改写 ${activity.update.layer} 记忆`, `rewrote a ${activity.update.layer} memory`));
				return parts.join(' · ');
			})();

			const activityLine = activityText
				? h(
						'div',
						{
							style: { padding: '0 8px 4px', fontSize: '10px', opacity: 0.7, lineHeight: '1.4' },
							title: t('最近一次召回 / 写回 / 技能学习的结果'),
						},
						activityText,
					)
				: null;

			const header = h(
				'div',
				{
					style: {
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'space-between',
						padding: '2px 8px 2px',
					},
				},
				h(
					'span',
					{ style: { fontSize: '11px', opacity: 0.6 } },
					view === 'settings' ? t('连接设置') : view === 'memory' ? t('专家记忆') : t('团队 / 专家'),
				),
				h(
					'div',
					{ style: { display: 'flex', gap: '8px' } },
					h(
						'button',
						{
							type: 'button',
							style: { ...linkButtonStyle, fontWeight: view === 'memory' ? 600 : 400 },
							onClick: () => {
								if (view === 'memory') {
									setView('list');
									return;
								}
								setView('memory');
								loadMemory(memory.layer, memory.query);
							},
						},
						view === 'memory' ? t('返回列表') : t('记忆'),
					),
					h(
						'button',
						{
							type: 'button',
							style: { ...linkButtonStyle, fontWeight: view === 'settings' ? 600 : 400 },
							onClick: () => {
								const next = view === 'settings' ? 'list' : 'settings';
								setView(next);
								if (next === 'settings') {
									viewRef.current = 'settings';
									loadState();
								}
							},
						},
						view === 'settings' ? t('返回列表') : t('设置'),
					),
				),
			);

			const settingsView = h(
				'div',
				null,
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, t('Hub 地址')),
					h('input', {
						style: inputStyle,
						type: 'text',
						value: form.hubUrl,
						placeholder: 'http://memhub.example.com:8125',
						onChange: (event) => editForm(setForm, { hubUrl: event.target.value }),
					}),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, t('实例 ID')),
					h('input', {
						style: inputStyle,
						type: 'text',
						value: form.instanceId,
						placeholder: 'default',
						onChange: (event) => editForm(setForm, { instanceId: event.target.value }),
					}),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, t('内核地址（选填，默认 Hub 主机名:8420）')),
					h('input', {
						style: inputStyle,
						type: 'text',
						value: form.kernelUrl,
						placeholder: 'http://memhub.example.com:8420',
						onChange: (event) => editForm(setForm, { kernelUrl: event.target.value }),
					}),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, 'Userkey'),
					h('input', {
						style: inputStyle,
						type: 'password',
						value: form.userKey,
						placeholder: config?.userKeySet ? msg(`已保存 ${config.userKeyHint ?? ''}（留空不修改）`, `Saved ${config.userKeyHint ?? ''} (leave empty to keep)`) : 'sk-mem-...',
						onChange: (event) => editForm(setForm, { userKey: event.target.value }),
					}),
				),
				h(
					'label',
					{ style: { ...fieldStyle, display: 'flex', alignItems: 'center', gap: '6px' } },
					h('input', {
						type: 'checkbox',
						checked: flags.injectMemory,
						onChange: (event) => setFlags({ ...flags, injectMemory: event.target.checked }),
					}),
					h('span', { style: { fontSize: '12px' } }, t('召回记忆并注入上下文')),
				),
				h(
					'label',
					{ style: { ...fieldStyle, display: 'flex', alignItems: 'center', gap: '6px' } },
					h('input', {
						type: 'checkbox',
						checked: flags.writeMemory,
						onChange: (event) => setFlags({ ...flags, writeMemory: event.target.checked }),
					}),
					h('span', { style: { fontSize: '12px' } }, t('对话结束后写回记忆库')),
				),
				h(
					'label',
					{
						style: { ...fieldStyle, display: 'flex', alignItems: 'flex-start', gap: '6px' },
						title: t('每轮结束后把该轮对话（含工具调用与结果）写入内核，agent-memory 归档后抽取技能；内核按阈值归档，短回合不会立刻产出技能'),
					},
					h('input', {
						type: 'checkbox',
						style: { marginTop: '3px' },
						checked: flags.skillLearning,
						onChange: (event) => setFlags({ ...flags, skillLearning: event.target.checked }),
					}),
					h(
						'span',
						{ style: { fontSize: '12px' } },
						t('把对话写回内核，用于技能自学习'),
					),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, t('列表刷新间隔（秒）')),
					h('input', {
						style: inputStyle,
						type: 'number',
						min: 5,
						max: 600,
						value: String(Math.round(refreshMs / 1000)),
						onChange: (event) => {
							const seconds = Number(event.target.value);
							if (Number.isFinite(seconds)) {
								setRefreshMs(Math.max(3000, Math.min(600000, Math.round(seconds) * 1000)));
							}
						},
					}),
				),
				h(
					'div',
					{ style: { display: 'flex', gap: '8px', padding: '8px' } },
					h(
						'button',
						{
							type: 'button',
							style: primaryButtonStyle,
							disabled: saving,
							onClick: saveConfig,
						},
						saving ? t('保存中…') : t('保存'),
					),
					h('button', { type: 'button', style: buttonStyle, onClick: checkHealth }, t('检测连接')),
				),
			);

			const memoryView = h(
				'div',
				null,
				h(
					'div',
					{ style: { display: 'flex', gap: '10px', padding: '0 8px 4px' } },
					...['L3', 'L2', 'L1', 'L0'].map((layer) =>
						h(
							'button',
							{
								key: layer,
								type: 'button',
								style: { ...linkButtonStyle, fontWeight: memory.layer === layer ? 600 : 400 },
								onClick: () => loadMemory(layer, memory.query),
							},
							layer,
						),
					),
				),
				memory.counts
					? h(
							'div',
							{ style: { ...mutedStyle, padding: '0 8px 4px' } },
							msg(
								`Hub 记录的计数（可能滞后）：L0 ${memory.counts.L0_messages ?? 0} · L1 ${memory.counts.L1 ?? 0} · L2 ${memory.counts.L2 ?? 0} · L3 ${memory.counts.L3 ?? 0}`,
								`Hub counters (may lag): L0 ${memory.counts.L0_messages ?? 0} · L1 ${memory.counts.L1 ?? 0} · L2 ${memory.counts.L2 ?? 0} · L3 ${memory.counts.L3 ?? 0}`,
							),
						)
					: null,
				h(
					'div',
					{ style: { padding: '0 8px 4px', display: 'flex', gap: '6px' } },
					h('input', {
						style: { ...inputStyle, flex: '1 1 auto', fontSize: '11px' },
						type: 'search',
						placeholder: t('按语义检索这一层'),
						value: memory.query,
						onChange: (event) => setMemory({ ...memory, query: event.target.value }),
						onKeyDown: (event) => {
							if (event.key === 'Enter') loadMemory(memory.layer, memory.query);
						},
					}),
					h(
						'button',
						{
							type: 'button',
							style: linkButtonStyle,
							onClick: () => loadMemory(memory.layer, memory.query),
						},
						t('检索'),
					),
				),
				memory.loading ? h('div', { style: mutedStyle }, t('加载中…')) : null,
				h(
					'div',
					{ style: { maxHeight: '260px', overflowY: 'auto' } },
					...memory.items.map((item) =>
						h(
							'div',
							{
								key: item.id || `${item.createdAt}-${item.body.slice(0, 12)}`,
								style: {
									padding: '4px 8px',
									fontSize: '11px',
									borderBottom: '1px solid var(--dsw-alias-border-subtle, rgba(128,128,128,0.14))',
								},
							},
							h(
								'div',
								{ style: { opacity: 0.55, fontSize: '10px' } },
								`${item.role || 'memory'}${item.createdAt ? ` · ${String(item.createdAt).slice(0, 10)}` : ''}${
									typeof item.score === 'number' ? ` · ${item.score.toFixed(3)}` : ''
								}`,
							),
							h('div', { style: { lineHeight: '1.45', whiteSpace: 'normal' } }, item.body.slice(0, 240)),
						),
					),
				),
				memory.items.length === 0 && !memory.loading
					? h(
							'div',
							{ style: mutedStyle },
							selection ? t('这一层没有内容（L1/L2/L3 需要内核异步提炼后才有）') : t('先在列表里选一个专家'),
						)
					: null,
				memory.items.length > 0 && !memory.loading && (memory.total === null || memory.items.length < memory.total)
					? h(
							'div',
							{ style: { padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '8px' } },
							h(
								'button',
								{
									type: 'button',
									style: linkButtonStyle,
									onClick: () => loadMemory(memory.layer, memory.query, memory.items.length),
								},
								msg('加载更多', 'Load more'),
							),
							memory.total === null
								? null
								: h('span', { style: { fontSize: '10px', opacity: 0.55 } }, `${memory.items.length} / ${memory.total}`),
						)
					: null,
			);

			const listView = h(
				'div',
				null,
				...teams.map((team) =>
					h(
						'button',
						{
							key: team.teamId,
							type: 'button',
							style: {
								...rowStyle,
								fontWeight: teamId === team.teamId ? 600 : 400,
								background:
									teamId === team.teamId
										? 'var(--dsw-alias-bg-sunken, rgba(128,128,128,0.12))'
										: 'transparent',
							},
							onClick: () => {
								setTeamId(team.teamId);
								setAgents([]);
								loadAgents(team.teamId);
							},
						},
						team.name,
					),
				),
				configured === false
					? h('div', { style: mutedStyle }, t('未配置：点右上「设置」填 Hub 地址与 userkey'))
					: teams.length === 0
						? h('div', { style: mutedStyle }, t('没有取到团队，请检查连接设置'))
						: null,
				teams.length === 0
					? null
					: h('div', { style: { ...mutedStyle, marginTop: '4px' } }, t('Agent / 专家')),
				busy ? h('div', { style: mutedStyle }, t('加载中…')) : null,
				...visibleAgents.map((agent) =>
					h(
						'button',
						{
							key: agent.agentId,
							type: 'button',
							title: agent.description,
							style: {
								...rowStyle,
								opacity: agent.status === 'active' ? 1 : 0.5,
								cursor: 'pointer',
							},
							onClick: () => choose(agent),
						},
						agent.name,
						agent.description
							? h('span', { style: { display: 'block', opacity: 0.6, fontSize: '11px' } }, agent.description)
							: null,
					),
				),
				visibleAgents.length === 0 && !busy && teams.length > 0
					? h(
							'div',
							{ style: mutedStyle },
							agents.length === 0 ? t('该团队下没有 agent') : t('该团队下没有属于你的 agent，无法作为专家'),
						)
					: null,
				selection
					? h(
							'button',
							{ type: 'button', style: { ...rowStyle, opacity: 0.7, marginTop: '4px' }, onClick: clear },
							t('清除选择'),
						)
					: null,
			);

			return h(
				'div',
				{ style: { position: 'relative', display: 'inline-flex' } },
				chip,
				open
					? h(
							'div',
							{ style: panelStyle },
							healthLine,
							activityLine,
							header,
							view === 'settings' ? settingsView : view === 'memory' ? memoryView : listView,
							error ? h('div', { style: { ...mutedStyle, color: '#c0392b' } }, error) : null,
						)
					: null,
			);
		}

		return {
			inject: ['slots'],
			apply(ctx) {
				const locale = (() => {
					try {
						return ctx.get('locale');
					} catch {
						return undefined;
					}
				})();
				const readLang = (snapshot) => {
					const value = snapshot?.locale ?? snapshot?.language ?? '';
					return String(value).toLowerCase().startsWith('en') ? 'en' : 'zh';
				};
				if (locale !== undefined) {
					try {
						panelLang = readLang(locale.getSnapshot?.());
						locale.subscribe?.((snapshot) => {
							panelLang = readLang(snapshot);
						});
					} catch {
						/* locale is advisory: the panel falls back to Chinese */
					}
				}
				ctx.slots.inject('conversation.input.left', () =>
					ctx.slots.register(
						{
							name: 'conversation.input.left',
							id: 'agent-memory-expert',
							order: 10,
						},
						ExpertSelector,
					),
				);
			},
		};
	},
});