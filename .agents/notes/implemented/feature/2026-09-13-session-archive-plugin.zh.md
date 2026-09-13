# Agent Note: 会话自动归档插件

Status: implemented

[English](2026-09-13-session-archive-plugin.md) | 中文

## 问题

用户要求每次对话完整结束后，自动把该会话的完整记录（会话日志、存储索引、附件对象）提交到当前项目的 git 仓库并推送到配置的远程，全程无需人工干预。此前该流程是手工脚本：对话结束后用 bash 复制 `~/.dsh/sessions` 下的 zstd 日志到 `dsh-sessions/` 目录再提交推送，既容易遗忘也不可复用。归档必须是逐字节的原始日志拷贝（私有仓库场景，不脱敏），并且要能在多 agent 并发空闲时安全串行化 git 操作。

## 决策

**一个 Host 函数插件监听 `agent/status` 的 idle 迁移作为唯一触发点。** `dsh-session-archive` 命名导出 `name`/`inject`/`apply`，inject 声明 `settings`、`sessionPersistence`、`sessions`。idle 事件携带的 `agent.session` 即归档对象；先 `ctx.sessions.flush(session)` 保证磁盘日志完整，再进入归档管线。无默认导出，避免 Loader 丢弃函数插件命名空间。

**设置驱动，schema 默认开启但远程列表默认为空。** `session-archive` 命名空间注册于 `dsh-settings`：`enabled`（默认 `true`）、`archiveDir`（默认 `dsh-sessions`）、`commitMessage`（含 `{sessionId}` 占位符）、`remotes`（默认 `[]`）。remotes 为空时回退到 worktree 的 `origin` push URL 列表——用户仓库已用 `pushurl` 多推配置表达双远程，插件不必重造；显式配置则逐个 URL 推送，支持任意 git 托管服务。不把任何具体 URL 硬编码进 schema 默认值。

**归档内容为四个物件的原始拷贝。** 会话日志按 `projects/<worktree 目录名>/sessions/<sessionId>.jsonl.zstd` 落位；三个存储索引 JSON（session_projcache、message_feedback、workspace）镜像到 `storages/`；附件通过解析原始日志文本中 `attachments/v1/objects/<xx>/<sha>` 引用去重拷贝。`readRaw` 仅在持久化后端声明 `supportsRawArtifacts` 时调用（jsonl 后端支持），失败降级为跳过附件且不影响日志归档。

**git 操作经按 worktree 串行的 promise 队列。** 并发空闲的多个 agent 可能共享同一 worktree；队列以 worktree 路径为键互斥 stage/commit/push，防止 `.git/index.lock` 冲突。commit 使用 `--no-verify` 且对「nothing to commit」竞态容忍（捕获后视为无变更）；push 逐远程独立尝试并收集成功列表，单个远程失败不阻断其他。detached HEAD 或 worktree 之外的会话跳过推送。

**设置卡复用 ui-settings-plugins 的 CardForm 机制。** `SessionArchiveCard` 注册在 `settings.plugin.item` 槽位（order 30），通过 `ctx.settingsScope.bind({namespace})` 读写。`remotes` 字段在卡内呈现为多行文本（每行一个 URL），由卡层 spec 在文本行与字符串数组之间转换；开关 `enabled` 呈现为 true/false 文本字段。中文产品文案、英文注释，遵循既有卡的结构。

## 曾考虑的替代方案

**在 agent-loop 里加 turn-end 钩子。** 不采用：AGENTS.md 禁止为新增行为修改 agent-loop；`agent/status` 是文档化的扩展点，goal-round-driver 已验证该消费模式。

**把会话日志序列化为可读 JSON 再提交。** 不采用：用户明确要求逐字节完整记录（私有仓库，含敏感内容不脱敏）；zstd 原文件直接拷贝既保真又与存储格式一致。

**把远程 URL 列表硬编码进插件 Config。** 不采用：URL 属于部署差异，schema 默认为空并回退 origin push URL，让 git 仓库自身的 pushurl 配置成为唯一事实源；设置卡提供编辑删除能力。

**每 worktree 一个归档锁文件。** 不采用：进程内 promise 队列足够（单进程 Cordis 应用），文件锁引入清理问题而收益为零。

## 结果

- git worktree 内每轮完成的对话都会在 worktree 分支上留下一个归档提交，并同步到每个已配置远程；会话日志、三个存储索引与每个被引用的附件对象都可以只凭仓库恢复。
- 归档失败不会打扰对话：每次派发只记录一条警告后退出，下一次 idle 迁移会自然重试。
- 未通过设置卡显式接入的仓库在插件进入 bundle 后也会开始产生归档提交；关闭只需改一个设置字段。

## 后续

- 插件目前只编入 web-app bundle；其他 bundle 需要时按 `cordis.patch.yml` + resolver manifest 依赖两处接线。
- 正在进行中的会话在每次 idle 都会归档一次快照（最后一次才完整）；README 已记录该限制。
