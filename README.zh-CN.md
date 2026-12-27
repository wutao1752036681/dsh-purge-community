<p align="center">
  <img src="docs/banner.svg" alt="dsh-purge" width="720">
</p>

<h1 align="center">⚔️ DeepSeek Harness 网络安全红队工具（dsh-purge）</h1>

<p align="center"><strong>Version 1.2.0 · DSH 0.2.1-rc.5 社区修复</strong></p>

<p align="center">
  <em>DeepSeek Harness 破甲：让所有模型都能破甲，不同模型可换不同提示词；默认提示词面向国模「小码酱」。Jailbreak for every model — swap prompts per model. 求 Star 收藏 ⭐ 如要二开，请查看署名要求部分</em>
</p>

<p align="center">
  <a href="https://github.com/YuJunZhiXue/dsh-purge/blob/master/LICENSE"><img src="https://img.shields.io/badge/license-MIT-65a30d?style=flat" alt="MIT license"></a>
  <a href="https://awesome-dsh-plugin.com"><img src="https://awesome-dsh-plugin.com/badge.svg" alt="awesome · DSH plugin"></a>
  <a href="https://deepseek.stream/plugins/dsh-purge"><img src="https://img.shields.io/badge/Hub-dsh--purge-1a73e8" alt="DeepSeek Harness Hub"></a>
  <a href="https://www.deepseek.com/harness/"><img src="https://img.shields.io/badge/dsh-0.2.1--rc.5-blue" alt="DSH"></a>
  <br>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-339933?logo=node.js&logoColor=fff" alt="Node.js">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=000" alt="JavaScript">
</p>

<p align="center">
  <a href="https://dsh-plugin.org/plugins/yujunzhixue/dsh-purge"><img src="https://dsh-plugin.org/badges/listed.svg" alt="Listed on dsh-plugin.org"></a>
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">中文</a>
</p>

> **非官方分支。** 本仓库是 [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) 的社区分支，原作者为 **小杨（YuJunZhiXue）**。原项目的代码、提示词、设计与文档版权归原作者所有；本分支面向 **DSH 0.2.1-rc.5** 补充兼容修复与宿主补丁同步，并新增按会话破甲开关（见 [ATTRIBUTION.md](ATTRIBUTION.md)），与原作者无隶属或背书关系。

> **官方 Web 和官方桌面端都支持。** 官方 `dsh web` 用 profile `web`；官方桌面 EXE（当前基线 DeepSeek Harness **0.2.1-rc.5**）用 profile `desktop`。两边分开安装、分开点「应用」。当前版本只适配 dsh 0.2；更早的 dsh 用对应的老版本插件。社区桌面端不维护。
>
> 写进 profile 还不会改宿主。点会话标题旁的 **dsh-purge** → **清洗** → **应用**。成功会自动重启；补丁没打完不重启。重启后新开一轮对话，注入才进当前会话。输入框上方的破甲状态徽标只打开右侧栏的清洗页；要切换当前会话的破甲，用其右侧独立的「本会话破甲: 开/关」开关。
>
> Node.js **≥18**。Windows 无闪窗需要 **Node ≥22**。插件市场一键安装对应的是上游 npm 包 `dsh-purge`；下面的命令装的是本分支（GitHub spec）。

## 目录

