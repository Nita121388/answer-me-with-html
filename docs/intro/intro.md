---
template: doc
theme: paper
title: Answer me with HTML · 功能全览
subtitle: 一页看尽全部特色功能——本页由它自己渲染
icon: 🧪
file: intro
collapse: true
---

问一个问题，得到一页能读的说明页，而不是一堵文字墙。

这页是工具的自我介绍。它同时是一个活的示例：下面每一个板块，都在用它所讲的组件。右下角有 Reply 按钮，读到的批注和选择都会收进那条回复里。

## A 这是什么

```callout
模型只写一份 Markdown 草稿；布局、SVG 坐标、CSS 都由 CLI 计算生成。
```

约 50 ms 之后，你拿到一个单文件页面：

```kv cols=2
产物: 单文件 HTML，无 CDN、无网络字体，离线可开
耗时: 约 50 ms，从草稿到页面
模型写什么: 只有 Markdown，约 1/8 的 token
源稿在哪: 内嵌在页面里，点 Copy source 取回
```

## B 为什么不直接让 AI 写 HTML

可以，但模型写出来的大部分不是内容。实测 9 个页面，平均 4893 个 token，其中约 80% 是 SVG 坐标、CSS 和 HTML 标签。换成写草稿，同样的问题平均 612 个 token：

```chart bar unit=tokens
       | 直接写 HTML | 写草稿
平均输出 | 4893 | 612
```

```kv cols=2
等待时间: 31 s 对 12 s，快 2.6 倍
账单: 只降约 15%，每轮还有提示词等固定开销
```

少写就少等。页面质量不降：坐标是算出来的，不是猜的。

## C 从问题到页面

一次渲染的完整旅程：

```flow TB
(一个问题) -> Agent
Agent -> [Markdown 草稿]
[Markdown 草稿] -> {检查通过?}
{检查通过?} -> [修复草稿]: 警告
[修复草稿] -> {检查通过?}
{检查通过?} -> [(单文件页面)]: 通过
[(单文件页面)] -> 读者
读者 -> Agent: Reply 粘贴回去
```

草稿有错时，CLI 报行号、组件名和正确示例，模型一次改对。有警告的页面不会自动打开，改完用 `--replace` 重渲。

## D 十六类组件全览 {nest}

组件按信息形态分组。每一组下面就是活例，多数可以现场点。

### D1 流程与状态

```flow LR
改一块草稿 -> am patch --panel A
am patch --panel A -> 只重渲该板块
只重渲该板块 -> 写回原页面
```

`am patch` 只动一个板块，其余原样保留。上面这张图就是 `flow` 的样子。

读者与页面的互动是一个状态机。`state` 画状态迁移，自环、初始态、终态都支持：

```state
[*] -> 阅读
阅读 -> 批注: 选中一段文字
批注 -> 阅读: 点页面别处保存
阅读 -> 回复: 点 Reply
回复 -> 阅读: 消息已复制
```

### D2 静态结构

`er` 画实体关系（示意数据模型）：

```er LR
*Page
  title string
  theme UK
Panel
  id PK
  page_id FK -> Page
Remark
  anchor string
  text string
Page 1--* Panel: holds
Panel 1--* Remark: collects
```

`class` 画 UML 类图，含接口与继承：

```class
abstract Block
  +type: string
  +render(ctx): string
class Diagram
  +layout(): void
class KvBlock
class Flow
Flow --|> Diagram: extends
KvBlock --|> Block: extends
Diagram ..|> Block: renders as
```

### D3 接口与交互

`api` 写 HTTP / RPC 契约；字段带 `+` `-` `~` 标记时，页面出现 Before / Changes / After 开关：

```api
GET /pages/{file}
query
  lang string optional | 界面语言
response 200 Page
  html string required | 单文件页面
response 404 Error
  message string required
```

`sequence` 画多方消息往来，`num` 给消息编号：

