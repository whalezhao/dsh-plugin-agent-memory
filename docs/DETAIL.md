# Agent Memory 专家

把私有化部署的腾讯 agent-memory（Memory Hub）接进 DeepSeek Harness。

## 用法

1. 在对话框工具行左侧点「选择专家」，展开后点右上角「设置」，直接填 `Hub 地址`、`实例 ID`、`Userkey` 并点「检测连接」；保存后写入本 profile 的 `cordis.patch.yml`（也可以手改该行）。
2. 「设置」旁边的「返回列表」回到团队 / agent 列表，先选团队，再选 agent；选中的专家记录在当前会话上。
3. 每轮对话开始时，Host 半侧会用该 agent 的记忆块做检索（L3 / L2 / L1 / L0 依次尝试），把命中的记忆以 `<agent-memory>` 段落追加到该 step 的消息里，模型因此能看到专家的长期记忆。

## 配置项

| 字段 | 说明 |
| --- | --- |
| `hubUrl` | Memory Hub 地址，例如 `http://memhub.example.com:8125`；留空则插件保持空闲 |
| `instanceId` | 实例 id，对应 `X-Tdai-Service-Id` |
| `userKey` | 该实例的 user key，对应 `X-Tdai-User-Key` |
| `defaultAgentId` | 会话未选择专家时使用的 agent id；留空则等用户在选择器里挑 |
| `injectMemory` | 关闭后只保留选择器，不注入记忆 |
| `writeMemory` | 打开后每轮结束时把该轮用户消息写回专家记忆块（插件默认关闭，本实例安装配置里已开启） |
| `topK` | 每层最多取回的记忆条数（1–10） |
| `timeoutMs` | 单次 Hub 请求超时 |
| `debug` | 是否写诊断日志（默认关） |

Host 半侧导出了 `z.object` 形式的 `Config`（`userKey` 标了 `role('secret')`），因此插件详情页也能看到同名字段的表单；字段保存走框架的 `configEditor`，写入后提示重启插件以重建内存状态。

## 边界

- user key 只存在 Host 进程里，浏览器侧只访问本机同源路由，不接触凭据。
- 记忆写入走 Hub 的 `chat-memory/import`（`writeMemory: true` 时启用）；官方 proxy 网关那条链路要求上游模型名在该实例的账号组里可用，本实例当前不满足，故未采用。
- 只允许选中自己的 agent（`owner_user_id` 必须等于当前 user key 的用户）；他人 agent 的选择请求返回 403 `NOT_YOUR_AGENT`，因为记忆块读写都会被 Hub 拒绝。
- 写回时会丢掉运行期注入的噪声文本（子 agent 完成通知、审批策略变更通知、计划任务消息、技能注入），否则这些模板文字会污染记忆。
- Hub 没有可用的按条删除路由（`chat-memory/clear` 恒返回 `BLOCK_NOT_FOUND`），写错的记忆只能在记忆管理界面清理。
- 团队与 agent 列表缓存 5 分钟。
- 插件自带 `GET /plugins/agent-memory/health`（回连 Hub 校验 userkey 并汇总团队 / agent 数）与 `POST /plugins/agent-memory/config`（保存设置）；两条路由都只接受回环地址来源的浏览器请求，跨站请求返回 403。
- 诊断日志写入 `~/.dsh/agent-memory-debug.log`（单个文件上限 256 KB），需 `debug: true` 才开启。