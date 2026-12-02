# Agent Memory 专家

把私有化部署的腾讯 agent-memory（Memory Hub）接进 DeepSeek Harness。

## 用法

1. 在对话框工具行左侧点「选择专家」，展开后点右上角「设置」，直接填 `Hub 地址`、`实例 ID`、`Userkey` 并点「检测连接」；保存后写入本 profile 的 `cordis.patch.yml`（也可以手改该行）。
2. 「设置」旁边的「返回列表」回到团队 / agent 列表，先选团队，再选 agent；选中的专家记录在当前会话上。未选择时按钮显示「请选择专家」，且不注入任何记忆——需要默认专家时把 `defaultAgentId` 填上即可。
3. 每轮对话开始时，Host 半侧按配置的 `layers` 检索该 agent 的记忆块（默认 `L3,L2`，与官方 proxy 一致——官方每轮只注入 L3 persona 与 L2 场景索引，L0/L1 改由工具按需取，以保护 prompt cache），把命中的记忆以 `<agent-memory>` 段落追加到该 step 的消息里。
4. 同一份团队资产还能按需取用：插件注册了 4 个只读工具 —— `am_knowledge_resources`（列出 wiki / code-graph 资源）、`am_knowledge_call`（先取该资源的工具清单，再执行 explore / search / callers / impact / read_page 等）、`am_skill_search`（检索技能）、`am_skill_read`（读技能正文）、`am_memory_search`（按需查 L1/L0 等分层记忆）。工具默认绑定当前会话选中的专家所在团队。

## 配置项

| 字段 | 说明 |
| --- | --- |
| `hubUrl` | Memory Hub 地址，例如 `http://memhub.example.com:8125`；留空则插件保持空闲 |
| `instanceId` | 实例 id，对应 `X-Tdai-Service-Id` |
| `userKey` | 该实例的 user key，对应 `X-Tdai-User-Key` |
| `defaultAgentId` | 会话未选择专家时使用的 agent id；留空则等用户在选择器里挑 |
| `injectMemory` | 关闭后只保留选择器，不注入记忆 |
| `writeMemory` | 打开后每轮结束时把该轮内容写回专家记忆块（插件默认关闭，本实例安装配置里已开启） |
| `writeAssistant` | 写回时是否带上助手回复（默认开；官方 tdai-memory 的 L0 是 user_query + assistant reply 成对写入） |
| `topK` | 每层最多取回的记忆条数（1–10） |
| `layers` | 每轮预注入的记忆层，逗号分隔，默认 `L3,L2`；需要更细的原文可加 `L1,L0`，或用 `am_memory_search` 按需查 |
| `timeoutMs` | 单次 Hub 请求超时 |
| `kernelUrl` | 内核 API 地址（知识库 / code-graph / 技能），默认按 Hub 主机名 + `8420` 推断；显式填写更稳妥 |
| `tools` | 是否注册上述资产工具（默认开） |
| `skillLearning` | 每轮结束后把该轮对话（用户消息 + 工具调用/结果 + 助手回复）写入内核 `/v3/skill/conversation/add`，让 agent-memory 归档会话并抽取技能（默认关） |
| `skillIndex` | 每轮把该专家绑定的技能目录注入上下文（默认开）；只靠 `am_skill_search` 时模型必须先猜到才有得搜 |
| `respectBindings` | 按 Hub「原子能力」里为该专家绑定的 wiki / code-graph / 技能收敛可用范围（默认开；读不到绑定就退回团队范围并在工具输出里注明） |
| `debug` | 是否写诊断日志（默认关） |

Host 半侧导出了 `z.object` 形式的 `Config`（`userKey` 标了 `role('secret')`），因此插件详情页也能看到同名字段的表单；字段保存走框架的 `configEditor`，写入后提示重启插件以重建内存状态。

## 需要配置哪些服务

AM 一套部署有四个服务，插件只用到其中三个，且只有两个需要填：

| 服务 | 本实例地址 | 插件是否用 | 配置项 |
| --- | --- | --- | --- |
| Panel UI（Memory Hub 控制面） | `:8125` | 用：`auth/verify`、`team/list`、`agent/list`、`chat-memory/*` | `hubUrl` + `userKey`（必填） |
| Core Gateway（记忆内核） | `:8420` | 用：`/v3/knowledge/list`、`/v3/skill/*` | `kernelUrl`（可留空，按 Hub 主机名 + 8420 推断） |
| Knowledge 知识服务 | `:8424` | 用：每个资源的 `/tools/list`、`/tools/call` | **不需要配**：地址由内核 `knowledge/list` 返回的 `service_url` 下发，一个实例可能有多个 |
| Proxy 客户端接入点 | `:8096` | **不用**：那条链路是把整轮 LLM 请求换到 AM，本插件走 Host 内直连 | 无 |