```sequence num
participants: 提问者, Agent, am CLI, 浏览器
提问者 -> Agent: 一个问题
Agent -> Agent: 写 Markdown 草稿
Agent -> am CLI: am render draft.md
am CLI -> 浏览器: 打开单文件页面
提问者 -> 浏览器: 批注、选选项
浏览器 --> 提问者: Reply 汇总成一段消息
提问者 -> Agent: 粘贴回去
```

### D4 结构与数字

`tree list fold` 画目录，读者可以点节点折叠。下面是本仓的真实结构：

```tree list fold open
src/
  cli.js | render · patch · video · export · lint · config · serve · clean
  parse.js | 草稿解析
  render.js | 页面渲染
  lint/ste.js | STE 写作检查
  templates/ | sheet · doc · canvas · video
  themes/ | paper · blueprint · shadcn，另可装目录主题
  video/ | 讲解视频渲染
  runtime/ | 页面内的无依赖交互
skills/answer-me-with-html | agent 技能与单文件 CLI
examples/ | TCP · contracts · architecture 深度示例
```

`timeline` 画历史。本 fork 的版本线：

```timeline
2026-11-18 | 合并上游 v0.6.1 | 53 个提交进 fork
2026-11-24 | v0.7.0 | 可折叠树与行级批注
2026-11-28 | v0.8.0 | 合并上游 0.6.2 至 0.6.4
2026-12-07 | v0.8.1 | 合并上游 0.6.4 后九个提交
2026-12-08 | v0.8.2 | icon 漏写时兜底
```

`chart` 从数字表直接画图，B 段的对比图就是。`limits` 画数值对上限：

```limits
程序句 | 13 / 20 | 词 | 本页通过
叙述句 | max 25 | 词
名词串 | 4 / 3 | 词 | over
```

### D5 文与码

`annot` 给句子逐段加注：

```annot
# 项目的一句话
把 [Markdown 草稿]{只写内容，不写样式} 变成 [单文件、离线可用的说明页]{SVG、CSS、标签由 CLI 生成}。
> 两段各带一条注，重叠的注自动换行
```

`steps` 把图和真实代码连起来。点下面的步骤条，或点代码行号，高亮随之联动：

```flow LR
解析 -> 主题 -> 检查 -> [(页面)]
```

```steps
解析 55: 草稿读进来，frontmatter 与正文分开
主题 56-61: 主题校验，auto 在这里落成具体主题
检查 63-68: 按语言跑 STE 检查，strict 模式警告即失败
页面 71: path:line 引用随后校验
```

```js src=src/render.js lines=53-71
```

### D6 表格与决策

表格写 `ok` / `no` / `warn` 得到徽章；`{table sort filter}` 给表头排序和筛选框。这张就是全部十六类的索引：

| 组件 | 适合的信息 | 本页在哪 |
| --- | --- | --- |
| flow | 调用链、架构、分支 | C 段管线、D1 补丁流 |
| state | 状态机、生命周期 | D1 读者状态机 |
| er | 实体、字段、关系 | D2 |
| class | 类、接口、继承 | D2 |
| api | 接口契约与变更 | D3 |
| sequence | 多方消息往来 | D3 |
| tree | 目录、模块、分类 | D4、I 段 |
| timeline | 历史、阶段 | D4、I 段 |
| limits | 数值对上限 | D4 STE 指标 |
| chart | 柱、折线、饼 | B 段对比图 |
| annot | 逐段注句 | D5 |
| steps | 图码联动、分步讲解 | D5 |
| kv | 元数据、标题栏 | A 段 |
| callout | 结论、提示、警告 | A 段开头 |
| ask | 让读者做决定 | 本段下方 |
| html/svg | 兜底，原样嵌入 | D 段父板块 |

{table sort filter}

`ask` 让读者在页面上做选择，Reply 会收走。试一下：

```ask
看完这些组件，你想先在哪个真实问题里试？
* flow | 架构、请求路径、模块关系
- state | 生命周期、状态迁移
- tree | 目录、分类、组织结构
- steps | 一段代码的走查
```