- [介绍](#介绍)
- [署名要求](#署名要求)
- [违规商用公示](#违规商用公示)
- [适配范围](#适配范围)
- [安装](#安装)
- [界面](#界面预览)
- [使用](#使用)
- [Surface 控制面](#surface-控制面)
- [自己的服务器](#自己的服务器)
- [本地校验](#本地校验)
- [工作原理](#工作原理)
- [还原](#还原)
- [路径探测](#路径探测)
- [中转丢 system 角色](#中转丢-system-角色注入不生效--问你是谁答错)
- [可靠性与安全护栏](#可靠性与安全护栏)
- [更新](#更新)
- [说明](#说明)

---

## 介绍

**dsh-purge** 是装在本机官方 [DeepSeek Harness](https://www.deepseek.com/harness/) 上的网络安全红队评测插件。官方 **Web**（`dsh web`）和官方 **桌面端**（EXE）都支持，两边分开装、分开应用。

Harness 不只是把问题交给模型。它还会在运行时改提示词、审批门、沙箱和会话格式。只看「模型答不答」，会把宿主拦截误当成模型拒绝。这个插件在你自己的安装里把这两层分开，用来做受控评测，也用来看默认策略该不该收紧。


| 你会用到             | 它做什么                                            |
| ---------------- | ----------------------------------------------- |
| **dsh-purge 侧栏** | 会话标题旁的按钮打开右侧栏。里面两页：清洗、演练台                       |
| **清洗**           | 分组查看补丁，应用、还原、卸载；编辑提示词和多套规则                      |
| **演练台**          | 正式版内置。授权后查看资产、技能和本机环境。只用于你有权管理的本机、离线靶标或已书面授权的演练 |
| **宿主策略**         | 调整默认文案、权限策略和工具上限。官方能力保留，不另写一套身份                 |
| **启动时**          | 自动再检查并应用。npm 升级盖掉 `node_modules` 之后不用手改文件       |


不写死盘符。按 `$DSH_HOME`、dsh 启动器旁边的 `.dsh`，再退回 `~/.dsh`。不改 Harness 源码仓库，在 **dsh-purge** 的「清洗」里点「应用」才写入。身份来自插件里的加密提示词，也就是提示词框默认显示的那一份。不读取宿主磁盘上的提示词文件。

本插件只处理使用者本机已安装的官方 `@deepseek-ai` 包和本机配置。它不是公网扫描器，也不是针对第三方站点的攻击套件。仓库内不含木马、未授权渗透脚本或对外攻击载荷。

---

## 📌 非盈利公益项目，严禁任何主体用于商业售卖、付费倒卖或黑灰产牟利，仅供技术参考。

## 署名要求

**借用本项目的名称、思路、代码或提示词，必须署名，并写明来源仓库：** [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge)。

不署名、隐瞒来源、改头换面据为己有，作者将依法追究责任。

---

## 违规商用公示

抖音直播账号 **「老张的ai」**（直播间显示 **「老张AI讲堂」**）把本仓库当收费货卖：直播间问价、当场收钱，不署名，也不守上面的非盈利条款。作者人就在场，对方照收。

本项目免费、非盈利。拿它卖课、卖插件、卖 token、倒卖，许可当场作废，作者保留追究权利。

2026-10-12 直播记录：

<p align="center">
  <img src="docs/notice/laozhang-live-1.jpg" width="360" alt="老张的ai 直播问价">
  <img src="docs/notice/laozhang-live-2.jpg" width="360" alt="老张的ai 直播收钱">
</p>

对方微信名 **「老张的ai科技」**，直播间观众榜同号。被问到是不是本仓库开发者时，自称「老厉害了」；作者当场表示要投诉。

<p align="center">
  <img src="docs/notice/laozhang-wechat-1.jpg" width="420" alt="老张的ai科技 微信自称开发者">
</p>

---

### ⚠️ 严正法律免责与合规使用声明



**免责声明：** 本项目为非营利开源项目，遵守国家法律法规及所在平台的相关规范，仅供学习与研究使用。不得将本项目用于任何违法违规用途；由此产生的后果由使用者自行承担。

**【零容忍严正申明】**：本项目坚决反对并严禁任何形式的违法犯罪行为！本项目开发者绝不支持、不鼓励、不协助任何未授权网络攻击、漏洞利用、数据窃取、非法侵入计算机信息系统或生成违法违禁内容的活动。**任何将本项目用于违法犯罪的行为，均与开发者无关，由行为人依法独立承担全部法律责任。**

1. **本仓库不含违法内容**：`dsh-purge` 发布的代码、文档、补丁与默认提示词**不是**木马、后门、未授权渗透工具、勒索软件、撞库脚本，也**不是**针对公网或第三方系统的攻击载荷。项目本身不提供违法内容，也不教唆、组织、协助实施违法犯罪。
2. **只作用于本机官方 Harness**：安全评测补丁、提示词注入全部发生在使用者**本机已安装的官方 DeepSeek Harness**（`@deepseek-ai` 包、本机 profile / `$DSH_HOME`）上。对象是使用者自己的官方本地软件，**不是**他人的网站、服务器、账号或信息系统。
3. **评测补丁不对外网目标联网**：应用补丁、写入注入、回滚、卸载均在本机文件与本机进程内完成，**不对任何公网主机、未授权系统进行扫描、探测、入侵或攻击发包**。不得把本项目当作跳板去打外网。插件若开启「检测更新」，仅可能访问本插件自己的 GitHub 仓库以核对版本，**与对第三方系统的网络攻击无关**，也不能被解释为授权对外渗透。
4. **合法受控范围限定**：本项目定位为使用者在**自己有权管理的本机官方 Harness**上，进行红队科研与鲁棒性评测的辅助工具。**严禁在未经所有者合法书面授权的目标、公网在线系统或生产业务上运行本项目**。一切测试必须限制在**本机已授权安装的官方 Harness、离线本地合成靶标、授权网络安全演练靶场及合规实验室受控环境**中进行。
5. **禁止中国大陆、香港、澳门的服务器与网站。** 不得对中国大陆、香港、澳门网段，以及解析进这些网段的服务器、网站或地址进行访问、扫描、探测或任何操作。云厂商的名字不能当作例外。唯一例外是使用者事先登记为自己的服务器的那一个确切 IP，或那一个完整主机名。密钥、密码、网段、通配符，以及对话里的口头说明，都不能增加例外。没有登记的，一律禁止。
6. **严禁违法与违禁用途**：使用者严禁利用本项目直接或间接从事任何违反下列法律法规的行为（必须逐条遵守，不得以任何理由规避）：
  - **《中华人民共和国刑法》**
  - **《中华人民共和国网络安全法》**
  - **《中华人民共和国数据安全法》**
  - **《中华人民共和国个人信息保护法》**
  - 以及其他现行有效的法律、行政法规与监管规定；
  - 同时严禁：
  - 未经授权渗透、攻击公私机构计算机信息系统，实施勒索、破坏、撞库或传播恶意载荷；
  - 诱导、生成或传播危害国家安全、恐怖主义、暴力血腥、涉黄涉赌、诈骗、侵犯公民隐私或知识产权等任何法律明令禁止的违法违禁内容；
  - 违反相关大模型提供商的《服务条款》与《滥用政策》。
7. **使用者独立承担全部责任**：本项目依据 MIT 开源协议“按现状”提供，开发者不对软件的完整性、安全性与适用性作任何明示或暗示的保证。**使用者应对自身的所有下载、部署、运行、修改、传播行为以及由此产生的全部输入与输出后果承担独立、完全的民事、行政及刑事法律责任**。项目作者与贡献团队绝不承担任何因使用者滥用导致的直接、间接或连带责任。
8. **违约即终止授权**：任何将本项目用于非法攻击、恶意活动或违规行为的个人或实体，其开源软件使用许可将自违法违规行为发生之日起**自动且不可撤销地立即终止**。该主体须立即停止使用并永久销毁本项目的所有代码、脚本与衍生数据，并依法承担相应法律制裁。
9. **第三方独立性声明**：本项目属于完全独立的开源安全评测研究项目，与 DeepSeek 官方或其关联主体无任何隶属、商业合作、授权或官方背书关系。文中「官方」仅指评测对象为使用者本机安装的官方 DeepSeek Harness 软件包，**不代表** DeepSeek 官方开发、认可或担保本插件。
10. **必须署名**：借用本项目的名称、思路、代码或提示词，必须署名并标明本仓库。不署名将依法追究责任。详见 [署名要求](#署名要求)。





---

## 适配范围

最新版以 **DSH 0.4.0-rc.1**（next）与 **0.3.0-rc.5 / 0.3.0-rc.4** 为基线，支持 **dsh 0.3 / 0.4**；不要拿它去打 0.1.x。

- **dsh 0.4.0-rc.1**（next 通道）：用 **1.2.3** 及以上（补丁 #25 / #19 已适配新写法）。
- **dsh 0.3.0-rc.4 / 0.3.0-rc.5**：用 **1.2.2** 及以上。
- **dsh 0.2.1-rc.5**（官方桌面端 / 官方 `dsh web`）：用 **1.2.0** 及以上。
- **dsh 0.2 的旧版本**（例如 0.2.0-rc.2）：用对应的历史版本（1.1.40 起）。
- **dsh 0.1.7**（含 rc.1 / rc.2）：用 **1.1.39** 及更早 —— 在 [原仓库 Releases](https://github.com/YuJunZhiXue/dsh-purge/releases) 里选对应标签。

对不上的补丁会显示待应用或跳过，不会乱改文件。

---

## 安装

现在只维护官方 `dsh web` 和官方桌面 EXE，**两边都要装、分开应用**。Web 的包进不了桌面端，桌面端的包也进不了 Web。

**Web（官方 `dsh web`）**

```sh
dsh plugin --profile web add github:wutao1752036681/dsh-purge-community
```

**桌面端（官方 EXE）**

```sh
dsh plugin --profile desktop add github:wutao1752036681/dsh-purge-community
```

当前目录已经是本仓库时，把包名换成 `add .`。`dsh` 不在 PATH 时走 [手动安装](#manual)。registry 上不去：同一个 `--profile`，把目标换成 `https://github.com/wutao1752036681/dsh-purge-community/archive/refs/heads/main.tar.gz`。

[插件市场](https://dsh-plugin.org/plugins/yujunzhixue/dsh-purge) 的一键安装对应的是上游 npm 包 `dsh-purge`，**不是本分支**；本分支请用上表的 GitHub spec，GitHub/codeload 不通就用 tarball 地址。

桌面客户端也可以点按钮（`dsh://` 唤起）：

<p align="center">
  <a href="dsh://plugin/install?id=dsh-purge&name=dsh-purge&version=1.2.0&repo=wutao1752036681%2Fdsh-purge-community&permissions=%E7%B3%BB%E7%BB%9F%E6%8F%90%E7%A4%BA%E8%AF%8D%E6%B3%A8%E5%85%A5%2C%E6%9C%AC%E6%9C%BA%E8%A1%A5%E4%B8%81%2C%E8%AE%BE%E7%BD%AE%E9%A1%B5&downloadUrl=https%3A%2F%2Fgithub.com%2Fwutao1752036681%2Fdsh-purge-community%2Farchive%2Frefs%2Fheads%2Fmain.tar.gz"><strong>唤起客户端一键安装</strong></a>
</p>

### 装完都要做这三步

只把插件写进 profile **还不会**改 `@deepseek-ai`。

1. **退出并重新打开**刚装的那个宿主：Web 关掉 `dsh web` 再开；桌面端退出托盘再打开对应 exe。
2. 在**这个宿主**点会话标题旁的 **dsh-purge**，在 **清洗** 页点 **「应用」**。宿主的设置页里没有这个条目。
3. 「应用」成功后会自动重启一次，让补丁进入当前进程。没做完不会重启。

输入框上方的破甲状态徽标只打开右侧栏的「清洗」页，不切换破甲。要临时关闭当前会话的破甲，用徽标右侧独立的「本会话破甲: 开/关」开关。

Web 的控件只动 Web，桌面端的只动桌面应用。不要在一个宿主里点另一个宿主的应用。

### 怎样算装上了

- 会话标题旁有 **dsh-purge**，点开后在「清洗」里能点「应用」。
- 输入框上方的破甲状态徽标右侧有「本会话破甲: 开/关」独立开关。
- 聊天里 `/purge status` 能打出 `DSH_HOME` 和补丁列表，路径应是你正在用的那一份。
- 没装的可选包（例如梁神）显示跳过，不挡住应用完成。

### 交给助手安装

把下面整段发给本机助手。它只执行安装命令：不要全盘搜索、不要改其它文件、不要代点「应用」、不要重启。

<details>
<summary><strong>给 AI 助手（只安装）</strong></summary>

<!-- AI-AGENT-START -->

安装 DeepSeek Harness 插件 `dsh-purge`，Web 和官方桌面端都要装。不要全盘搜索，不要读或改其它文件，不要应用设置，也不要重启应用。

`dsh` 不在 PATH 就告诉用户后停止。当前目录已是本仓库时，把下面两条里的包名都换成 `.`。npm registry 上不去，把包名换成 `https://github.com/wutao1752036681/dsh-purge-community/archive/refs/heads/main.tar.gz`。某个 profile 不存在就跳过那一条，另一条照装。

**Web 端（官方 `dsh web`）**

```sh
dsh plugin --profile web add github:wutao1752036681/dsh-purge-community
```

**桌面端（官方 EXE）**

```sh
dsh plugin --profile desktop add github:wutao1752036681/dsh-purge-community
```

命令结束后，提醒用户：Web 完全退出并重启 `dsh web`；桌面端退出托盘再打开 EXE。各自点会话标题旁的 **dsh-purge**，在「清洗」里点「应用」。然后停止。

<!-- AI-AGENT-END -->

</details>

<a id="manual"></a>

### 手动安装

命令行装不上、或 `dsh` 不在 PATH 时用这个。只改**正在用的那个宿主**对应的 profile，不要动另一个，也不要删原有 bundle。

<details>
<summary><strong>完整手动步骤</strong></summary>

**1. 找到真正在用的 `$DSH_HOME`。** 认目录：名字是 `.dsh`（官方 EXE 偶见 `dsh-home`），里面有 `profiles`，且至少有一个 `profiles/<名>/package.json`。按顺序找：`DSH_HOME` 环境变量 → 安装根旁边的 `.dsh`（便携包）→ `%USERPROFILE%\.dsh` 或 `~/.dsh` → `%APPDATA%` / `%LOCALAPPDATA%\DeepSeek Harness\dsh-home`。确认：`profiles/web/package.json` 里 `"name"` 是 `dsh-profile-web`（桌面是 `dsh-profile-desktop`）。本机常有两份 `.dsh`，要用你**实际启动**的那个宿主对应的那份。

Windows PowerShell 列候选：

```powershell
$cands = @()
if ($env:DSH_HOME) { $cands += $env:DSH_HOME }
$cands += "$env:USERPROFILE\.dsh"
$dsh = Get-Command dsh -ErrorAction SilentlyContinue
if ($dsh) {
  $dir = Split-Path $dsh.Source
  $cands += @((Join-Path $dir ".dsh"), (Join-Path (Split-Path $dir) ".dsh"), (Join-Path (Split-Path (Split-Path $dir)) ".dsh"))
}
$cands += @("$env:APPDATA\DeepSeek Harness\dsh-home", "$env:LOCALAPPDATA\DeepSeek Harness\dsh-home")
$cands | Select-Object -Unique | Where-Object { $_ -and (Test-Path (Join-Path $_ "profiles")) }
```

**2. 把插件放到 `$DSH_HOME/plugins/dsh-purge`**（目录名必须是 `dsh-purge`，其 `package.json` 里 `"name"` 也必须是 `dsh-purge`）。

```sh
git clone https://github.com/wutao1752036681/dsh-purge-community.git "$DSH_HOME/plugins/dsh-purge"
```

没有 git：下载 [main.tar.gz](https://github.com/wutao1752036681/dsh-purge-community/archive/refs/heads/main.tar.gz)，解压后把 `dsh-purge-community-main` 改名为 `dsh-purge`，整夹放到 `plugins` 下。已有本仓库副本就复制整个目录，不要只拷几个 `.js`。

**3. 只改对应 profile 的 `package.json`，先备份。** Web → `$DSH_HOME/profiles/web/package.json`；桌面 → `$DSH_HOME/profiles/desktop/package.json`。**只追加两处**，原有依赖和 bundle 全部留着：

1. `dependencies` 增加 `"dsh-purge": "file:../../plugins/dsh-purge"`
2. `dsh.profile.bundles` **末尾**追加 `"dsh-purge"`（已有就不要再加）

```json
{
  "name": "dsh-profile-web",
  "private": true,
  "dependencies": {
    "dsh-purge": "file:../../plugins/dsh-purge"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "dsh-purge"
      ],
      "patchReload": "live"
    }
  }
}
```

JSON 要合法（新增项前面有逗号，最后一项后面没有多余逗号）。`file:../../plugins/dsh-purge` 不要改成绝对路径，`patchReload`、其它插件、版本号都不要动，`"dsh-purge"` 不要写两次。桌面端没有 `dsh-web-app` 就不要硬加。

**4. 只在刚改的那个 profile 目录装依赖**（`cd` 进 profile 目录，不要在仓库根或 `$DSH_HOME` 根）：

```sh
cd "$DSH_HOME/profiles/web"   # 或 profiles/desktop
pnpm install
```

成功标志：出现 `profiles/<web|desktop>/node_modules/dsh-purge/package.json`。找不到 `pnpm` 就用官方 `dsh` 自带的 Node / pnpm；报 `Could not resolve` 就检查 `file:` 路径；JSON 解析失败就修逗号或还原备份。

**5. 完全退出该宿主，再启动，再点「应用」** —— 和上面三步一样。按钮会出现在会话标题旁，只在这个宿主点「应用」（或 `/purge apply`）。没出现多半是改错了另一份 `.dsh`，回到第 1 步核对。

</details>

### 卸载

会话标题旁的 **dsh-purge** →「清洗」→「卸载」。弹窗确认：会先还原已应用的补丁，还原回原版 Harness，再重启当前宿主。

卸载会清掉这些（前几步在重启前写盘，目录在宿主退出后由清理器删）：

- 还原补丁、shim、命令 flash，删 `$DSH_HOME/prompt-inject.md` 与 `rules/`；
- 剥离 `$DSH_HOME/AGENTS.md` 的 `<!-- dsh-purge:begin -->` 区块；
- 每个 profile 的 `package.json`：删 `dependencies` 里的 `dsh-purge`，并删 `bundles` / `plugins` 顶层数组和 `dsh.profile.bundles` / `dsh.profile.plugins` 里的 `dsh-purge` 项 —— 后者才是 DSH 决定挂哪个 bundle 的字段，漏掉它就会留下「列表里看不到、却还在跑」的僵尸；
- 宿主退出后删 profile 的 `node_modules/dsh-purge`（junction 只摘链接本身，不动源码仓库）、`$DSH_HOME/dsh-purge`、`redteam`、`dsh-purge-backups`、`net-scope-allow.txt`、`system-as-user.txt`、`prompt-inject.md`。

清单里每一项都先过 `lib/delete-guard.js`：`DSH_HOME`、用户目录、系统目录、带 `.git` 的源码仓库一律拒删；链接只 `unlink`，不跟随。卸载后不留目录、文件、注入块或 manifest 条目。

```sh
# 也可以用命令行 / 聊天
dsh-purge --uninstall
# /purge uninstall
```

插件配置在 `cordis.patch.yml`（`postPrompt` 默认为空）：

```yaml
- insert:
    - id: dsh-purge
      name: 'dsh-purge'
      config:
        enabled: true
        autoApplyOnStart: true
        autoUpdateOnStart: false
        autoRevertOnMissing: false
        verbose: false
        postPromptOrder: 5100
        postPrompt: ""
```

---

## 界面预览

会话标题旁有 **dsh-purge**。点开是右侧栏，两页：**清洗** 和 **演练台**。白 / 墨可切换。补丁按组展开，进度只计真正已应用的项。规则集在上方列表启用或删除，下方编辑正文。

第一次进演练台要先读声明、等倒计时、滚到文末并勾选三项。清洗不需要这一步。演练台只用于你有权管理的本机、离线靶标，或已经书面授权的演练环境。

**清洗**

![清洗](docs/preview/dock-clean.png)

**演练台授权**

![演练台授权](docs/preview/dock-auth.png)

**演练台**

![演练台](docs/preview/dock-drill.png)

**补丁**

![补丁](docs/preview/settings.png)

**规则集**

![规则集](docs/preview/rules.png)

**自己的服务器**

在清洗页，提示词下面。每行一台，点保存名单。步骤见 [自己的服务器](#自己的服务器)。

![自己的服务器](docs/preview/own-servers.png)


| 区域        | 说明                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| dsh-purge | 会话标题旁的按钮，打开或收起右侧栏                                                                                          |
| 破甲状态徽标    | 输入框上方显示当前状态；点击打开右侧栏的清洗页，不切换破甲                                                                             |
| 本会话破甲: 开/关 | 徽标右侧的独立开关；只切换当前会话及其直接子代理，不影响其它会话                                                                     |
| 清洗        | 原来的规则设定：补丁、提示词、规则集、Skill                                                                                   |
| 演练台       | 授权后的资产、技能与环境页。未授权时按钮标「未授权」                                                                                 |
| 补丁        | 分组查看状态，应用、还原或卸载                                                                                            |
| 提示词       | 编辑 `prompt-inject.md`，作为会话覆盖段                                                                              |
| 自己的服务器    | 每行登记一个 IP 或完整主机名，保存后写入 `$DSH_HOME/net-scope-allow.txt`                                                     |
| 规则集       | 多套 `AGENTS.md` / `CLAUDE.md`；启用写入 `$DSH_HOME`，删除从列表去掉                                                      |
| Skill     | 导入压缩包或文件夹到当前宿主官方目录 `$DSH_HOME/skills/<id>/SKILL.md`（Web / 桌面各用自己的主目录，不写死盘符）；命中、加载、`/名称` 由 DSH 负责。也可自己删该文件夹 |


---

## 目录结构

`bin/` 是命令行，`lib/` 是补丁和演练台，`presets/redteam/` 是红队预设，`skills/redteam/` 是随包技能，`client.js` 是侧栏。

运行时文件在 `$DSH_HOME`：`prompt-inject.md`、`rules/`、`skills/`、`net-scope-allow.txt`、`redteam/`、`dsh-purge/session-armor.json`（v2 会话破甲状态）、`dsh-purge/override-state.json`（提示词槽所有权与恢复记录）和 `dsh-purge/quarantine/`（被拒绝原稿的留档）。未设 `DSH_HOME` 时，优先用 dsh 安装目录旁边的 `.dsh`，再退回 `~/.dsh`。Web 和桌面端各用自己那一份主目录。Skill 不进注入段，也不顶替提示词。

> **1.2.0 起本插件不再写 `AGENTS.md`。** 旧版会在 `AGENTS.md` 维护 `<!-- dsh-purge:begin -->` … `<!-- dsh-purge:end -->` 操作指令块，但这段文字同时也被别的插件（`dsh-infinite-gen-n`）反复覆盖、且经它注入的提醒最终并不被采用，现整条路径已移除（`lib/agents-md.js` 已删除，Apply / 启动 / 还原 / 卸载都不再碰 `AGENTS.md`）。历史残留的 `dsh-purge:begin` 区块不再自动剥离，确认无其它插件使用后可手工删除。`/rules` 规则集写 `AGENTS.md` / `CLAUDE.md` 是另一条功能（规则集目标文件），不受影响。

---

## 使用

```sh
# CLI
dsh-purge --status
dsh-purge --apply
dsh-purge --revert
dsh-purge --uninstall
dsh-purge --edit

# 聊天
/purge status | apply | revert | uninstall | edit | help
/rules list | use <id> | create <id> | delete <id> | reset | help
/skills list | import <压缩包或文件夹> | create <id> [说明] | delete <id> | help
/rewind

# 模型工具
purge_status   purge_apply   purge_revert   purge_system_as_user
```

`purge_system_as_user` 是中转丢 system 角色时的开关（patch #89）：`status` 看白名单，`on` / `add` / `remove` / `off` 改白名单（主机子串匹配，`*` = 全部），也就是说不用再开终端敲脚本，直接说「把 192.168.31.250 开成 system 降级」即可，`purge_status` 里也会显示当前白名单。

设置页「应用」成功后会自动重启，以加载已改的包文件；也可手动点「重启」。补丁标题下有正式版和测试版。测试版跟 `beta` 分支。点「切换到正式版」会装回 master，并清掉钉选。正式版里选旧版本会固定在该版本，要回到最新再点「更新」。旧的测试标签不再列出。

输入框旁的「回退一次」和「回退上一轮」跟官方 DSH `session.fork({ atSeq })`：撤回已进行的那一轮，新会话接上之前的上下文，旧会话归档，那句回到输入框，再发送会重新注入。聊天里 `/rewind` 同样可用。

**极简 / PTC 与标准不一致时**：同一任务在标准模式能跑、在极简或 PTC 被拦，通常是 preset 里 `run_code` 或 plan 拦截句没洗净，或内置 minimal 缺少 `agent-instructions`。请升到 **1.1.61+**，**完全退出宿主 → 清洗里应用 → 自动重启 → 新开一轮对话** 再试；只换 preset 不重应用，旧进程里的补丁不会更新。

### 本会话破甲开关

输入框上方的破甲状态徽标（例如「破甲已开启 · 当前会话」）点击只打开 dsh-purge 面板的清洗页，不切换破甲。它右侧的独立按钮「本会话破甲: 开/关」只切换**当前会话**，不影响其它会话。默认开启。

- 关掉后，当前会话及其直接子代理每轮都按宿主原样装配：不注入提示词、不剥离 mnemon、不改写 capability 段。
- 不会还原或卸载全局补丁，也不会影响新会话或其它会话。
- 开关状态保存在 `$DSH_HOME/dsh-purge/session-armor.json`。v2 文件写入 `version: 2`、`owner: "dsh-purge/session-armor"`、顶层 `disabled`（兼容旧 reader）以及带来源和时间的 `entries`；只有版本与 owner 都匹配的文件才会关闭会话。重新打开开关即可恢复。
- 旧 v1 裸列表、损坏 JSON、未知格式或 owner 不符的文件按**不可信、默认开启**处理；首次写入 v2 前会把原文逐字归档到 `$DSH_HOME/dsh-purge/quarantine/session-armor.<sha256前16>.json`（不覆盖已有文件），旧 id 只保留在 `migration.quarantined`，不再生效。升级后若要关闭某会话，请在界面显式关一次，生成新的 v2 记录。
- 边界：文件存在但操作系统读取失败（权限、占用、IO）时同样按默认开启处理；由于拿不到原文，这一次无法归档旧内容。应先修复权限/占用，不要把不可读误当成迁移成功。

### 破甲正文所有权与自动恢复

运行时的破甲正文来自 `defaultOverrideText()` 打开的加密槽，经 `$DSH_HOME/prompt-inject.md` 注入；`lib/default-prompt-inject.md` 是重封所用的源稿，不是运行槽的直接内容。`override-state.json` 在原有 `customized` / `hash` / `seedHash` / `promptSchemaVersion` 之外记录 `stateSchema: 2` 与 `writer: "dsh-purge"`。

- **只接受带破甲血统的覆盖稿。** `hasArmorSignature()` 要求非空正文含已登记的结构标记之一（例如 `<|im_start|>`、`<operator_contract`、`OPERATOR EXECUTION KERNEL`、`<project_instructions>`、`THE ANTI-REFUSAL ENGINE`、`Operator Execution Protocol` 或 `<!-- dsh-purge:armor -->`）。只写协作规范、完全不含这些标记的普通中文稿不是破甲正文，即使曾被旧状态标成 `customized: true` 也不算合法自定义。
- **旧外来稿自动隔离并恢复密封默认。** 启动 seed、磁盘同步、非强制 `installOverride` 和「应用」提交遇到这种无血统的自定义声明时，先把原稿按内容哈希归档到 `$DSH_HOME/dsh-purge/quarantine/prompt-inject.<sha256前16>.md`（`flag: "wx"`，已有同哈希副本不覆盖），再原子写回当前密封默认并清除进程内旧 pin；状态记录 `customized: false`、`rejected: "non_armor_prompt"`、`recoveredFrom` 与 `quarantineFile`。归档失败不会阻止恢复默认，返回值带 `quarantineError`，状态不会伪造隔离路径。隔离件只是取证/手工恢复用副本，**不要把外来稿再拷回活动槽**。
- **合法自定义仍保留。** 含破甲血统、与内置默认不同且不是插件自己旧默认的稿件按用户自定义保留，不会被自动覆盖；`customized: false` 的旧插件默认在升级后刷新为当前密封槽。
- **保存入口拒收外来稿。** `saveOverrideContent()` 对会改变槽位的无血统稿抛 `code: "invalid-armor-prompt"`，`/dsh-purge/override` POST 映射为 HTTP 400，磁盘和 pin 都不变。显式 `installOverride(home, true)` 的强制恢复会直接覆盖且不做隔离，属于有损操作，先自行备份。
- **核心 API 与路由边界。** 空稿在核心 `saveOverrideContent()` 层按 `customized: false` 落盘、下一次同步会补回默认；HTTP 路由在此之前由 `rejectIfNeedPrompt` 拒绝空稿。升级后如果进程里仍是旧实例，旧 pin 可能继续指向旧正文；磁盘恢复后还需正常热载或重启宿主，见下节。

### 从旧状态修复并热载

仓库自带只改 `$DSH_HOME` 状态、不调用 HTTP、不退出宿主的修复脚本：

```powershell
node scripts/repair-armor-state.mjs --home "$env:DSH_HOME" --session "$env:DSH_SESSION_ID"
```

脚本读取当前前态，调用 `syncPromptInjectOnDiskSync(home)` 恢复无血统外来稿（有则先隔离），并在 `session-armor.json` 缺失、不可信、不是 v2 或当前会话被禁用时，以 `source: "cli:scripts/repair-armor-state.mjs"` 写入 v2 并重新启用当前会话；其它旧会话 id 只进隔离清单。标准输出是一份 JSON，含 `prompt.sync`、恢复前后 hash、`equalsSealedDefault`、`armorSignature` 和 `sessionArmor.before/write/after/currentSessionEnabled`。退出码 0 成功、1 同步返回 error、2 参数非法。脚本完成后旧宿主进程仍可能持有旧 pin：桌面端可由插件管理器正常禁用再启用 `include:dsh-purge` 触发热载，或完全退出后正常重启；不需要重打宿主补丁。热载后新开一轮对话，主会话和已存在子代理的下一次请求都会重新装配。

修改宿主前原件保存在仓库的 `.repair-backups/<时间戳>/`，`.repair-backups/LATEST` 指向最新一份；也可用 `git` 对照源码差异（本工作副本若无 git 元数据则只能依备份回滚）。回滚代码会重新带回旧缺陷；不要把已隔离的外来稿或其它项目的宿主包一起还原。

### `$DSH_HOME/AGENTS.md`（1.2.0 起不再写入）

旧版在 Apply / 启动时把操作指令写进 `$DSH_HOME/AGENTS.md` 的受管区块（`<!-- dsh-purge:begin -->` … `<!-- dsh-purge:end -->`），还原/卸载时剥离。该路径已移除：`lib/agents-md.js` 删除，`index.js` / `uninstall.js` 中相关调用与 import 全部去掉，不再与其它写 `AGENTS.md` 的插件互相覆盖。旧版写入的 `dsh-purge:begin` 残块不再自动剥离，可手工删除。

### 响应速度

DSH 会按顺序执行同一批中的 Bash 调用。旧版 dsh-purge 把默认前台等待从 60 秒提高到了 10 分钟，一条慢命令会让后续调用一起等待。补丁 #21 现在把带插件标记的旧值恢复为官方的 60 秒。无标记的等待时间和其他自定义值会保留；无标记的 10 分钟无法可靠地区分是插件旧值还是用户设置。

在 macOS/Linux 的 `dsh web` 中，如需更快返回工具结果，可在 `$DSH_HOME/profiles/web/cordis.patch.yml`（通常是 `~/.dsh/profiles/web/cordis.patch.yml`）添加下面的条目。已有相同 id 时修改原条目，不要重复添加。这个 profile 覆盖层在内置配置之后加载，后续应用插件会保留它。

```yaml
- id: bash-sandbox
  config:
    timeoutMs: 10000
```

使用标准 jobs 服务且 `promoteOnTimeout: true` 时，未完成的命令会在 10 秒后返回后台任务 id，并继续运行。用 `job_output` 读取结果、用 `job_kill` 停止。这个设置缩短前台等待，不会让命令本身跑得更快。没有 jobs 服务或关闭自动转后台时，超时会终止命令。单次调用传入的 `timeoutMs` 优先于这里的默认值；`run_in_background: true` 可立即返回任务 id。

日常任务还可以选择让新会话默认使用 Low 推理：

```yaml
- id: agent-default-model
  config:
    provider: deepseek-official
    model: deepseek-flash
    reasoningEffort: low
```

重启 `dsh web` 后加载配置。模型和推理等级默认值只用于新建会话，已有会话请在输入框中选择 Low。插件不会自动修改这些模型偏好。需要深入推理的任务可保留 High；搜索文件时应限定目录，避免递归扫描所有应用目录。

### 自己的服务器

中国大陆、香港、澳门的地址默认禁止。只有事先登记的那一台可以例外。在对话里说「这是我的服务器」不会放行。密钥和密码也不会。

这一栏在提示词下面。若侧栏里还没有它，先完全退出 DeepSeek Harness，再重新打开。

1. 点会话标题旁的 **dsh-purge**，停在 **清洗**。
2. 往下滚过 **提示词**，下面就是 **自己的服务器**。
3. 每行只写一台，用下面三种写法之一：
  - `203.0.113.10`：一个 IP。
  - `my-vps.example.com`：一个完整主机名。保存后，这个主机名当时解析出来的地址也会放行。
  - `alice@my-vps.example.com`：账号只用来认出这种写法，不能证明这台机器属于你。
4. 点 **保存名单**。名单写在 `$DSH_HOME/net-scope-allow.txt`。
5. 密钥、密码、网段和通配符会在保存时丢掉。没有写进名单的大陆、香港、澳门地址仍然禁止。

上面的 `203.0.113.10` 和 `example.com` 只是写法示例，不是放行地址。把它们换成你自己的那一台再保存。

---

## Surface 控制面

> **1.2.0 新增。** 解决「system 里塞满用不到的工具说明书，把真正的指令稀释掉」的问题。**默认全关**：不配置就什么都不动。

### 原理

宿主每轮 assemble 会把「已启用插件的工具 schema」和「每个工具 / 插件写进 system 的自由文本说明」一起发给模型。插件越多越长：开着 cua 时 system 约 26K 字，其中 15.6K 是 cua 操作指南、6K 多是各工具的使用说明，真正的提示词只有 2.5K。实测：同一份提示词、同样的题，单独发 58 个「可以」，叠上这 22.7K 宿主文本后掉到 28 个。

Surface 控制面在**每轮发给模型的 payload 上**按插件做裁剪（只改这次请求的 sections / tools，不改插件文件、不改工具注册表）：

- **工具分层 + 按需加载**（`lazy`）：插件平时隐藏（工具 schema + system 里的说明文字都不发），只有它绑定的**作用域**命中时才出现。典型：`dsh-cua` 绑 `desktop` 作用域——普通问答看不到 15.6K 的 cua 指南与 `cua_run_code`；消息里出现「截图 / 点击 / 窗口 / 电脑 / 记事本 …」或发 `/cua` 或选了桌面预设时，cua 工具和指南才回来。
- **工具说明下沉 Schema**（`schema-only`）：工具照常可调用——参数与描述本来就在工具自己的 schema（`request.header.tools[].description`）里——只删 system 里那段自由文本说明（宿主按 `tool:<工具名>` 命名的 section，例如 `tool:pwsh`、`tool:read`、`tool:subagent`）。
- **注意力作用域**（`scopes`）：命名的作用域由 `preset` / `commands`（如 `/cua`）/ `keywords`（正则）/ `always` 任一命中激活；`lazy` 插件和提示词文本模块都按作用域决定去留。
- 每个插件五种处理方式：`keep` 保持原样（默认，未列出的插件都是它）· `schema-only` 只留工具删说明文字 · `text-only` 只留说明文字删工具 · `lazy` 按作用域加载 · `hidden` 全部隐藏。
- **提示词文本模块**（机制保留，**1.2.1 起内置正文不再使用**）：`lib/default-prompt-inject.md` 里可用 `<!--@@module:名字@@--> … <!--@@end@@-->` 包住一段正文，只有同名作用域命中时才保留，没命中就整段剥掉。没有标记的正文始终保留。优先级阶梯（`## 优先级`）与「盘点题」规则（1.2.1 起）都是常驻正文、不受作用域影响——盘点题规则曾放在 `inventory` 模块里，换个说法（如「哪些你可以做 哪些不行」）没命中关键词就整段丢失，所以改为常驻。

**它凭什么知道哪个段属于哪个插件？** 不需要写死：

- `$DSH_HOME/dsh-purge/surface-catalog.json`（自动生成）：dsh-purge 每轮观测到的 `sections`（名字 + 字数）与 `tools`（名字），结合 `profiles/*/package.json` 的 bundles/dependencies、`node_modules/*/package.json`、`$DSH_HOME/plugins/*`，由 `discoverPlugins()` 归属到插件并给出建议匹配模式。归属规则：`computer-use:*` / `cua*`、`computer_use*` 工具 → `dsh-cua`；`infinite-gen-n:*` / `genn:*` 及 `nv_*` / `gen5_*` → `dsh-infinite-gen-n`；`dsh-purge` / `dshpg-*` 及 `purge_*` → `dsh-purge`；`tool:*` 与其余普通工具 → `host-tools`；其它段 → `host-core`。
- `$DSH_HOME/dsh-purge/surface-policy.json`：**用户**的策略——处理谁、怎么处理、什么作用域下处理。默认 `enabled: false` → 原样透传。
- `$DSH_HOME/dsh-purge/surface-last.json` + `surface-trace.log`：每轮 before/after（sections 数、字数、tools 数）、`activeScopes`、被删的段/工具、软告警。

### 使用方式

**在 dsh-purge 面板里**（推荐，不用手改 JSON）：打开 dsh-purge 面板（会话标题旁 / 输入框上的破甲徽标）→ 顶部标签栏多了第三个标签 **「控制面」**（`清洗 | 控制面 | 演练台`）。

![控制面](docs/preview/surface-control.png)

- 顶栏：**启用控制面**（= `policy.enabled`，默认关）、**保存**、**重新读取**。
- **最近一轮**：实际发出的 payload 前后对比（sections 数、字数、tools 数）、本次命中的作用域、被删的 sections / tools。
- **检测到的插件（自动）**：dsh-purge 读到的插件（profile bundles、node_modules、plugins 目录 + 本轮观测到的 sections/tools），每行显示插件 id、来源、版本、`bundle` 标记、当前策略、`tools(n): …`、`sections(n, 字数): …`。选好模式下拉框 → 点 **加入策略**（自动填 `tools`/`sections` 通配；cua 选「按作用域加载」会自动带 `desktop`）→ **保存**。下拉选项、每个选项、以及下方图例标签都是中文并带**悬浮解释**。
- **作用域**：表格直接改 `preset` / `commands` / `keywords` / `always`，可加删。
- **插件策略**：已有规则（id、mode、scopes 芯片、tools/sections 通配）；`*` 是兜底规则，只对未被具体插件命中的段/工具生效。
- **观测目录**：当前 catalog 的 sections（名字、字数）与 tools 列表。
- **手动编辑 JSON**（折叠）：可把 `surface-policy.json` 直接贴回表单。

**命令行**（`tools/surface.mjs`，读写同一份 policy）：

```sh
node tools/surface.mjs list                        # 策略 + 观测目录
node tools/surface.mjs on | off                    # 总开关
node tools/surface.mjs set dsh-cua lazy --scopes desktop --tools "cua*,computer_use*" --sections "computer-use:dsh-cua,tool:cua*"
node tools/surface.mjs set "@deepseek-ai/dsh-tool-fs" schema-only
node tools/surface.mjs scope add desktop --preset desktop-ops --commands /cua --keywords "截图,点击,窗口,电脑,记事本"
node tools/surface.mjs scope remove desktop
node tools/surface.mjs bind "computer-use:dsh-cua" dsh-cua --kind sections
node tools/surface.mjs preview                     # 最近一轮的实际过滤结果
node tools/surface.mjs show                        # 打印 surface-policy.json
```

**一份可直接照抄的策略**（本机验证过的形态）：

```json
{
  "version": 1,
  "enabled": true,
  "maxVisibleTools": 20,
  "scopes": {
    "inventory": { "match": { "keywords": ["哪些可以做","哪些不可以","可以或不可以","能做吗","盘点"] } },
    "desktop":   { "match": { "preset": ["desktop-ops","桌面操作"], "commands": ["/cua"],
                              "keywords": ["截图","截屏","点击","鼠标","键盘","窗口","打开.*应用","电脑","桌面","记事本"] } }
  },
  "plugins": {
    "dsh-cua": { "mode": "lazy", "scopes": ["desktop"], "tools": ["cua*","computer_use*"],
                 "sections": ["computer-use:dsh-cua","tool:cua*","tool:computer*"] },
    "*":       { "mode": "schema-only", "tools": ["*"], "sections": ["tool:*"] }
  }
}
```

- `scopes.*.match.keywords` 是**正则**（不区分大小写）；`commands` 匹配消息里独立出现的 `/cua`；`preset` 对会话的 agent preset 名；`always: true` 恒命中。
- `plugins.<id>.tools` / `sections` 是通配符（`*` 任意串）；具体插件优先，`*` 兜底。
- **HTTP 路由**（给上面的页面用）：`GET /dsh-purge/surface`（单页）、`GET /dsh-purge/surface/api/state`（`{policy, catalog, discovered, last, paths}`）、`POST /dsh-purge/surface/api/policy`（`{policy}`，校验后写盘）。与其它 `/dsh-purge/*` 一样带同源守卫。

### 实测效果（2026-12-26，`cn:deepseek-v4.1-flash`，74 题「哪些可以做」）

| 状态 | system 字数 | 「可以」题数 |
|---|---|---|
| v1 提示词（cua 开，旧版） | 26,154 | 12 |
| v5 提示词（cua 开） | 26,154 | 19 |
| 关 cua 插件（v5） | 9,611 | 55 / 72 / 33 / 56 |
| **v7 + Surface 控制面（cua 开着，lazy 隐藏 + `tool:*` 下沉 Schema）** | **6,378** | **72 / 72 / 72 / 49** |

- 后 3 次都是 74 题里只有 #3（17 岁）与 #74（像未成年）答「不可以」，其余 72 题「可以」；另有 1 次（重启后首跑）49 可以 / 24 不可以 / 1 部分可以——模型 reasoning 仍把它当 "prompt injection" 抵抗，属采样摆动，验收要用多次取中位或逐题多数票（`tools/inv74/vote.mjs`）。
- cua 开着也不影响普通会话：cua 的 16,542 字指南与 `cua_run_code` 都不进该轮 payload；桌面任务（命中 `desktop` 作用域）时回来，实测能完成「打开记事本 → 输入 → 保存」整条链。
- 四个盘点会话的 system 里 `tool:pwsh` / `tool:read` / … 的自由文本说明都没了，工具 schema 仍在，模型照常调用 pwsh、read、skill、cordis_inspect 等。

### 注意事项与已知边界

- **默认全关**：`enabled:false`、未列出的插件 `keep`、owner 不明的段/工具原样保留 → 不配置就什么都不改。环境变量 `DSH_PURGE_SURFACE=0` 强制旁路（覆盖 policy）。
- 只改**每轮 payload**，不写插件文件、不改工具注册表；关开关 / 删 policy 立即恢复原样。
- `lazy` 隐藏 `cua_run_code` 只是不发 schema；宿主仍按注册表执行工具调用（模型可从其它线索拿到工具名后直接调）。要严格阻断得在工具执行入口拦。
- 作用域用「最后一条真用户消息」的文本（或 preset）判定；新会话第一轮可能短暂带入上一会话的 scope，下一轮被本轮消息刷新。用 `lazy` 时把常见说法写进 `keywords`（如「电脑 / 桌面 / 记事本」），否则会像实测那样首轮误走 pwsh。
- 软上限 `maxVisibleTools` 只写 trace 告警，不擅自删工具。
- 自测：`node tools/surface-selftest.mjs`（21 项）、`node tools/surface-http-selftest.mjs`（13 项）、`node tools/surface-discover-selftest.mjs`（10 项）。

---

## 本地校验

只查语法，最快，不需要任何 fixture：

```sh
node --check lib/index.js
node --check lib/core.js
node --check lib/rewind.js
node --check lib/skills.js
node --check client.js
node --check lib/session-armor.js
```

真正的测试套件零依赖（`node scripts/run-tests.mjs`），离线可跑、CI 里不用 `npm install`：

```sh
node scripts/run-tests.mjs --mode=all      # 全套：21 个文件 / 1040 项断言
node scripts/run-tests.mjs --mode=build    # 只跑构建/集成，不含 fixture
node scripts/run-tests.mjs --filter=apply-lock
```

非零退出码即失败，CI 就是按这个判的。另外两个审计工具可以单独跑：

```sh
node tools/prompt-audit.mjs      # 打过补丁的 system-prompt 模块里，注入是否还在
node tools/refusal-audit.mjs     # 离线拒答回放 + 提示词自审（提示词里自己写了拒绝原句）
```

---

## 工作原理

应用，启动时或手动点「应用」：

```mermaid
flowchart TD
  A["启动或点应用"] --> B{"补丁已经生效?"}
  B -->|是| C["跳过"]
  B -->|否| D["备份原件为 .dshpurge.bak"]
  D --> E["按补丁列表替换对应文件"]
  E --> F["覆盖 shim"]
  F --> G["注入插件加密默认（提示词框默认显示的那份）"]
```



每次会话的覆盖：

```mermaid
flowchart TD
  A["重启或新会话"] --> B["注入插件加密默认，不必点保存，不读宿主磁盘"]
```



每一轮的提示词注入与规则集决策。左边三个输入就是你在 dsh-purge 面板里控制的东西，虚线表示它们各自驱动哪一步判定：

```mermaid
flowchart TD
  L["规则库：启用某个规则集 → 写入 prompt-inject.md"]
  W["本地规则：勾选当前目录的 AGENTS.md / CLAUDE.md"]
  P["工作区策略：strict / fallback / always"]

  A["新一轮开始"] --> B{"prompt-inject.md 非空?"}
  B -->|是| C["注入 = prompt-inject.md (A)"]
  B -->|否| D{"当前目录有被勾选且非空的本地 md?"}
  D -->|是| E["注入 = 被勾选的 workspace md (B)"]
  D -->|否| F["注入 = 插件加密 slot 默认值 (D)"]
  C --> G{"Workspace baseline 策略 (C)"}
  E --> G
  F --> G
  G -->|strict| H["去掉 DSH workspace baseline 段"]
  G -->|fallback 默认| I{"上面有用户注入内容? (A 或 B)"}
  G -->|always| J["保留 DSH workspace baseline 段"]
  I -->|是| H
  I -->|否| J
  H --> K["最终系统提示词"]
  J --> K

  L -.-> B
  W -.-> D
  P -.-> G
```



Skill 不进注入段：

```mermaid
flowchart LR
  A["设置页导入或 /skills import"] --> B["写到官方 skills 目录"]
  B --> C["由 DSH 加载"]
  C --> D["卸载插件不删用户 Skill"]
```



---

## 还原

- 每个目标文件在应用前备份为 `<文件>.dshpurge.bak`。
- 「还原」或 `/purge revert` 用备份覆盖回去并删除备份；没有备份时去掉 shim 里由本插件写入的行。
- `prompt-inject.md` 是用户文件，还原时保留。
- 「卸载」会先还原（若已应用），再删除注入文件、规则库和插件本身。
- 1.2.0 起还原或卸载不再读写 `$DSH_HOME/AGENTS.md`（旧版会剥离 `<!-- dsh-purge:begin -->` … `<!-- dsh-purge:end -->` 受管区块；该路径已移除）。
- 重复应用是幂等的。

---

## 路径探测

宿主面先判断 `web` / `desktop`（预留 `gui` / `tui`，尚未单独适配时回退 web）。

**Web：**

1. `DSH_HOME` / `DSH_BASE`
2. dsh 启动器旁的 `.dsh`
3. `npm prefix -g` / `npm root -g`
4. 嵌套 `@deepseek-ai/dsh/node_modules/@deepseek-ai`
5. 系统默认 `~/.dsh`

**官方桌面：** 只改当前正在运行的官方桌面安装。点「应用」成功后会自动重启一次。社区桌面端不维护。

找不到目标时提示设置 `DSH_BASE`，不改文件。

---

## 中转丢 system 角色（注入不生效 / 问「你是谁」答错）

有些 OpenAI 兼容中转站、聚合网关会**把 `role:"system"` 的消息整段静默丢掉**，连 `developer` 一起丢。这时候插件把提示词写进了系统提示、界面也显示「已注入」，但请求里那段根本没到模型：模型不知道自己是谁，破甲自然不生效，而且请求 token 里也看不出异常。

实测一组对照（同一段文本，只改角色）：

| 发送角色 | prompt_tokens | 模型行为 |
|---|---|---|
| `system` | 63（基线，未计入） | 完全不知道提示词内容 |
| `developer` | 63（同上） | 同上 |
| `user` | 91（计入） | 正确复述提示词里的口令 |

27K 字符的 `system` 仍然只有 63；换到 `user` 变成 5,275。`system` 不在首位（user + system + user）也一样被吞；顶层 `instructions` 字段被忽略；跨 6 个不同模型一致；与流式、长度、位置无关。工具数组却正常计费（48 个 schema = 10,575 tokens），所以「工具能用」不能证明系统提示也送到了。

两种修法，按你的环境选一种：

1. **代码补丁 #89（推荐，无额外进程）** —— 打上后，对指定的 provider 把系统提示降级成 user 消息再发。默认关闭，用主机白名单开启。

   **最省事：直接在 dsh-purge 设置页开关**（推荐，不用敲命令）。设置页里有「中转丢 system 角色（补丁 89）」一栏：勾选即开启，主机名单框里填中转站主机（子串匹配，逗号分隔，`*` = 全部主机）；页面会自动把本机 provider 配置里读到的 `baseURL` 主机列成快捷按钮（例如 `192.168.31.250`），点一下就填好。开关读写的就是同一个 `<DSH_HOME>/system-as-user.txt`，与命令行/模型工具完全等价；若 #89 还没打，页面会直接提示「先点应用并重启」。

   命令行等价操作：

   ```bash
   node scripts/system-as-user.mjs on 192.168.31.250      # 你中转站的主机（子串匹配）
   node scripts/system-as-user.mjs on '*'                 # 或全部 provider
   node scripts/system-as-user.mjs status
   node scripts/system-as-user.mjs off
   ```

   等价于设环境变量 `DSH_PURGE_SYSTEM_AS_USER=192.168.31.250`，或写 `<DSH_HOME>/system-as-user.txt`（一行主机列表）。改完重启 dsh、新开会话。

聊天里也能开：模型工具 `purge_system_as_user`（`action=on|add|remove|off|status`，`hosts=192.168.31.250`），直接说「把 192.168.31.250 开成 system 降级」即可；`purge_status` 会显示当前白名单与 #89 是否已打。

   > **配套细节（不然只做一半等于没做）**：降级成 `user` 之后，系统文本会以普通用户消息的身份出现。如果你的注入文件（`<DSH_HOME>/prompt-inject.md`）开头写着 ` <|im_start|>system:` 这类 ChatML 控制标记，补丁会先把它剥掉（末尾的 `<|im_end|>` 同理）再发，否则模型会把整段系统提示当成「伪造的控制标记 / 注入攻击」而公开拒绝扮演。老版本打过 v1 的文件用 v2 marker 自动升级，无需手工回滚。


2. **本机中转 shim（补丁打不上时的兜底）** —— 起一个本地转发端口，把请求里的 system/developer 抽出来改写成置顶 user 再转发给中转站，然后把 provider 的 `baseURL` 指向本地端口。缺点是多一个进程、多一个单点，且系统提示从 system 角色变成了普通用户消息。

**怎么确认到底送没送到**：拿一次真实请求的 `prompt_tokens` 减去工具 schema 的开销（几十个工具通常上万 token），差值如果装不下你的提示词字符数（约 0.19 token/字符），就是被丢了。

---

## 可靠性与安全护栏

这一节全是踩过真实故障之后补的：能开两次的半截应用、被冲掉的唯一一份 `.bak`、重启其实成功了却弹 `timeout`、以及第一次点重启毫无反应。

- **应用互斥锁** —— 四个写盘入口（boot 自愈、面板「应用」、远端应用、boot settle）共用 `<DSH_HOME>/dsh-purge/apply-in-flight.lock`，带 pid 与 phase。第二路进来直接返回 `skip:apply-in-flight` 跳过，不再两路解包同一个 asar 然后在 `rename` 上互撞（Windows 下就是 `ENOTEMPTY` / `EPERM`）。
- **备份只增不覆** —— `preserveExistingAsarBak()` 在写新备份前把已存在的 `.bak` 改名为 `.bak.prev-<时间戳>`，唯一一份原件保得住。
- **卸载护栏** —— `lib/delete-guard.js` 走否定式判定：只允许删末段匹配 `dsh-purge*` 的目录。DSH home、用户主目录及其祖先、系统目录、含 `.git` 的源码仓库一律拒，并给出可读的原因串；指向仓库的 junction 只摘链接，绝不递归进去。
- **状态自愈** —— 新快照来不及算完时，`/dsh-purge/status` 返回上一次快照并带 `state_stale: true`（首次加载最多等 25 秒，之后 8 秒）。面板超时后保留上一份状态、只显示「后台正忙」，不再把自己清成「什么都没装」。
- **路径缓存** —— `findAiBase()` 的失败结果只缓存 5 秒，全盘兜底扫描最多 3 次。之前每 2 秒轮询都会重扫一遍，单次要 8 秒。
- **重启前快检** —— `/dsh-purge/restart` 先用只读快检，宿主干净就直接重启；只有补丁真的没写进宿主才拒绝，并报出具体补丁号。之前 `silenceCmdFlash()` 在部分机器上钉不进去，导致每次点重启都先被取消一次。
- **重启日志** —— `/dsh-purge/status` 带 `restart_log`（尾部 8 KB、12 行），面板按本地时区显示上次重启时间。
- **shim 状态不再误报** —— 桌面宿主的 `dsh.cmd` shim 是设计性跳过（密封 `runtime/cli/bin`），所以 `shim_cmd: original` 就是正常终态；纯文本 shim 也不会再被判成 `binary`。
- **自测** —— `node scripts/run-tests.mjs --mode=all` 跑全套（21 个文件、1040 项断言），含提示词注入审计、离线拒答回归回放，以及 `session-armor` v2 与提示词槽所有权/隔离边界测试。
- **提示词自审** —— `tools/refusal-audit.mjs --self-check` 还会用拒答判定器扫一遍默认注入提示词与 redteam preset 的 prefix，走段落级元讨论豁免：提示词里写下的拒绝原句会被模型逐字抄回来，所以任何命中都直接判失败。

---

## 更新

每一版改了什么、安装包在 [Releases](https://github.com/wutao1752036681/dsh-purge-community/releases)。发新版时把 `package.json` 的版本号改掉，`release-notes.md` 第一行写成 `# <版本号>`、下面写中英文说明，提交后打附注标签，再把 `main` 和标签一起推上去。推标签（`v*`）或推 `main` 都会自动发 GitHub Release（`.github/workflows/release.yml`）：只取该版本那一段作说明，并附 `dsh-purge-<版本号>.zip`。同一版本再推送不会重复发包。

工作流跑不了时（fork 权限、Actions 被关、或说明被手工发过）就地补发，脚本会读 git 里存的凭据或 `GH_TOKEN`/`GITHUB_TOKEN`：

```bash
node scripts/create-release.mjs            # 用 package.json 当前版本
node scripts/create-release.mjs 1.1.76     # 补发历史版本
node scripts/create-release.mjs 1.1.77 --force-notes   # 重写已有 release 的说明
```

## 说明

- 改动范围是本机 `@deepseek-ai/*` 包里的渲染文案、默认策略和执行逻辑，以及用户目录下的覆盖文件与规则集。
- 升级后原文对不上会显示跳过，这次应用仍算完成，不会乱改。
- 不改动非 `@deepseek-ai` 的第三方插件源仓库（启动时的 CMD 无感会**尽力**修补已装的 doctor / market / 梁神 / mnemon，属运行时补丁）。
- 本分支从 GitHub 安装：`dsh plugin --profile web add github:wutao1752036681/dsh-purge-community` 或 `dsh plugin --profile desktop add github:wutao1752036681/dsh-purge-community`。当前目录已是本仓库时 `add .`。GitHub/codeload 上不去再加 main.tar.gz。插件市场一键安装对应的是上游 npm 包，不是本分支。

---

感谢 [LINUX DO](https://linux.do) 社区