「检测连接」会分别探测这三个用到的服务，任何一项挂掉会在面板上直接点名。

## 边界

- user key 只存在 Host 进程里，浏览器侧只访问本机同源路由，不接触凭据。
- 记忆写入走 Hub 的 `chat-memory/import`（`writeMemory: true` 时启用）；官方 proxy 网关那条链路要求上游模型名在该实例的账号组里可用，本实例当前不满足，故未采用。
- 只允许选中自己的 agent（`owner_user_id` 必须等于当前 user key 的用户）；他人 agent 的选择请求返回 403 `NOT_YOUR_AGENT`，因为记忆块读写都会被 Hub 拒绝。
- 写回时会丢掉运行期注入的噪声文本（子 agent 完成通知、审批策略变更通知、计划任务消息、技能注入），否则这些模板文字会污染记忆。
- Hub 没有可用的按条删除路由（`chat-memory/clear` 恒返回 `BLOCK_NOT_FOUND`），写错的记忆只能在记忆管理界面清理。
- 团队与 agent 列表有缓存，默认 10 秒（`refreshMs`，最小 5000 毫秒）；选择器打开时按同一间隔自动刷新，但**设置页打开期间不刷新**，且后台刷新不会回写正在编辑的表单字段——否则会把手输的地址/key 冲掉。
- 技能自学习走内核 `/v3/skill/conversation/add`：每轮一次、按 session 严格串行、只在该会话选了专家时发送（团队与 agent 由专家提供）。内核按阈值（约 10 次工具调用或 40 KiB）归档后才会排入技能抽取任务，短回合返回 `ok` 而非 `archived` 属正常。
- 密钥与状态：userkey 存在 DSH credentials（`dsh-plugin-agent-memory/user-key`，记录 kind 为 `grant`），配置里的 `userKey` 只作 headless 兜底；面板保存密钥时会迁移进凭据库并把配置里的副本置空。会话选中的专家持久化在 `~/.dsh/agent-memory-selections.json`（0600），插件重载或应用重启后保留。
- 面板可观测：健康行下方显示最近一次召回（命中数 / 用到的层 / 耗时）、写回（字符数、是否带助手回复）与技能学习（status / 工具数）的结果；「记忆」页签按 L3→L0 只读浏览该专家的分层内容，可输入关键词做语义检索。Hub 返回的 `layer_counts` 会滞后，所以列表以实际返回为准。
- 记忆纠错：`am_memory_update` 用 Hub 的 `chat-memory/layer-update` 覆盖某一条记忆（先用 `am_memory_search` 拿 id）。Hub 没有删除接口，因此测试数据只能覆盖、不能删除。
- task 维度不适用：Hub 的 `chat-memory` 全部方法（team-assets / agent-fixed / layer / import / layer-update / search）都按 team+agent 作用域，没有 task 字段；`task/*` 是独立实体（任务 ↔ agent 关联），不参与记忆分区。所以本插件不做 task 选择。
- 资产工具只读：知识库 / code-graph 走知识服务的 `tools/list` + `tools/call`，技能走内核 `/v3/skill/*`；user key 只在 Host 里加进请求头，不进 prompt、不进浏览器。
- code-graph 是分支快照，需要某段代码此刻的精确内容时应读工作区源码；插件在工具描述里也这样要求模型。
- 插件自带 `GET /plugins/agent-memory/health`（回连 Hub 校验 userkey 并汇总团队 / agent 数）与 `POST /plugins/agent-memory/config`（保存设置）；两条路由都只接受回环地址来源的浏览器请求，跨站请求返回 403。
- 诊断日志写入 `~/.dsh/agent-memory-debug.log`（单个文件上限 256 KB），需 `debug: true` 才开启。

## 路由挂载时机

插件的浏览器路由不是在 `apply` 里直接注册的，而是走 `ctx.inject(['webServer'], …)` 的回调：web 服务在插件激活时不一定已经存在，早前直接 `ctx.get('webServer')` 会拿到 `undefined` 并静默返回，结果是插件进程活着、面板却一路 404/405（POST 落到静态兜底时是 405）。现在等服务就绪后挂载，服务被替换时也会重新挂载。调试日志里的 `routes-via-inject` / `routes-mounting` 可确认走的是这条路径。

## 资产范围（绑定）
- 绑定列表在**内核** `POST /v3/meta/agent-fixed-asset/list-with-detail`（头 `Authorization: Bearer <userkey>` + `x-tdai-service-id` + `x-tdai-user-key`）；面板网关同一组 action 返回 `501 NOT_IN_SCOPE`。
- 绑定为空表示该专家没挂任何资产；读不到绑定才退回团队范围，并在工具输出里注明。
- 技能目录随记忆一起注入：内核 `/v3/skill/listing {team_id, agent_id}` 已按绑定过滤，注入时截到 1800 字符。
