# DSH 会话归档

本目录是 `~/.dsh/` 中全部项目 DSH agent 会话日志与索引的快照归档。会话日志是 JSONL 事件流的 zstd 压缩文件，记录了每个会话的完整对话与工具轨迹。

⚠️ 隐私提示：会话日志是逐字记录（含消息原文），可能含凭证、密钥或敏感内容。本仓库是私有仓库；如需公开，先逐个会话审查并脱敏。

## DSH 会话存储模型

DSH 采用集中式存储：所有项目的会话统一存在 `~/.dsh/sessions/` 下，按项目 cwd 分组（路径 `/` 转 `-`，两端加 `--`）。项目 git 仓库内不会有会话文件。

```
~/.dsh/sessions/
  --home-kidxx-git-deepseek-harness--/    本仓库（5 个会话）
  --home-kidxx-git-yo--/                   yo 项目（5 个会话）
  --home-kidxx-git-ai-free-key-hunter--/   hunter 项目（4 个会话）
```

## 目录内容

- `projects/<项目名>/sessions/`：各项目会话的 `session.jsonl.zstd` 事件日志，来自 `~/.dsh/sessions/--<项目路径转义>--/`。
- `storages/session_projcache.json`：会话索引（标题、goal、归档状态）。
- `storages/message_feedback.json`：消息反馈记录。
- `storages/workspace.json`：Web 工作区索引。
- `attachments/v1/objects/`：会话引用的附件对象（内容寻址存储），恢复时需与 storages 一并放回 `~/.dsh/attachments/v1/objects/`。

## 已归档会话（标题来自 projcache）

### deepseek-harness（本仓库）
| 会话 ID | 标题 |
|---|---|
| `session-dbcd80eb` | 排查 DeepseekHarness Gemini 模型配置问题 |
| `session-ef4d95dc` | 你是什么模型 |
| `session-ce70365d` | 帮我在readme文件里加下 restar.sh |
| `session-898b2aad` | 你是什么模型 |
| `session-64933fdf` | 我现在想修改deepseek-harness项目（搭建 GitHub + Gogs 双远程 + 会话归档） |

### yo
| 会话 ID | 标题 |
|---|---|
| `session-b15069dd` | yo项目初始开发 |
| `session-eac6781a` | 你好 |
| `session-3ee92611` | 你是什么模型 |
| `session-e9430c13` | 你是什么模型 |
| `session-b920b8df` | 你看下现在项目完成进度 |

### ai-free-key-hunter
| 会话 ID | 标题 |
|---|---|
| `session-1bf52bd0` | ai-free-key-hunter项目初始开发 |
| `session-e2da7a21` | 你是什么模型 |
| `session-74541f8d` | 你是什么模型 |
| `session-3d20dce5` | 你是什么模型 |

## 读取方式

```sh
# 解压查看某个会话（需要 zstd）
zstd -dc dsh-sessions/projects/<项目>/sessions/session-<id>.jsonl.zstd | head -50
```

## 恢复到本地 DSH

```sh
# 会话归位后即可在 DSH 里打开/继续
mkdir -p ~/.dsh/sessions/--home-kidxx-git-<项目路径>--
cp dsh-sessions/projects/<项目>/sessions/<session-id>.jsonl.zstd \
   ~/.dsh/sessions/--home-kidxx-git-<项目路径>--/<session-id>/session.jsonl.zstd
```

## 刷新归档

```sh
# 复制全部三个项目的会话并提交
declare -A M=( [deepseek-harness]=--home-kidxx-git-deepseek-harness-- \
               [yo]=--home-kidxx-git-yo-- \
               [ai-free-key-hunter]=--home-kidxx-git-ai-free-key-hunter-- )
for proj in "${!M[@]}"; do
  mkdir -p "dsh-sessions/projects/$proj/sessions"
  for d in ~/.dsh/sessions/${M[$proj]}/*/; do
    id=$(basename "$d")
    cp "$d/session.jsonl.zstd" "dsh-sessions/projects/$proj/sessions/$id.jsonl.zstd"
  done
done
cp ~/.dsh/storages/{session_projcache,message_feedback,workspace}.json dsh-sessions/storages/
cp -r ~/.dsh/attachments/v1/objects dsh-sessions/attachments/v1/ 2>/dev/null
git add dsh-sessions && git commit -m "chore: refresh DSH session archive"
```

注意：正在进行中的会话日志持续追加，快照是提交时点的截断状态。
