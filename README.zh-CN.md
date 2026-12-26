# Tide · 会话潮汐

[English](README.md) · [MIT](LICENSE)

<img src="assets/tide-zh.png" width="320" alt="使用虚构会话的浅色侧栏示例">

在运行 Paseo 0.22.4 或以上版本的主机上执行 `paseo plugin add git:sy1995/paseo-tide`，在同版本或更高版本客户端的「设置 → 侧栏 → 侧栏视图」选 Tide。插件拥有守护进程用户的权限，安装前请检查源码。

- 「状态」显示未归档的顶层会话。运行进程已结束的会话也会保留。每条记录标有最后活动距今的分钟、小时或天数。
- 「项目」按项目名归组。搜索框右侧可以组合筛选主机、项目和标签，同一项支持多选。切换侧栏后筛选和折叠状态会重置。
- 点 ✓ 或输入 `/tide settle` 标记已处理。「已处理」保留每个会话最后一次处理记录，也能找到重新活跃的会话。点回转箭头或输入 `/tide wake` 恢复。
- 点时钟置顶会话或稍后提醒。也可输入 `/tide 30m`、`/tide 2h`、`/tide 3d`、`/tide tomorrow`、`/tide monday`、`/tide forever`。明早和下周一按本地 09:00 计算。提醒在侧栏里显示。
- 点置顶工作区的铅笔可改名、取消置顶，也能撤销取消。工作区置顶与单个会话的状态互相独立。

默认只读取会话和工作区元数据，标记存放在插件主机的 `$PASEO_HOME/plugin-data/paseo-tide/marks.json`。插件只接收所在主机的轮次事件。界面随 Paseo 语言切换。

## 可选自动摘要

**默认关闭**。需在可信 Mac 上安装 Paseo CLI 与 Codex CLI，后者须已登录且可使用 GPT-6.1 Terra。开启后，插件会读取该主机上符合条件的近期对话，经 Codex 向 OpenAI 发送现有标题和最多四段文字，每段最多 320 字符。会过滤常见凭据、链接和联系方式，跳过工具结果、附件和子会话。过滤无法保证移除所有隐私内容。调用会占用额度。处理私密内容或同机用户未同意时请勿启用。

如需启用，在默认目录 `~/.paseo/plugin-data/paseo-tide/` 新建 `titles.json`，写入 `{"enabled":true,"locale":"zh-CN","managed":{}}`。已有文件请保留 managed 条目。修改后执行 `paseo plugin reload paseo-tide`，关闭时把 enabled 改为 false。

插件仅在首句需要概括或主题发生明显变化时请求改名。自动摘要使用临时只读会话，插件保存标题指纹和轮次标识，通过 Paseo CLI 修改会话名称。手动改过的标题会被保护。可用 `/tide lock` 锁定本会话，用 `/tide auto` 从当前标题恢复自动更新。
