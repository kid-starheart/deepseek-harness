# DSH 会话归档（本项目）

本目录是 `~/.dsh/` 中属于本项目（cwd 为 `/home/kidxx/git/deepseek-harness`）的 DSH agent 会话日志与索引的快照归档。会话日志是 JSONL 事件流的 zstd 压缩文件，记录了每个会话的完整对话与工具轨迹。

⚠️ 隐私提示：会话日志是逐字记录（含消息原文），部分会话可能含有凭证、密钥或其他敏感内容。本仓库是私有仓库；如需公开，先审查并脱敏。

## 目录内容

- `sessions/`：本项目 5 个会话的 `session.jsonl.zstd` 事件日志（DSH 会话根目录 `~/.dsh/sessions/--home-kidxx-git-deepseek-harness--/` 的副本）。
- `storages/session_projcache.json`：会话索引（标题、目标、归档状态；含其他项目条目）。
- `storages/message_feedback.json`：消息反馈记录。
- `storages/workspace.json`：Web 工作区索引。

## 已归档会话（按时间正序，标题来自 projcache）

| 会话 ID | 标题 |
|---|---|
| `session-dbcd80eb` | 排查 DeepseekHarness Gemini 模型配置问题 |
| `session-ef4d95dc` | 你是什么模型 |
| `session-ce70365d` | 帮我在readme文件里加下 restar.sh |
| `session-898b2aad` | 你是什么模型 |
| `session-64933fdf` | 我现在想修改deepseek-harness项目（搭建 GitHub + Gogs 双远程） |

## 读取方式

```sh
# 解压查看某个会话（需要 zstd）
zstd -dc dsh-sessions/sessions/session-<id>.jsonl.zstd | head -50
```

## 恢复到本地 DSH

```sh
# 将归档复制回 DSH 会话根目录后即可在 DSH 里直接打开/继续这些会话
mkdir -p ~/.dsh/sessions/--home-kidxx-git-deepseek-harness--
cp dsh-sessions/sessions/<session-id>.jsonl.zstd \
   ~/.dsh/sessions/--home-kidxx-git-deepseek-harness--/<session-id>/session.jsonl.zstd
```

## 刷新归档

每次想更新快照，重新执行复制并提交：

```sh
for d in ~/.dsh/sessions/--home-kidxx-git-deepseek-harness--/*/; do
  id=$(basename "$d")
  cp "$d/session.jsonl.zstd" "dsh-sessions/sessions/$id.jsonl.zstd"
done
cp ~/.dsh/storages/{session_projcache,message_feedback,workspace}.json dsh-sessions/storages/
git add dsh-sessions && git commit -m "chore: refresh DSH session archive"
```

注意：当前正在进行的会话会话日志持续追加，快照是提交时点的截断状态；新会话在完成后才会完整可见。
