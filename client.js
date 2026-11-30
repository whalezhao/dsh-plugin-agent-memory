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
				throw new Error('插件路由未就绪（404）：重新加载插件或刷新页面后重试');
			}
			if (!response.ok) throw new Error(payload?.error ?? `HTTP ${response.status}`);
			return payload;
		}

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
			const [health, setHealth] = React.useState({ state: 'idle', text: '连接未检测' });
			const [form, setForm] = React.useState({ hubUrl: '', instanceId: '', kernelUrl: '', userKey: '' });
			const [flags, setFlags] = React.useState({ injectMemory: true, writeMemory: false, skillLearning: false });
			const [refreshMs, setRefreshMs] = React.useState(10000);
			const [saving, setSaving] = React.useState(false);

			const loadState = React.useCallback(() => {
				let alive = true;
				json(`${ROUTE}/state?session=${encodeURIComponent(String(sessionId ?? ''))}`)
					.then((payload) => {
						if (!alive) return;
						setTeams(payload.teams ?? []);
						setSelection(payload.selection ?? null);
						setTeamId(payload.selection?.teamId ?? payload.teams?.[0]?.teamId ?? '');
						setConfigured(payload.configured !== false);
						if (Number.isFinite(payload.config?.refreshMs)) setRefreshMs(payload.config.refreshMs);
						if (typeof payload.error === 'string' && payload.error !== '') setError(payload.error);
						const current = payload.config ?? null;
						if (current) {
							setConfig(current);
							setForm({
								hubUrl: String(current.hubUrl ?? ''),
								instanceId: String(current.instanceId ?? ''),
								kernelUrl: String(current.kernelUrl ?? ''),
								userKey: '',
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

			const checkHealth = React.useCallback(() => {
				setHealth({ state: 'busy', text: '检测中…' });
				json(`${ROUTE}/health`)
					.then((payload) => {
						const agents = (payload.teams ?? []).reduce((total, team) => total + (team.agents ?? 0), 0);
						const down = (payload.services ?? []).filter((service) => service.ok !== true);
						setHealth({
							state: down.length === 0 && payload.ok !== false ? 'ok' : 'bad',
							text:
								down.length === 0
									? `已连接 · ${payload.user?.username ?? '未知用户'} · ${(payload.teams ?? []).length} 团队 / ${agents} agent`
									: `部分服务不可用：${down.map((service) => `${service.name}(${service.detail})`).join('；')}`,
						});
					})
					.catch((failure) => setHealth({ state: 'bad', text: `连接失败：${String(failure.message ?? failure)}` }));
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
						setView('list');
						setForm((previous) => ({ ...previous, userKey: '' }));
						// The Host restarts this plugin to apply an ordinary config field.
						window.setTimeout(() => {
							loadState();
							checkHealth();
						}, 1200);
						setHealth({ state: 'busy', text: `已保存（${(payload.saved ?? []).join(', ')}），正在重启插件…` });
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

			// Someone added to a team elsewhere (Hub console, another user) would otherwise keep
			// seeing the list from the moment this panel was first opened. Poll while the panel is
			// open; the Host caches with the same interval, so this costs one Hub round trip.
			React.useEffect(() => {
				if (!open) return undefined;
				const id = window.setInterval(() => {
					loadState();
					if (teamId !== '') loadAgents(teamId);
				}, Math.max(3000, refreshMs));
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

			const label = selection ? `专家：${selection.agentName}` : '请选择专家';
			const healthColor =
				health.state === 'ok' ? '#2e7d32' : health.state === 'bad' ? '#c0392b' : 'rgba(128,128,128,0.85)';

			const chip = h(
				'button',
				{
					type: 'button',
					title: selection ? `${selection.teamName} / ${selection.agentName}` : '选择 agent-memory 专家',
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
				h('span', { style: { fontSize: '11px', opacity: 0.6 } }, view === 'settings' ? '连接设置' : '团队 / 专家'),
				h(
					'button',
					{
						type: 'button',
						style: linkButtonStyle,
						onClick: () => setView(view === 'settings' ? 'list' : 'settings'),
					},
					view === 'settings' ? '返回列表' : '设置',
				),
			);

			const settingsView = h(
				'div',
				null,
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, 'Hub 地址'),
					h('input', {
						style: inputStyle,
						type: 'text',
						value: form.hubUrl,
						placeholder: 'http://memhub.example.com:8125',
						onChange: (event) => setForm({ ...form, hubUrl: event.target.value }),
					}),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, '实例 ID'),
					h('input', {
						style: inputStyle,
						type: 'text',
						value: form.instanceId,
						placeholder: 'default',
						onChange: (event) => setForm({ ...form, instanceId: event.target.value }),
					}),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, '内核地址（选填，默认 Hub 主机名:8420）'),
					h('input', {
						style: inputStyle,
						type: 'text',
						value: form.kernelUrl,
						placeholder: 'http://memhub.example.com:8420',
						onChange: (event) => setForm({ ...form, kernelUrl: event.target.value }),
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
						placeholder: config?.userKeySet ? `已保存 ${config.userKeyHint ?? ''}（留空不修改）` : 'sk-mem-...',
						onChange: (event) => setForm({ ...form, userKey: event.target.value }),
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
					h('span', { style: { fontSize: '12px' } }, '召回记忆并注入上下文'),
				),
				h(
					'label',
					{ style: { ...fieldStyle, display: 'flex', alignItems: 'center', gap: '6px' } },
					h('input', {
						type: 'checkbox',
						checked: flags.writeMemory,
						onChange: (event) => setFlags({ ...flags, writeMemory: event.target.checked }),
					}),
					h('span', { style: { fontSize: '12px' } }, '对话结束后写回记忆库'),
				),
				h(
					'label',
					{
						style: { ...fieldStyle, display: 'flex', alignItems: 'flex-start', gap: '6px' },
						title: '每轮结束后把该轮对话（含工具调用与结果）写入内核，agent-memory 归档后抽取技能；内核按阈值归档，短回合不会立刻产出技能',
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
						'把对话写回内核，用于技能自学习',
					),
				),
				h(
					'label',
					{ style: fieldStyle },
					h('span', { style: fieldLabelStyle }, '列表刷新间隔（秒）'),
					h('input', {
						style: inputStyle,
						type: 'number',
						min: 3,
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
						saving ? '保存中…' : '保存',
					),
					h('button', { type: 'button', style: buttonStyle, onClick: checkHealth }, '检测连接'),
				),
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
					? h('div', { style: mutedStyle }, '未配置：点右上「设置」填 Hub 地址与 userkey')
					: teams.length === 0
						? h('div', { style: mutedStyle }, '没有取到团队，请检查连接设置')
						: null,
				teams.length === 0
					? null
					: h('div', { style: { ...mutedStyle, marginTop: '4px' } }, 'Agent / 专家'),
				busy ? h('div', { style: mutedStyle }, '加载中…') : null,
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
							agents.length === 0 ? '该团队下没有 agent' : '该团队下没有属于你的 agent，无法作为专家',
						)
					: null,
				selection
					? h(
							'button',
							{ type: 'button', style: { ...rowStyle, opacity: 0.7, marginTop: '4px' }, onClick: clear },
							'清除选择',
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
							header,
							view === 'settings' ? settingsView : listView,
							error ? h('div', { style: { ...mutedStyle, color: '#c0392b' } }, error) : null,
						)
					: null,
			);
		}

		return {
			inject: ['slots'],
			apply(ctx) {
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