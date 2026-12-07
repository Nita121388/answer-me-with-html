# Answer me with HTML 离线升级包（{{VERSION}}）：安装说明，写给 AI agent

> 本文件写给执行安装的 AI agent，人也可以照着做。用户已经装过旧版，本包把本机的技能升级到 {{VERSION}}。请自主完成下面全部步骤：除第 1 步 Node 缺失或过旧时问一次，其余一律不提问；最后用一段话汇报。

背景事实，先读懂再动手：

- 本包不需要网络。技能自带单文件 CLI：`answer-me-with-html/scripts/am.mjs`，零外部依赖，需要 Node 20 或更高。
- 用户已经安装过一次。你的任务是**升级既有安装**，不是重装、不是装第二种方式。
- 包里 `更新说明.md` 是这一版改了什么，汇报时可以引用。

## 规则

- 只使用本包内容。不 clone、不 `npm install`、不 `npx`、不访问网络。
- 不安装第二种方式。同名的 skill 与 plugin 会加载两次、指令互相冲突：机器上已有什么方式，就升级什么方式。
- 升级前先把旧目录改名备份。不删除任何东西。
- 绝不改动用户数据目录 `~/.answer-me-with-html`：配置、生成过的页面、标注与回复记录都在里面。
- 每一步的命令放进一次 shell 调用，让用户尽量少确认。

## TODO

- [ ] 第 1 步：检查 Node.js
- [ ] 第 2 步：找到现有安装
- [ ] 第 3 步：备份并升级
- [ ] 第 4 步：验证
- [ ] 第 5 步：一段话汇报

### 第 1 步：检查 Node.js

```bash
node --version
```

v20 或更高就继续。缺失或过旧：停下，把对应命令给用户并问一次是否安装（Windows `winget install OpenJS.NodeJS.LTS`，macOS `brew install node`）。只有这一处允许提问。

### 第 2 步：找到现有安装

把命令放进一次调用，按结果决定走哪个分支：

```bash
ls -d ~/.agents/skills/answer-me-with-html ~/.claude/skills/answer-me-with-html ~/.codex/skills/answer-me-with-html ~/.cursor/skills/answer-me-with-html ~/.config/opencode/skill/answer-me-with-html 2>/dev/null; claude plugin list 2>/dev/null | grep answer-me-with-html
```

- 找到 skill 目录：记住路径，进第 3 步的 skill 分支。
- 只在 `claude plugin list` 里出现：记住这是插件安装，进第 3 步的插件分支。
- 什么都没有：把本包的 `answer-me-with-html/` 复制进**你在用的那个 agent** 的技能目录（你在 Claude Code 就用 `~/.claude/skills/`；其余 agent 用上面命令列出过的目录），然后进第 4 步。

### 第 3 步：备份并升级

skill 分支：

1. 旧目录改名：`<旧目录>` → `<旧目录>.bak-<今天日期，如 20261207>`。
2. 把本包的 `answer-me-with-html/` 整个目录复制到原路径。

插件分支（`claude plugin list` 有、但没有 skill 目录）：在 `~/.claude/plugins/` 下找到名字含 `answer-me-with-html` 的目录里的 `skills/answer-me-with-html`，同样先备份后覆盖。汇报里必须写明：这是插件管理的安装，下次 `claude plugin update` 会把它拉回上游版本；要长期用这一份 fork，建议改为 skill 目录安装（做之前先问用户）。

### 第 4 步：验证

```bash
node "<升级后的目录>/scripts/am.mjs" --version
```

必须打印 `{{VERSION}}`。再渲染一页自检：

```bash
node "<升级后的目录>/scripts/am.mjs" render - --no-open <<'EOF'
---
title: 升级自检
lang: zh
---
## A 通了
能渲染出这一页，就是升级成功。
EOF
```

自检页报错时：读错误信息，只修与本包有关的问题（比如目录复制不完整就重复制一次），修不好就带着完整错误进汇报，不要自己发明别的安装方式。

### 第 5 步：汇报（一段话）

说清五件事：

1. 升级了哪种方式（skill 还是插件）、在哪个目录。
2. 备份在哪个路径。
3. 用户接下来要做什么：新开 session；Claude Code 还要 `/reload-plugins`。
4. 验证结果：版本号、自检页路径。
5. 一条提醒：以后 `npx skills update answer-me-with-html` 或 `claude plugin update` 会拉上游 `QingYunA` 的版本，把这份 fork 覆盖掉。要留在这一份，就用本离线包再升一次。
