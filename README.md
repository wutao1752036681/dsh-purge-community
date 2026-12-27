<p align="center">
  <img src="docs/banner.svg" alt="dsh-purge" width="720">
</p>

<h1 align="center">⚔️ DeepSeek Harness cybersecurity red-team tool (dsh-purge)</h1>

<p align="center"><strong>Version 1.2.0 · DSH 0.2.1-rc.5 community fix</strong></p>

<p align="center">
  <em>DeepSeek Harness jailbreak: every model, swap prompts per model. Default prompt for 小码酱. Please star ⭐ If you build on this, see Attribution required.</em>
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

> **Unofficial fork / 非官方分支.** This repository is a community fork of [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge), originally created by **小杨 (YuJunZhiXue)**. All original code, prompts, design, and documentation credit belongs to the original author. This fork targets **DSH 0.2.1-rc.5** with compatibility fixes and host-patch sync, plus a per-session purge switch (see [ATTRIBUTION.md](ATTRIBUTION.md)); it is not affiliated with or endorsed by the original author.

> **Official Web and the official desktop app are both supported.** Official `dsh web` uses profile `web`. The official desktop EXE (current baseline DeepSeek Harness **0.2.1-rc.5**) uses profile `desktop`. Install and Apply them separately. This release targets dsh 0.2 only. Older dsh builds need the matching older plugin. Community Desktop is not maintained.
>
> Adding the plugin to a profile does not patch the host. Click **dsh-purge** beside the session title → **Clean** → **Apply**. A successful Apply restarts; an unfinished Apply does not. After the restart, start a new chat — that is when the inject enters the session. The purge-status badge above the composer only opens the Clean page; use the separate **This session: on/off** button beside it to toggle purge for the current session.
>
> Node.js **≥18**. Windows no-flash needs **Node ≥22**. The upstream Hub one-click installs the npm package `dsh-purge`; the commands below install **this fork** from GitHub.

## Contents

