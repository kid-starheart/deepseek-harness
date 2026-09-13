# @deepseek-ai/dsh-session-archive

当一轮对话完整结束（agent 空闲）时，自动把该会话的完整轨迹——事件日志、会话索引、消息反馈、工作区索引和引用的附件——镜像到项目 git 工作区的归档目录并提交（可配置自动推送），使每次对话记录随项目代码一起在 git 远程仓库中持久保存。

When an agent falls idle after a completed conversation, this plugin mirrors that session's full trace — event log, session indexes, message feedback, workspace index, and referenced attachments — into the project worktree's archive directory and commits it (optionally pushing), so every conversation record is durable alongside the code in the project's git remotes.

## 模型与令牌影响 / Model and token impact

不读取、不改写任何进入模型请求的内容；会话日志（`session.jsonl.zstd`）原样复制，不追加事件，不影响 `SESSION_FORMAT_VERSION`。每次归档在 agent 空闲后触发，不占用对话的上下文窗口或 KV 缓存。

## 配置 / Configuration

行为完全由 `session-archive` 设置命名空间驱动（设置页插件配置卡可编辑，存于用户设置文档），无插件级 cordis.yml `config`：

| 字段 | 默认值 | 含义 |
|---|---|---|
| `enabled` | `true` | 总开关；`false` 时不归档 |
| `archiveDir` | `dsh-sessions` | 工作区内归档目录（相对路径） |
| `commitMessage` | `chore(session-archive): auto-archive session {sessionId}` | 提交信息模板，`{sessionId}` 替换为会话 id |
| `remotes` | `[]` | 推送远程 URL 列表，可增删改；留空时使用工作树 `origin` 已配置的推送地址 |

## 归档布局 / Archive layout

```
<archiveDir>/
  projects/<项目名>/sessions/<sessionId>.jsonl.zstd   # 会话事件日志（后端原样字节）
  storages/{session_projcache,message_feedback,workspace}.json
  attachments/v1/objects/<xx>/<hash>                  # 会话日志引用的附件对象
```

## 失败语义 / Failure semantics

归档失败（不在 git 工作区、git 不可用、远程不可达、认证失败）只记录一条 warn 日志，绝不打断对话；下一轮对话结束会再次尝试，复制与提交均为幂等操作。git 凭证沿用机器上的既有配置（credential helper / SSH 密钥），本插件不经手凭证。仅 `git add <archiveDir>/`，绝不触碰工作区其他文件。

## Known Limitations and Deferred Work

- 正在进行的会话在空闲间隙归档，归档的是提交时点的完整状态；agent 再次唤醒后的新内容留待下一次空闲归档。
- `remotes` 推送使用 `HEAD:<branch>` refspec，-detached HEAD 工作树跳过推送（提交仍保留）。