## E 读者能做什么

不用装任何东西，打开页面就能：

- **折叠**——本页每一块的标题头都能点开收起，滚动位置不跳
- **批注**——打开工具栏的标注开关，选中任意文字写一句；点段落、列表或表格能整块批注
- **Reply**——右下角按钮，把批注和选项汇成一段可粘贴的消息
- **Export**——工具栏菜单：复制成图、下载 PNG、存 PDF
- **图片放大**——点任意图片进查看器，缩放、平移、Esc 关闭
- **主题与明暗**——工具栏一键切换，本页默认 paper
- **多语言**——简体、繁体、英文、日文界面

## F 写稿侧的保障

- **真实代码**——`src=` `lines=` 引用文件，CLI 读行，不靠模型转述。D5 引的是渲染器，这里是解析器读 frontmatter 的真实代码：

```js src=src/parse.js lines=17-24
```
- **引用校验**——正文里的 `src/render.js:53` 这样的路径加行号，渲染时逐个核对，文件不存在或行号越界会警告
- **STE 写作检查**——借鉴 ASD-STE100 的规则：句子长度、被动语态、空泛词。默认只警告，`style: strict` 不过检查不出页面
- **三主题**——blueprint 工程图、shadcn 卡片、paper 长文；另有在线主题目录，`am theme add` 装入
- **四种模板**——sheet 网格板、doc 线性长文、canvas 无限板、video 视频

## G 视频模式

`am video` 把草稿渲染成 3Blue1Brown 风格的讲解视频：

```kv cols=2
配音: elevenlabs 云端，或本地命令行 TTS（edge-tts、piper 等）
产物: 网页播放器，或 --mp4 / --webm 视频文件
收益: 输出 token 约省 18 倍，速度快 12 倍
画面: 逐字排版、图形动画，由脚本驱动
```

## H 高频模式与运维

- **常开模式**——让 agent 每个回答都直接成页，不先给文字版
- **`am serve`**——本地起服务，`--lan` 局域网、`--tailscale` 仅限尾网，页面变成链接
- **`am config`**——自动打开、默认主题、输出目录等开关
- **`am clean`**——清理旧页面、视频与配音缓存
- **`am lint`**——只跑写作检查，不出页面

## I 本 fork 的增量

本仓在上游之外多出的能力：

```tree list fold
阅读体验
  全页折叠 | collapse: true 一键全页收起，长页变成目录
  面板拖动 | 读者自行重排板块，布局重算
  canvas 无限板 | 平移缩放的画布模板，面板可钉在坐标上
批注
  选中文字批注 | 拖选任意一段，写一句即存
  整块批注 | 点段落、列表、表格或树的整行
  回复带引用 | Reply 里带原文
代码与树
  代码折叠 | 长代码块收起只看头尾
  可折叠树 | tree fold，原生 details 实现
图片
  点击放大 | 任意图片进查看器，缩放平移
```

每一条都在这页上试得到：折叠就在标题头，批注在工具栏，树的折叠在 D4。

## J 安装与延伸

| 方式 | 做法 |
| --- | --- |
| 给 agent 装 | 让它读仓库里的 INSTALL.md 照做 |
| 一条命令 | `npx skills add QingYunA/answer-me-with-html` |
| Claude Code 插件 | `/plugin marketplace add QingYunA/answer-me-with-html` |
| 本机生产部署 | `D:\Apps\answer-me-with-html`，`update.cmd` 从本仓同步升级 |

延伸阅读：

- 组件语法：`am help <组件名>`；草稿格式：`am help format`
- 深度示例：仓库 `examples/`，TCP 握手、接口契约、架构图
- 主题目录：answer-me-with-html.com/themes/
- 本页源稿：仓库 `docs/intro/intro.md`，就是一份普通草稿

```callout
这页证明它自己：你刚看到的一切，来自一份不超过 600 行的 Markdown 草稿。
```