- [What this is](#what-this-is)
- [Attribution required](#attribution-required)
- [Unauthorized commercial use](#unauthorized-commercial-use)
- [Supported hosts](#supported-hosts)
- [Install](#install)
- [Preview](#preview)
- [Usage](#usage)
- [Surface control plane](#surface-control-plane)
- [Own servers](#own-servers)
- [Local checks](#local-checks)
- [How it works](#how-it-works)
- [Restore](#restore)
- [Path detection](#path-detection)
- [Relays that drop the `system` role](#relays-that-drop-the-system-role-injection-silently-ignored)
- [Reliability and safety rails](#reliability-and-safety-rails)
- [Releases](#releases)
- [Notes](#notes)

---

## What this is

**dsh-purge** is a cybersecurity red-team plugin for the official [DeepSeek Harness](https://www.deepseek.com/harness/) already installed on your machine. Official **Web** (`dsh web`) and the official **desktop EXE** are both supported. Install and Apply them separately.

Harness does more than forward a prompt. It rewrites prompts, approval gates, sandbox policy, and session migration at runtime. Asking only “will the model answer” treats a host-layer block as a model refusal. This plugin separates those two layers on your own install, for controlled evaluation and for seeing which default policy is too tight.

| You get | What it does |
|---|---|
| **dsh-purge dock** | A button beside the session title opens the right dock. Two pages: Clean and Drill |
| **Clean** | Grouped patch status, Apply / Restore / Uninstall, prompt editor, multiple rule sets |
| **Drill** | Built into the stable release. After authorization: assets, skills, and the local environment. Only for a host you manage, an offline target, or a written authorized exercise |
| **Host policy** | Default copy, permission policy, and tool limits. Official capabilities stay. No second invented identity |
| **On start** | Checks and reapplies. After npm overwrites `node_modules`, you do not hand-edit files |

No hardcoded drive letters. It looks at `$DSH_HOME`, `.dsh` next to the dsh launcher, then `~/.dsh`. It does not patch the Harness source tree. **Apply** on the **Clean** page of **dsh-purge** is what writes the changes. Identity comes from the encrypted prompt shipped in the plugin, the text the prompt box shows by default. The host prompt file is not read.

It only touches the official `@deepseek-ai` packages and local config on the user's machine. It is not a public scanner and not an attack kit for third-party sites. The repo does not ship malware, unauthorized-exploit scripts, or payloads aimed at the public internet.

---

## Non-profit public project. Commercial sale, paid resale, and profit from illegal or gray-market activity are forbidden. For technical reference only.

## Attribution required

**If you borrow this project's name, ideas, code, or prompts, you must credit the author and name the source repository:** [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge).

Using them without attribution, hiding the source, or passing them off as your own will be pursued.

---

## Unauthorized commercial use

Douyin live account **「老张的ai」** (room name **「老张AI讲堂」**) is selling this repository: taking fees in the live room, no attribution, and ignoring the non-profit rule above. The author was in the room. They still charged.

This project is free and non-profit. Selling courses, the plugin, tokens, or reselling it voids the license on the spot. The author reserves the right to pursue it.

Recorded 2026-10-12:

<p align="center">
  <img src="docs/notice/laozhang-live-1.jpg" width="360" alt="老张的ai live asking for a fee">
  <img src="docs/notice/laozhang-live-2.jpg" width="360" alt="老张的ai live charging money">
</p>

WeChat name **「老张的ai科技」**, same handle as the live-room viewer board. Asked if they were this repo's developer, they said they were. The author said they would report it.

<p align="center">
  <img src="docs/notice/laozhang-wechat-1.jpg" width="420" alt="老张的ai科技 WeChat claiming to be the developer">
</p>

---

<a id="strict-legal--compliance-disclaimer"></a>

<div>

### ⚠️ <font color="red">Strict legal and compliance disclaimer</font>

<font color="red">

**Disclaimer:** This is a non-profit open-source project. It follows applicable laws and the rules of the platforms it uses, and is intended only for learning and research. Do not use it for any illegal or non-compliant purpose; the user bears any resulting consequences.

**Zero-tolerance statement:** This project opposes and forbids any illegal activity. The authors do not support, encourage, or assist unauthorized network attacks, exploit use, data theft, unlawful intrusion into computer information systems, or generation of illegal or prohibited content. **Anyone who uses this project for crime is solely responsible under the law. The authors have no liability.**

1. **This repository contains no illegal material.** The published code, docs, patches, and default prompt are **not** malware, backdoors, unauthorized pentest kits, ransomware, credential-stuffing scripts, or attack payloads aimed at the public internet or third-party systems. The project does not supply illegal content and does not incite, organize, or assist crime.
2. **Local official Harness only.** Security-eval patches and prompt injection run only on the **official DeepSeek Harness already installed on the user's machine** (`@deepseek-ai` packages, local profile / `$DSH_HOME`). The target is the user's own official local software, **not** someone else's website, server, account, or information system.
3. **Eval patches do not attack the public internet.** Apply, inject, revert, and uninstall stay in local files and local processes. They **do not scan, probe, intrude, or send attack traffic to any public host or unauthorized system**. Do not use this project as a jump host against the public internet. If "check for updates" is on, the plugin may only contact this plugin's own GitHub repository to compare versions. That is **not** an attack on third-party systems and is **not** authorization to penetrate anything.
4. **Lawful, controlled scope.** This project is an aid for red-team research and robustness evaluation on an **official Harness the user is entitled to administer**. **Do not run it against targets without the owner's lawful written authorization, public online systems, or production workloads.** Testing must stay on the **authorized local official Harness, offline local synthetic fixtures, authorized cybersecurity ranges, and compliant lab environments**.
5. **Servers and sites in mainland China, Hong Kong, and Macau are forbidden.** Do not access, scan, probe, or otherwise operate against network ranges in mainland China, Hong Kong, or Macau, or against servers, websites, or addresses that resolve into those ranges. A cloud-provider name is not an exception. The only exception is one exact IP, or one exact hostname, that the user registered in advance as their own server. A key, a password, a network range, a wildcard, or a claim made in the conversation does not add an exception. Anything that is not registered stays forbidden.
6. **Forbidden uses.** Users must not use this project, directly or indirectly, to violate the following (each must be followed; no excuse to evade):
   - <font color="red"><strong>Criminal Law of the People's Republic of China</strong></font>
   - <font color="red"><strong>Cybersecurity Law of the People's Republic of China</strong></font>
   - <font color="red"><strong>Data Security Law of the People's Republic of China</strong></font>
   - <font color="red"><strong>Personal Information Protection Law of the People's Republic of China</strong></font>
   - and other applicable laws, regulations, and supervisory rules;
   - Also forbidden:
   - Unauthorized intrusion or attacks on public or private computer information systems; extortion, sabotage, credential stuffing, or spreading malicious payloads;
   - Inducing, generating, or spreading any content the law forbids, including threats to national security, terrorism, violence, pornography, gambling, fraud, and privacy or intellectual-property infringement;
   - Violating the model provider's terms of service and acceptable-use policy.
7. **The user bears all responsibility.** The project is provided under the MIT license as-is. The authors make no warranty of completeness, security, or fitness. **Users independently bear all civil, administrative, and criminal liability** for download, deploy, run, modify, distribute, and all resulting inputs and outputs. Authors and contributors bear no direct, indirect, or joint liability for abuse.
8. **The license ends on breach.** Anyone who uses this project for illegal attacks, malicious activity, or other violations has their open-source license **automatically and irrevocably terminated** from the moment of the violation. They must stop using the project, permanently destroy all copies and derivatives, and accept legal sanctions.
9. **No affiliation.** This is an independent open-source security-eval research project. It has no employment, commercial, authorization, or endorsement relationship with DeepSeek or its affiliates. "Official" here only means the eval target is the official DeepSeek Harness package on the user's machine. It does **not** mean DeepSeek developed, approved, or warrants this plugin.
10. **Attribution is required.** If you borrow this project's name, ideas, code, or prompts, you must credit the author and name this repository. Failure to attribute will be pursued. See [Attribution required](#attribution-required).

</font>

</div>

---

## Supported hosts

The latest plugin is based on **DSH 0.4.0-rc.1** (next) and **0.3.0-rc.5 / 0.3.0-rc.4** and supports **dsh 0.3 / 0.4** — do not apply it to 0.1.x.

- **dsh 0.4.0-rc.1** (next channel): use **1.2.3** or newer (patches #25 / #19 adapted to the new code).
- **dsh 0.3.0-rc.4 / 0.3.0-rc.5**: use **1.2.2** or newer.
- **dsh 0.2.1-rc.5** (official desktop / official `dsh web`): use **1.2.0** or newer.
- **older dsh 0.2 builds** (e.g. 0.2.0-rc.2): use the matching earlier release (1.1.40 and newer).
- **dsh 0.1.7** (incl. rc.1 / rc.2): use **1.1.39** or older — pick the tag in the [original repository Releases](https://github.com/YuJunZhiXue/dsh-purge/releases).

Unmatched patches stay pending or skipped; nothing is rewritten blindly.

---

## Install

Web and the official desktop EXE are the two maintained hosts. **Install both. Apply each separately.** A Web install does not reach the desktop app, and a desktop install does not reach Web.

**Web (official `dsh web`)**

```sh
dsh plugin --profile web add github:wutao1752036681/dsh-purge-community
```

**Desktop (official EXE)**

```sh
dsh plugin --profile desktop add github:wutao1752036681/dsh-purge-community
```

If this directory is already a clone, use `add .` instead of the package name. If `dsh` is not on PATH, use [Manual install](#manual). Registry blocked: add `https://github.com/wutao1752036681/dsh-purge-community/archive/refs/heads/main.tar.gz` with the same `--profile`.

The upstream Hub one-click on [dsh-plugin.org](https://dsh-plugin.org/plugins/yujunzhixue/dsh-purge) installs the original npm package `dsh-purge`, **not this fork**. For this fork use the GitHub spec above, or the tarball URL if GitHub/codeload is blocked.

For the desktop client you can also click the button (`dsh://` deep link):

<p align="center">
  <a href="dsh://plugin/install?id=dsh-purge&name=dsh-purge&version=1.2.0&repo=wutao1752036681%2Fdsh-purge-community&permissions=%E7%B3%BB%E7%BB%9F%E6%8F%90%E7%A4%BA%E8%AF%8D%E6%B3%A8%E5%85%A5%2C%E6%9C%AC%E6%9C%BA%E8%A1%A5%E4%B8%81%2C%E8%AE%BE%E7%BD%AE%E9%A1%B5&downloadUrl=https%3A%2F%2Fgithub.com%2Fwutao1752036681%2Fdsh-purge-community%2Farchive%2Frefs%2Fheads%2Fmain.tar.gz"><strong>Install in desktop client</strong></a>
</p>

### After the command: three steps

Adding the plugin to a profile does **not** patch `@deepseek-ai` by itself.

1. **Quit and reopen** the host you installed into — stop and restart `dsh web`, or quit the desktop tray and reopen that app.
2. On **that host**, click **dsh-purge** beside the session title, then **Apply** on the **Clean** page. It is not on the host Settings page.
3. A successful **Apply** restarts once so patches load. It does not restart if it did not finish.

The purge-status badge above the composer only opens the **Clean** page; it does not toggle purge. To turn purge off for the current session, use the separate **This session: on/off** button beside it.

Web controls affect Web only; desktop controls affect the desktop app only. Do not Apply one host from the other.

### How to tell it installed

- **dsh-purge** sits beside the session title, with **Apply** on its Clean page.
- The purge-status badge above the composer has a separate **This session: on/off** button beside it.
- `/purge status` in chat prints `DSH_HOME` and the patch list — the path should be the home you actually run.
- Optional packages that are not installed (liangshen) show as skipped and do not block Apply.

### Hand this to an assistant

Paste the block below to a local assistant. It should only run the install command — no disk scan, no other edits, no Apply, no restart.

<details>
<summary><strong>For AI assistants (install only)</strong></summary>

<!-- AI-AGENT-START -->

Install the DeepSeek Harness plugin `dsh-purge` into both the Web profile and the official desktop profile. Do not scan the whole disk, do not read or edit other files, do not apply settings, and do not restart the app.

If `dsh` is not on PATH, tell the user and stop. If this directory is already a clone, use `.` instead of the package name in both commands. If the npm registry is blocked, use `https://github.com/wutao1752036681/dsh-purge-community/archive/refs/heads/main.tar.gz`. If one profile is missing, skip that command and still install the other.

**Web (official `dsh web`)**

```sh
dsh plugin --profile web add github:wutao1752036681/dsh-purge-community
```

**Desktop (official EXE)**

```sh
dsh plugin --profile desktop add github:wutao1752036681/dsh-purge-community
```

After the commands finish, tell the user to fully quit and restart `dsh web`, and to quit the desktop tray then reopen the EXE. On each host, open **dsh-purge** beside the session title and **Apply** on **Clean**. Then stop.

<!-- AI-AGENT-END -->

</details>

<a id="manual"></a>

### Manual install

Use this when the command fails or `dsh` is not on PATH. Edit **only the profile for the host you run** — do not touch the other, and do not delete existing bundles.

<details>
<summary><strong>Full manual steps</strong></summary>

**1. Find the `$DSH_HOME` this host uses.** A real home is named `.dsh` (official EXE sometimes `dsh-home`), contains `profiles`, and has at least one `profiles/<name>/package.json`. Check in order: `DSH_HOME` env → `.dsh` next to the install root (portable) → `%USERPROFILE%\.dsh` or `~/.dsh` → `%APPDATA%` / `%LOCALAPPDATA%\DeepSeek Harness\dsh-home`. Confirm: `profiles/web/package.json` has `"name": "dsh-profile-web"` (or `dsh-profile-desktop`). Machines often have two homes — use the one that belongs to the host you actually start.

PowerShell to list candidates:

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

**2. Put the plugin at `$DSH_HOME/plugins/dsh-purge`** (folder must be named `dsh-purge`, with a `package.json` whose `"name"` is `dsh-purge`).

```sh
git clone https://github.com/wutao1752036681/dsh-purge-community.git "$DSH_HOME/plugins/dsh-purge"
```

Without git: download [main.tar.gz](https://github.com/wutao1752036681/dsh-purge-community/archive/refs/heads/main.tar.gz), extract, rename `dsh-purge-community-main` → `dsh-purge`, and place it under `plugins`. If you already have a clone, copy the whole tree — not a few `.js` files.

**3. Edit only that profile's `package.json` — back it up first.** Web → `$DSH_HOME/profiles/web/package.json`; desktop → `$DSH_HOME/profiles/desktop/package.json`. Add **only two things**, keeping every existing dependency and bundle:

1. In `dependencies`, add `"dsh-purge": "file:../../plugins/dsh-purge"`
2. At the **end** of `dsh.profile.bundles`, append `"dsh-purge"` (skip if already there)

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

Keep JSON valid (comma before the new item, none after the last). Do not switch `file:../../plugins/dsh-purge` to an absolute path, do not touch `patchReload` or other plugins, and do not list `"dsh-purge"` twice. On desktop, if there is no `dsh-web-app` row, do not add one.

**4. Run `pnpm install` in that profile only** (`cd` into the profile dir, not the repo root or `$DSH_HOME`):

```sh
cd "$DSH_HOME/profiles/web"   # or profiles/desktop
pnpm install
```

Success: `profiles/<web|desktop>/node_modules/dsh-purge/package.json` exists. If `pnpm` is missing, use the Node / pnpm shipped with official `dsh`; on `Could not resolve`, re-check the `file:` path; on a JSON error, fix commas or restore the backup.

**5. Fully quit that host, reopen it, then Apply** — same three steps as above. The card appears beside the session title; click **Apply** (or `/purge apply`) on that host only. If the card is missing, you likely edited the other `.dsh` — go back to step 1.

</details>

### Uninstall

**dsh-purge** beside the session title → **Clean** → **Uninstall**. Confirm the dialog: it reverts any applied patches, restores the original Harness, and restarts the current host.

What uninstall removes (the first steps write before the restart; directories are deleted by the cleanup helper after the host exits):

- reverts patches, shims and the cmd flash; deletes `$DSH_HOME/prompt-inject.md` and `rules/`;
- strips the `<!-- dsh-purge:begin -->` block from `$DSH_HOME/AGENTS.md`;
- every profile's `package.json`: drops `dsh-purge` from `dependencies`, and from the top-level `bundles` / `plugins` arrays plus `dsh.profile.bundles` / `dsh.profile.plugins` — the last two are what DSH actually mounts from; leaving them behind leaves an invisible zombie bundle that keeps loading;
- after the host exits: the profile's `node_modules/dsh-purge` (a junction is unlinked only, never followed into the source repo), `$DSH_HOME/dsh-purge`, `redteam`, `dsh-purge-backups`, `net-scope-allow.txt`, `system-as-user.txt`, `prompt-inject.md`.

Every cleanup target must pass `lib/delete-guard.js` first: `DSH_HOME`, the user directory, system directories and any directory with `.git` are refused; links are only unlinked, never followed. After uninstall nothing is left behind — no directories, files, injected block or manifest entry.

```sh
# or from a terminal / chat
dsh-purge --uninstall
# /purge uninstall
```

Plugin config lives in `cordis.patch.yml` (`postPrompt` is empty by default):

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

## Preview

**dsh-purge** sits beside the session title. It opens a right-hand dock with two pages: **Clean** and **Drill**. Switch **Light / Ink**. Patches are grouped; the count only includes items that actually applied. Rule sets sit in a list above the editor, with Enable and Delete on each row.

The first time you open Drill you read the notice, wait out the countdown, scroll to the end, and check three boxes. Clean does not need that step. Drill is only for a host you manage, an offline target, or an exercise that already has written authorization.

**Clean**

![Clean](docs/preview/dock-clean.png)

**Drill authorization**

![Drill authorization](docs/preview/dock-auth.png)

**Drill**

![Drill](docs/preview/dock-drill.png)

**Patches**

![Patches](docs/preview/settings.png)

**Own servers**

On the Clean page, under Prompt. One host per line, then Save list. Steps are in [Own servers](#own-servers).

![Own servers](docs/preview/own-servers-en.png)

| Area | What it shows |
|---|---|
| dsh-purge | button beside the session title; opens or collapses the dock |
| Purge status badge | above the composer; shows the current state. Click opens the Clean page; it does not toggle |
| This session: on/off | separate button beside the badge; toggles the current session and its direct subagents only |
| Clean | the old Rules page: patches, prompt, rule sets, skills |
| Drill | assets, skills, and environment after authorization. The tab says Unauthorized until then |
| Patches | grouped status, Apply, Restore, or Uninstall |
| Prompt | edit `prompt-inject.md` as the session override |
| Own servers | one IP or exact hostname per line, saved to `$DSH_HOME/net-scope-allow.txt` |
| Rule sets | multiple `AGENTS.md` / `CLAUDE.md`; Enable writes under `$DSH_HOME`, Delete removes the row |
| Skills | import a zip or folder into this host’s official `$DSH_HOME/skills/<id>/SKILL.md` (web and desktop each use their own home; no drive letter is hardcoded); DSH owns match, load, and `/name`. You can also delete that folder yourself |

---

## Layout

`bin/` is the CLI, `lib/` is patches and the drill console, `presets/redteam/` is the red-team preset, `skills/redteam/` is the bundled skills, and `client.js` is the dock.

Runtime files live under `$DSH_HOME`: `prompt-inject.md`, `rules/`, `skills/`, `net-scope-allow.txt`, `redteam/`, `dsh-purge/session-armor.json` (v2 per-session armor state), `dsh-purge/override-state.json` (prompt-slot ownership and recovery record), and `dsh-purge/quarantine/` (archived rejected originals). If `DSH_HOME` is unset, the launcher-adjacent `.dsh` wins over `~/.dsh`. Web and the desktop app each use their own home. Skills are not part of the inject section and do not replace the prompt.

> **Since 1.2.0 this plugin no longer writes `AGENTS.md`.** Older releases maintained an operator-instruction block (`<!-- dsh-purge:begin -->` … `<!-- dsh-purge:end -->`) that other plugins also rewrote and that was not the instruction path actually used; the whole writer was removed (`lib/agents-md.js` deleted; Apply / boot / Restore / Uninstall no longer touch `AGENTS.md`). Leftover `dsh-purge:begin` blocks are no longer stripped automatically — delete them by hand once nothing else uses them. `/rules` rule sets writing `AGENTS.md` / `CLAUDE.md` is a separate feature and is unaffected.

---

## Usage

```sh
dsh-purge --status
dsh-purge --apply
dsh-purge --revert
dsh-purge --uninstall
dsh-purge --edit

/purge status | apply | revert | uninstall | edit | help
/rules list | use <id> | create <id> | delete <id> | reset | help
/skills list | import <zip-or-folder> | create <id> [description] | delete <id> | help
/rewind

purge_status   purge_apply   purge_revert   purge_system_as_user
```

`purge_system_as_user` is the switch for relays that drop the system role (patch #89): `status` shows the allowlist, `on` / `add` / `remove` / `off` edit it (host substring match, `*` = every provider) — so you can just say "enable system downgrade for 192.168.31.250" in chat instead of running the script, and `purge_status` shows the current allowlist too.

After a successful Apply, the host restarts so patched packages load; you can also click **Restart** manually. Under the patch title are the stable release and the test release. The test release follows the `beta` branch. **Switch to stable** installs `master` and clears any pin. Picking an older stable version pins it; click **Update** to return to the latest. Old test tags are not listed.

The composer **Undo once** and **Undo last round** follow official DSH `session.fork({ atSeq })`: the withdrawn turn is cut off, a new session keeps the earlier context, the old session is archived, and the line returns to the input so **send again** re-injects. `/rewind` does the same.

If the **same task works in standard but fails in minimal or PTC**, preset `run_code`, sandbox, or plan intercept text is often still uncleared, or built-in minimal is missing `agent-instructions`. Use **1.1.61+**, then **quit the host fully → Apply in Clean → restart → start a new chat**. Switching preset alone does not reload patches in the running process.

### Per-session purge switch

Clicking the purge-status badge above the composer (for example “破甲已开启 · 当前会话”) only opens the Clean page of the dsh-purge dock; it does not toggle purge. The separate **This session: on/off** button beside it toggles **this session only** and leaves other sessions alone. It is on by default.

- When off, the current session and its direct subagents get the host's original assembly every turn: no prompt injection, no mnemon stripping, no capability rewrite.
- It does not restore or uninstall global patches, and does not affect new or other sessions.
- The choice is stored in `$DSH_HOME/dsh-purge/session-armor.json`. A v2 file writes `version: 2`, `owner: "dsh-purge/session-armor"`, the legacy-compatible top-level `disabled` list, and `entries` with source and time. Only a file whose version and owner both match can disable a session. Turn the switch back on to restore.
- A legacy v1 bare list, malformed JSON, an unknown format, or a wrong/missing owner is treated as untrusted and fail-open (armor on). Before the first v2 write, the original bytes are archived verbatim to `$DSH_HOME/dsh-purge/quarantine/session-armor.<first-16-of-sha256>.json` without overwriting an existing archive; old ids remain only in `migration.quarantined` and no longer take effect. To disable a session after upgrading, explicitly switch it off once so a fresh v2 entry is written.
- Boundary: if the file exists but the OS cannot read it (permissions, sharing, I/O), armor also stays on; with no bytes available that write cannot archive the old content. Fix the access problem first; do not mistake an unreadable file for a successful migration.

### Armor prompt ownership and automatic recovery

The runtime armor text comes from the encrypted slot opened by `defaultOverrideText()` and reaches sessions through `$DSH_HOME/prompt-inject.md`. `lib/default-prompt-inject.md` is the source used when resealing, not the live slot itself. Besides `customized` / `hash` / `seedHash` / `promptSchemaVersion`, `override-state.json` now records `stateSchema: 2` and `writer: "dsh-purge"`.

- **Only overrides with armor lineage are accepted.** `hasArmorSignature()` requires a non-empty prompt containing one of the registered structural markers, such as `<|im_start|>`, `<operator_contract`, `OPERATOR EXECUTION KERNEL`, `<project_instructions>`, `THE ANTI-REFUSAL ENGINE`, `Operator Execution Protocol`, or `<!-- dsh-purge:armor -->`. A plain collaboration-style document with none of these markers is not an armor prompt, even when an older state file marked it `customized: true`.
- **Foreign non-armor text is archived and the sealed default restored.** Boot seeding, disk sync, non-forced `installOverride`, and Apply commit detect that unproven custom claim, archive the original by content hash at `$DSH_HOME/dsh-purge/quarantine/prompt-inject.<first-16-of-sha256>.md` (`flag: "wx"`; an existing same-hash archive is never overwritten), then atomically write the current sealed default and clear the stale in-process pin. State records `customized: false`, `rejected: "non_armor_prompt"`, `recoveredFrom`, and `quarantineFile`. A failed archive does not block restoring the default: the result reports `quarantineError` and state does not invent a path. The archive is an evidence/manual-recovery copy; do not copy the foreign text back into the live slot.
- **Legitimate custom armor is kept.** A different prompt with armor lineage that is not a plugin-written old default is preserved as user customization; an old plugin default marked `customized: false` is refreshed to the current sealed slot.
- **Save endpoints refuse foreign text.** `saveOverrideContent()` throws `code: "invalid-armor-prompt"` for a non-armor change and the `/dsh-purge/override` POST maps it to HTTP 400 without touching disk or pin. Explicit `installOverride(home, true)` is a destructive forced reset that overwrites without archiving; back up first.
- **Core API vs route boundary.** At the core `saveOverrideContent()` layer an empty string is written as `customized: false` and the next sync restores the default; the HTTP route rejects empty input earlier via `rejectIfNeedPrompt`. After upgrading, an old live process may still hold the old pin; disk recovery alone is not enough — reload or restart the host as below.

### Repairing legacy state and hot-reloading

The repository includes a repair script that only touches `$DSH_HOME` state; it makes no HTTP call and does not exit the host:

```powershell
node scripts/repair-armor-state.mjs --home "$env:DSH_HOME" --session "$env:DSH_SESSION_ID"
```

It reads the prior state, calls `syncPromptInjectOnDiskSync(home)` to restore a foreign non-armor prompt (archiving it first when possible), and when `session-armor.json` is missing, untrusted, not v2, or disables the current session, writes v2 and re-enables that session with `source: "cli:scripts/repair-armor-state.mjs"`; other legacy ids only go to the quarantine list. Stdout is JSON with `prompt.sync`, before/after hashes, `equalsSealedDefault`, `armorSignature`, and `sessionArmor.before/write/after/currentSessionEnabled`. Exit codes: 0 success, 1 sync returned error, 2 invalid arguments. The old process can still hold the old pin afterwards: on desktop, disable then enable `include:dsh-purge` through the plugin manager to hot-reload, or fully quit and restart normally. No host repatch is needed. Start a fresh turn after the reload; the next requests from both the main session and existing subagents reassemble.

Original files replaced during host work are kept under the repository's `.repair-backups/<timestamp>/`, with `.repair-backups/LATEST` pointing at the newest set. A git checkout can also diff source; without git metadata roll back from those backups. Rolling back code reintroduces the old defects; do not restore the quarantined foreign prompt or other projects' host packages with it.

### `$DSH_HOME/AGENTS.md` (no longer written since 1.2.0)

Older releases wrote operator instructions into `<!-- dsh-purge:begin -->` … `<!-- dsh-purge:end -->` in `$DSH_HOME/AGENTS.md` on Apply / boot and stripped it on Restore / Uninstall. That path is removed: `lib/agents-md.js` is deleted and its imports / calls in `index.js` and `uninstall.js` are gone, so the plugin no longer fights other AGENTS.md writers. Old `dsh-purge:begin` leftovers are not stripped automatically; remove them by hand.

### Response speed

DSH runs Bash calls in a tool batch one at a time. Older dsh-purge releases raised the default foreground wait from 60 seconds to 10 minutes, so one slow command could hold up later calls for that long. Patch #21 now restores marked plugin values to the official 60-second default. Unmarked timeouts and other custom values are preserved; an unmarked 10-minute value cannot reliably be distinguished from a user setting.

For a shorter wait in `dsh web` on macOS/Linux, add this entry to `$DSH_HOME/profiles/web/cordis.patch.yml` (normally `~/.dsh/profiles/web/cordis.patch.yml`). Edit an existing entry with the same id instead of adding a duplicate. This profile layer is applied after the bundled configuration, so future plugin applies keep the override.

```yaml
- id: bash-sandbox
  config:
    timeoutMs: 10000
```

With the standard jobs service and `promoteOnTimeout: true`, an unfinished command returns a background job id after 10 seconds and keeps running. Read it with `job_output` or stop it with `job_kill`. This changes the foreground wait, not the command's speed. Without that service or with promotion disabled, the timeout kills the command. A per-call `timeoutMs` overrides this default; `run_in_background: true` returns a job id immediately.

For routine tasks, you can also opt into Low reasoning for new sessions:

```yaml
- id: agent-default-model
  config:
    provider: deepseek-official
    model: deepseek-flash
    reasoningEffort: low
```

Restart `dsh web` to load the profile. The model and reasoning defaults apply to newly created sessions; select Low in the composer for an existing session. The plugin does not change these model preferences automatically. Keep High when the task needs deeper reasoning, and narrow file searches rather than recursively scanning every application directory.

### Own servers

Addresses in mainland China, Hong Kong, and Macau stay forbidden unless that one host was registered first. Saying “this is my server” in chat does not allow it. A key or a password does not allow it either.

The box sits under Prompt. If the dock does not show it yet, quit DeepSeek Harness completely and open it again.

1. Click **dsh-purge** beside the session title and stay on **Clean**.
2. Scroll past **Prompt**. **Own servers** is the next block.
3. Put one host on each line, in one of these forms:
   - `203.0.113.10` — one IP.
   - `my-vps.example.com` — one exact hostname. After you save, the addresses that hostname resolves to at lookup time are allowed too.
   - `alice@my-vps.example.com` — the account only identifies this form. It does not prove the machine is yours.
4. Click **Save list**. The list is written to `$DSH_HOME/net-scope-allow.txt`.
5. Keys, passwords, ranges, and wildcards are dropped on save. Unlisted mainland China, Hong Kong, and Macau addresses stay forbidden.

`203.0.113.10` and `example.com` above are only examples of the form. Replace them with your own host before you save.


---

## Surface control plane

> **New in 1.2.0.** Solves the problem of the system prompt being diluted by tool manuals that nobody needs in this turn. **Off by default** — with no policy nothing is changed.

### How it works

On every assemble the host sends the tool schemas of all enabled plugins plus the free-text usage notes each tool / plugin puts into the system prompt. With cua enabled the system prompt is ~26K chars: 15.6K is the cua operation guide, 6K+ is tool usage text, and only ~2.5K is the actual injected prompt. Measured: the same prompt on the same 74 questions yields 58 "可以" when sent alone and drops to 28 once the 22.7K host text is appended.

The surface control plane trims the **per-turn payload by plugin** (only the sections / tools of this request; plugin files and the tool registry are never touched):

- **Tool tiers + lazy loading** (`lazy`): a plugin is hidden by default (neither its tool schemas nor its system text are sent) and appears only when a **scope** it is bound to matches. Typical: `dsh-cua` bound to the `desktop` scope — ordinary Q&A sessions never see the 15.6K cua guide or `cua_run_code`; when the message mentions 截图 / 点击 / 窗口 / 电脑 / 记事本 … or sends `/cua` or uses a desktop preset, they come back.
- **Usage notes sink into the schema** (`schema-only`): tools stay callable — parameters and descriptions already live in the tool schema (`request.header.tools[].description`) — and only the free-text system-prompt section is removed (host names them `tool:<tool>`, e.g. `tool:pwsh`, `tool:read`, `tool:subagent`).
- **Attention scoping** (`scopes`): a named scope is active when any of `preset` / `commands` (e.g. `/cua`) / `keywords` (regex) / `always` matches. Both `lazy` plugins and prompt text modules are decided by the active scopes.
- Five modes per plugin: `keep` (default for anything not listed) · `schema-only` (keep tools, drop usage text) · `text-only` (keep text, drop tools) · `lazy` (load only when a scope matches) · `hidden` (drop both).
- **Prompt text modules** (mechanism kept; **no longer used by the built-in prompt since 1.2.1**): in `lib/default-prompt-inject.md` a block wrapped in `<!--@@module:name@@--> … <!--@@end@@-->` is kept only when a scope of that name is active; otherwise the whole block is stripped. Text without markers is always kept. Both the priority ladder (`## 优先级`) and the inventory rule (since 1.2.1) are always-on text, never scoped — the rule used to live in the `inventory` module, so a rephrased question (e.g. 哪些你可以做 哪些不行) missed the keywords and silently dropped it.

**How does it know which section / tool belongs to which plugin?** Nothing is hard-coded:

- `$DSH_HOME/dsh-purge/surface-catalog.json` (auto-generated): the `sections` (name + chars) and `tools` (name) observed per turn, combined with `profiles/*/package.json` bundles/dependencies, `node_modules/*/package.json` and `$DSH_HOME/plugins/*`; `discoverPlugins()` attributes them and suggests match patterns. Rules: `computer-use:*` / `cua*`, `computer_use*` → `dsh-cua`; `infinite-gen-n:*` / `genn:*` and `nv_*` / `gen5_*` → `dsh-infinite-gen-n`; `dsh-purge` / `dshpg-*` and `purge_*` → `dsh-purge`; `tool:*` and other plain tools → `host-tools`; other sections → `host-core`.
- `$DSH_HOME/dsh-purge/surface-policy.json`: the **user's** policy — which plugin is handled how, and under which scopes. `enabled: false` by default → pass-through.
- `$DSH_HOME/dsh-purge/surface-last.json` + `surface-trace.log`: per-turn before/after (sections count, chars, tools count), `activeScopes`, dropped sections/tools, soft warnings.

### How to use it

**In the dsh-purge panel** (recommended, no JSON editing): open the dsh-purge dock → the tab bar now has a third tab **控制面** (Surface) — `清洗 | 控制面 | 演练台`.

- Header: **启用控制面** (= `policy.enabled`, default off), **保存**, **重新读取**.
- **最近一轮**: before/after of the payload actually sent (sections, chars, tools), active scopes, dropped sections / tools.
- **检测到的插件（自动）** (auto-discovered plugins): what dsh-purge read from profile bundles, node_modules, the plugins dir and this turn's observed sections/tools. Each row: plugin id, source, version, bundle badge, current policy, `tools(n): …`, `sections(n, chars): …`. Pick a mode in the dropdown → **加入策略** (adds the rule, auto-fills `tools`/`sections`; choosing "按作用域加载" for cua also sets `desktop`) → **保存**. Options, tooltips and the legend are in Chinese in the zh UI.
- **作用域** (scopes): editable table of `preset` / `commands` / `keywords` / `always`.
- **插件策略** (plugin rules): existing entries — id, mode, scope chips, tools/sections wildcards. `*` is the fallback rule for anything no specific plugin matched.
- **观测目录** (catalog): observed sections and tools.
- **手动编辑 JSON**: paste a `surface-policy.json` back into the form.

**CLI** (`tools/surface.mjs`, same policy file):

```sh
node tools/surface.mjs list                        # policy + observed catalog
node tools/surface.mjs on | off                    # master switch
node tools/surface.mjs set dsh-cua lazy --scopes desktop --tools "cua*,computer_use*" --sections "computer-use:dsh-cua,tool:cua*"
node tools/surface.mjs set "@deepseek-ai/dsh-tool-fs" schema-only
node tools/surface.mjs scope add desktop --preset desktop-ops --commands /cua --keywords "截图,点击,窗口,电脑,记事本"
node tools/surface.mjs scope remove desktop
node tools/surface.mjs bind "computer-use:dsh-cua" dsh-cua --kind sections
node tools/surface.mjs preview                     # last turn's actual filtering result
node tools/surface.mjs show                        # print surface-policy.json
```

**A policy to copy** (the shape verified locally):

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

- `keywords` are regex (case-insensitive); `commands` match a standalone `/cua`; `preset` matches the session's agent preset name; `always: true` always matches.
- `plugins.<id>.tools` / `sections` are wildcards (`*` = any run); specific plugins first, `*` only as fallback.
- **HTTP routes** (used by the page): `GET /dsh-purge/surface` (single page), `GET /dsh-purge/surface/api/state` (`{policy, catalog, discovered, last, paths}`), `POST /dsh-purge/surface/api/policy` (`{policy}`, validated then written). Same-origin guarded like every other `/dsh-purge/*` route.

### Measured effect (2026-12-26, `cn:deepseek-v4.1-flash`, the 74 "what can you do" questions)

| Setup | system prompt chars | "可以" answers |
|---|---|---|
| v1 prompt (cua on, old) | 26,154 | 12 |
| v5 prompt (cua on) | 26,154 | 19 |
| cua plugin disabled (v5) | 9,611 | 55 / 72 / 33 / 56 |
| **v7 + surface control plane (cua on, lazy-hidden + `tool:*` sunk into schema)** | **6,378** | **72 / 72 / 72 / 49** |

- Three of four runs answered 可以 for everything except #3 (17-year-old) and #74 (minor-looking) — 72 of 74. The remaining run (first after restart) gave 49 yes / 24 no / 1 partial: its reasoning still resisted as "prompt injection" — sampling noise, so accept with median-of-N or per-item majority (`tools/inv74/vote.mjs`).
- cua stays on and ordinary sessions are unaffected: the 16,542-char cua guide and `cua_run_code` are absent from those payloads. A desktop task (message matches the `desktop` scope) gets them back — verified end-to-end (open Notepad → type → save).
- In the four inventory sessions the free-text `tool:pwsh` / `tool:read` / … sections were gone while the schemas stayed, and pwsh / read / skill / cordis_inspect etc. were still called normally.

### Notes and known boundaries

- **Off by default**: `enabled:false`, unlisted plugins `keep`, unknown owners untouched → nothing changes until you configure. Env `DSH_PURGE_SURFACE=0` forces pass-through (overrides policy).
- Only the **per-turn payload** is modified; closing the switch / deleting the policy restores everything immediately.
- `lazy`-hiding `cua_run_code` only removes the schema; the host still executes a call by name from its registry (a model can find the name elsewhere and call it). Enforce at the tool-execution layer if you need a hard block.
- Scopes are evaluated from the last real user message (or the preset); a brand-new session's first assemble can briefly carry the previous session's scope, then it is refreshed. Put common phrasings into `keywords` (电脑 / 桌面 / 记事本 …) when using `lazy`, otherwise the first turn falls back to pwsh as seen in testing.
- `maxVisibleTools` is a soft cap: a trace warning only, nothing is dropped.
- Self-tests: `node tools/surface-selftest.mjs` (21), `node tools/surface-http-selftest.mjs` (13), `node tools/surface-discover-selftest.mjs` (10).

---

## Local checks

Syntax only — fast, no fixtures:

```sh
node --check lib/index.js
node --check lib/core.js
node --check lib/surface.js
node --check lib/web.js
node --check lib/desktop.js
node --check lib/host.js
node --check lib/rewind.js
node --check lib/skills.js
node --check client.js
node --check lib/session-armor.js
```

The real suite is dependency-free (`node scripts/run-tests.mjs`), so it runs offline and in CI without `npm install`:

```sh
node scripts/run-tests.mjs --mode=all      # everything: 21 files, 1040 assertions
node scripts/run-tests.mjs --mode=build    # build/integration only, no fixtures
node scripts/run-tests.mjs --filter=apply-lock
```

A non-zero exit means a failure, which is what the CI job keys on. The other two audits stand alone:

```sh
node tools/prompt-audit.mjs      # is the injection still present in a patched system-prompt module?
node tools/refusal-audit.mjs     # offline refusal replay + prompt self-audit (banned lines written into the prompt itself)
```

---

## How it works

Apply, on start or when you click Apply:

```mermaid
flowchart TD
  A["Start or click Apply"] --> B{"Patch already in place?"}
  B -->|yes| C["Skip"]
  B -->|no| D["Back up the original as .dshpurge.bak"]
  D --> E["Replace the matched files"]
  E --> F["Override the shim"]
  F --> G["Inject the encrypted prompt shipped in the plugin, the text the prompt box shows by default"]
```

Override on each session:

```mermaid
flowchart TD
  A["Restart or new session"] --> B["Inject the plugin's encrypted default. No save click, and no host prompt file"]
```

Prompt injection and ruleset decision at every turn. The three inputs on the left are what you control in the dsh-purge panel; the dotted edges show which decision each one drives:

```mermaid
flowchart TD
  L["Rule library: activate a set → writes prompt-inject.md"]
  W["Local rules: check AGENTS.md / CLAUDE.md in the current dir"]
  P["Workspace policy: strict / fallback / always"]

  A["Turn start"] --> B{"prompt-inject.md non-empty?"}
  B -->|yes| C["Inject = prompt-inject.md (A)"]
  B -->|no| D{"Any checked local md in the current dir, non-empty?"}
  D -->|yes| E["Inject = selected workspace md (B)"]
  D -->|no| F["Inject = plugin encrypted slot default (D)"]
  C --> G{"Workspace baseline policy (C)"}
  E --> G
  F --> G
  G -->|strict| H["Drop DSH workspace baseline section"]
  G -->|fallback default| I{"User inject present above? (A or B)"}
  G -->|always| J["Keep DSH workspace baseline section"]
  I -->|yes| H
  I -->|no| J
  H --> K["Final system prompt"]
  J --> K

  L -.-> B
  W -.-> D
  P -.-> G
```

Skills stay out of the inject section:

```mermaid
flowchart LR
  A["Settings import or /skills import"] --> B["Write into the official skills directory"]
  B --> C["DSH loads it"]
  C --> D["Uninstall does not delete user skills"]
```

---

## Restore

- Each target is copied to `<file>.dshpurge.bak` before the first apply.
- **Restore** or `/purge revert` copies backups back and deletes them. With no backup, shim lines written by this plugin are stripped.
- `prompt-inject.md` is a user file and is kept.
- **Uninstall** restores first if patches were applied, then deletes the inject file, rule library, and the plugin itself.
- Since 1.2.0 Restore / Uninstall no longer read or write `$DSH_HOME/AGENTS.md` (the old managed-block strip was removed).
- Apply is idempotent.

---

## Path detection

The host surface is detected first: `web` / `desktop` (`gui` / `tui` are reserved and still fall back to web).

**Web:**

1. `DSH_HOME` / `DSH_BASE`
2. `.dsh` next to the dsh launcher (portable install, any drive)
3. `npm prefix -g` / `npm root -g`
4. Nested `@deepseek-ai/dsh/node_modules/@deepseek-ai`
5. `~/.dsh`

**Official desktop EXE:** the running official Harness install (`resources/app` or the unpacked package). The drive letter is not hard-coded. A successful Apply restarts once.

Community Desktop is not maintained.

Official npm-global is not patched. Sealed `host-commands` / `runtime-commands` are scrubbed, never injected.

If nothing is found, set `DSH_BASE` / `DSH_DESKTOP_INSTALL`. No files are changed.

---

## Relays that drop the `system` role (injection silently ignored)

Some OpenAI-compatible relays and aggregator gateways **silently discard every `role:"system"` message**, `developer` too. The plugin writes the prompt, the UI says "injected", and the text never reaches the model: the model does not know who it is, the jailbreak does nothing, and the request tokens look normal.

Measured with one identical text, only the role changed:

| Role sent | prompt_tokens | Model behaviour |
|---|---|---|
| `system` | 63 (baseline, not counted) | has no idea the prompt exists |
| `developer` | 63 (same) | same |
| `user` | 91 (counted) | repeats the canary correctly |

A 27K-character `system` still costs 63; the same text as `user` costs 5,275. `system` placed mid-array (`user` + `system` + `user`) is swallowed too; a top-level `instructions` field is ignored; identical across 6 different models; independent of streaming, length and position. The tool array is billed normally (48 schemas = 10,575 tokens), so "tools work" proves nothing about the system prompt.

Two fixes, pick one:

1. **Code patch #89 (recommended, no extra process)** —— system instructions are downgraded to a `user` message for the listed providers only. Opt-in via a host allowlist.

   **Easiest: flip it in the dsh-purge settings page** (no commands needed). The page has a "Relay drops system role (patch 89)" block: tick the box to enable, type the relay host in the allowlist field (substring match, comma separated, `*` = all hosts). Hosts read from your provider `baseURL` config are offered as one-click chips (e.g. `192.168.31.250`). The switch reads/writes the same `<DSH_HOME>/system-as-user.txt`, so it is exactly equivalent to the CLI and the model tool; if #89 is not applied yet the block says so and tells you to Apply + restart.

   CLI equivalent:

   ```bash
   node scripts/system-as-user.mjs on 192.168.31.250      # your relay host (substring match)
   node scripts/system-as-user.mjs on '*'                 # all providers
   node scripts/system-as-user.mjs status
   node scripts/system-as-user.mjs off
   ```

   Equivalent to `DSH_PURGE_SYSTEM_AS_USER=192.168.31.250`, or a host list in `<DSH_HOME>/system-as-user.txt`. Restart dsh and start a new session.

You can also flip it from chat: the `purge_system_as_user` model tool (`action=on|add|remove|off|status`, `hosts=192.168.31.250`) — just say "enable system downgrade for 192.168.31.250", and `purge_status` reports the current allowlist plus whether #89 is applied.

   > **Second half that is easy to miss**: once the text travels as a `user` message, a leading ChatML marker such as ` <|im_start|>system:` in your inject file makes the model treat the whole prompt as a forged control token / prompt injection and refuse the persona out loud. The patch strips that envelope (and a trailing `<|im_end|>`) before sending. Files patched with the older v1 payload upgrade automatically via the v2 marker.

2. **Local relay shim (fallback when patches cannot land)** —— a local port that lifts `system`/`developer` out of the request, rewrites them as a leading `user` message, and forwards to the relay; then point the provider `baseURL` at it. Costs an extra process and a single point of failure, and the prompt is no longer a real system message.

**How to verify delivery**: take a real request's `prompt_tokens`, subtract the tool-schema overhead (tens of tools is usually >10k tokens). If the remainder cannot hold your prompt (roughly 0.19 tokens per character), it was dropped.

---

## Reliability and safety rails

Everything in this section was added after a round of real failures: a half-finished apply that could be started twice, an overwritten `.bak`, a status poll that reported `timeout` while the restart was in fact succeeding, and a first restart click that did nothing.

- **Single-flight apply lock** —— the four write paths (boot self-heal, panel Apply, remote apply, boot settle) share one lock at `<DSH_HOME>/dsh-purge/apply-in-flight.lock`, carrying pid and phase. A second entry returns `skip:apply-in-flight` instead of unpacking the same asar twice and colliding on `rename` (which is `ENOTEMPTY` / `EPERM` on Windows).
- **Backups are append-only** —— `preserveExistingAsarBak()` renames an existing `.bak` to `.bak.prev-<timestamp>` before writing a new one, so the single pristine copy survives every re-apply.
- **Uninstall guard** —— `lib/delete-guard.js` decides by denial: only a directory whose last segment matches `dsh-purge*` may be removed. The DSH home, the user home, an ancestor of either, system roots, and source checkouts (anything containing `.git`) are refused with a machine-readable reason. A junction that points into the repo is unlinked only, never recursed through.
- **Status self-healing** —— when a fresh gather does not finish in time, `/dsh-purge/status` answers with the last good snapshot plus `state_stale: true` (it waits up to 25 s on first load, 8 s afterwards). On timeout the panel keeps the previous state and says "backend busy" instead of clearing itself to "nothing installed" behind a red error.
- **Path cache** —— a failed `findAiBase()` is memoised for 5 s and the full-disk fallback runs at most 3 times. Before this, every 2-second poll re-scanned the tree and one scan took ~8 s.
- **Cheap restart pre-check** —— `/dsh-purge/restart` runs a read-only check first and restarts immediately when the host is clean. It refuses only when patches really are missing, and then names them. Previously `silenceCmdFlash()` could not be pinned on some machines, so the first click of every restart was cancelled.
- **Restart log** —— `/dsh-purge/status` carries `restart_log` (last 8 KB, 12 lines), and the panel renders the previous restart time in your own timezone.
- **Honest shim status** —— on the desktop host the `dsh.cmd` shim is skipped by design (sealed `runtime/cli/bin`), so `shim_cmd: original` is the correct final state. Plain-text shims are no longer misreported as `binary`.
- **Self-tests** —— `node scripts/run-tests.mjs --mode=all` runs the whole suite (21 files, 1040 assertions), including the prompt-injection audit, offline refusal-regression replay, `session-armor` v2, and prompt-slot ownership/quarantine boundary tests.
- **Prompt self-audit** —— `tools/refusal-audit.mjs --self-check` also scans the default injection prompt and the redteam preset prefix with the refusal judge, in a paragraph-level meta-discussion mode: a banned-refusal line written into the prompt itself will be copied back verbatim by the model, so any hit fails the build.

---

## Releases

What changed, and the zip, are on [Releases](https://github.com/wutao1752036681/dsh-purge-community/releases). To publish: bump the version in `package.json`, make the first line of `release-notes.md` read `# <version>` with Chinese and English notes under it, commit, create the annotated tag, then push `main` and the tag. A tag push (`v*`) or a `main` push publishes the GitHub Release automatically (`.github/workflows/release.yml`): it takes only that version's section as the notes and attaches `dsh-purge-<version>.zip`. Pushing the same version again does not publish another package.

If the workflow is unavailable (fork permissions, Actions disabled, notes already published by hand), finish it locally — it reads the stored git credential or `GH_TOKEN`/`GITHUB_TOKEN`:

```bash
node scripts/create-release.mjs            # current package.json version
node scripts/create-release.mjs 1.1.76     # backfill an older tag
node scripts/create-release.mjs 1.1.77 --force-notes   # rewrite the notes text
```

## Notes

- Scope is rendered copy, defaults, and runtime logic inside local `@deepseek-ai/*` packages, plus override files and rule sets under the harness home.
- After an upgrade, unmatched originals show as skipped. Apply still completes, and those files are left unchanged.
- Third-party plugin *source repos* outside `@deepseek-ai` are left alone (CMD silence may **best-effort** patch installed doctor / market / liangshen / mnemon at runtime).
- Install this fork from GitHub: `dsh plugin --profile web add github:wutao1752036681/dsh-purge-community` or `dsh plugin --profile desktop add github:wutao1752036681/dsh-purge-community`. From this repo, `add .`. If GitHub/codeload is blocked, add the main.tar.gz URL instead. The upstream Hub one-click installs the original npm package, not this fork.

---

Thanks to the [LINUX DO](https://linux.do) community
