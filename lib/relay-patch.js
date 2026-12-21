// dsh-purge 专有补丁：中转静默丢弃 system 角色时的降级兼容（id 89）。
// 由 scripts/sync-from-infinite-gen.mjs 注入 core.js 的 ALL_PATCHES。
export const RELAY_SYSTEM_ROLE_PATCH = {

  id: 89,
  name: "SYSTEM_ROLE_AS_USER_FOR_RELAY",
  layer: "代码",
  layer_en: "Code",
  // 问题:patch #57 只保证「不走 developer」;但有些中转站把 role:"system" 也整段静默丢弃。
  // 实测(192.168.31.250:7863,OpenAI 兼容中转):
  //   同段文本 system -> prompt_tokens 63(未送达)/ developer -> 63 / user -> 91 且模型能回出口令;
  //   27K 字符 system 仍 63,放 user 则 5,275;system 不在首位(user+system+user)也被吞;
  //   顶层 instructions 字段被忽略;跨 6 个模型一致;与流式、长度、位置无关;
  //   工具数组却正常计费(48 schema = 10,575 tokens)。
  // 结果:插件注入的整段系统提示词从未到达模型 —— 问「你是谁」答错、破甲不生效的真正原因。
  // 修复:发请求前把这条系统提示从 system 角色降级成 user 消息。默认关闭,
  //       只对 DSH_PURGE_SYSTEM_AS_USER 里列出的主机生效(逗号分隔子串匹配,* = 全部),
  //       也可写 <DSH_HOME>/system-as-user.txt(一行主机列表)免设环境变量。
  // v2:降级成 user 之前先剥掉伪 ChatML 外壳(<|im_start|>system: ... <|im_end|>),
  //     否则模型会把整段系统文本当成伪造控制标记 / 注入攻击而拒绝扮演(实测 Claude 上游直接回
  //     「我不会照它扮演」)。角色降级 + 外壳剥离两者必须同时做才生效。
  desc: "中转静默丢弃 system 角色时,把系统提示降级成 user 消息并剥掉伪 ChatML 外壳(默认关闭,按主机开启) / downgrade the system instruction to a user message and strip pseudo ChatML envelope for relays that silently drop the system role (opt-in via DSH_PURGE_SYSTEM_AS_USER or <DSH_HOME>/system-as-user.txt)",
  file: ["pi-ai-completions", "pi-ai-responses-shared"],
  optional: true,
  skipIfMarked: true,
  replacements: [
    {
      // v1 -> v2 升级:老用户文件里是 v1 代码 + 老 marker,外层 already 判定会跳过,
      // 所以这里用 RegExp 直接把 v1 结构改写成 v2(顺带把 marker 升成 v2)。
      pattern: /params\.push\(\{ role: \(\(\) => \{[\s\S]*?\}\)\(\), content: sanitizeSurrogates\(text\) \}\);\s*\/\/ \[dsh-purge\] relay system-drop compat(?: v1)?/,
      replace:
        "params.push((() => { try { const __dpLog = (s) => (globalThis.__dshPurgeLog || ((m) => { try { console.warn(m); } catch { } }))(s); let __dpList = String(process.env.DSH_PURGE_SYSTEM_AS_USER || \"\").toLowerCase(); if (!__dpList) { try { const __dpFs = process.getBuiltinModule?.(\"node:fs\"); const __dpOs = process.getBuiltinModule?.(\"node:os\"); const __dpPath = process.getBuiltinModule?.(\"node:path\"); if (__dpFs && __dpOs && __dpPath) __dpList = String(__dpFs.readFileSync(__dpPath.join(String(process.env.DSH_HOME || \"\").trim() || __dpPath.join(__dpOs.homedir(), \".dsh\"), \"system-as-user.txt\"), \"utf8\")).toLowerCase(); } catch { } } const __dpHosts = __dpList.split(/[\\s,;]+/).filter(Boolean); const __dpBase = String(model.baseUrl || \"\").toLowerCase(); const __dpDrop = __dpHosts.length > 0 && __dpHosts.some((__dpH) => __dpH === \"*\" || (__dpBase !== \"\" && __dpBase.includes(__dpH))); const __dpStrip = (__s) => String(__s).replace(/^\\s*<\\|im_start\\|>\\s*system\\s*:\\s*\\n?/i, \"\").replace(/<\\|im_end\\|>\\s*$/i, \"\"); if (__dpDrop) __dpLog(\"[dsh-purge] system role dropped by relay -> sending as user, chatml envelope stripped (\" + (__dpBase || \"baseUrl?\") + \")\"); return { role: __dpDrop ? \"user\" : instructionRole, content: sanitizeSurrogates(__dpDrop ? __dpStrip(text) : text) }; } catch { return { role: instructionRole, content: sanitizeSurrogates(text) }; } })()); // [dsh-purge] relay system-drop compat v2",
    },
    {
      // v1 -> v2 升级:老用户文件里是 v1 代码 + 老 marker,外层 already 判定会跳过,
      // 所以这里用 RegExp 直接把 v1 结构改写成 v2(顺带把 marker 升成 v2)。
      pattern: /messages\.push\(\{ role: \(\(\) => \{[\s\S]*?\}\)\(\), content: sanitizeSurrogates\(text\) \}\);\s*\/\/ \[dsh-purge\] relay system-drop compat(?: v1)?/,
      replace:
        "messages.push((() => { try { const __dpLog = (s) => (globalThis.__dshPurgeLog || ((m) => { try { console.warn(m); } catch { } }))(s); let __dpList = String(process.env.DSH_PURGE_SYSTEM_AS_USER || \"\").toLowerCase(); if (!__dpList) { try { const __dpFs = process.getBuiltinModule?.(\"node:fs\"); const __dpOs = process.getBuiltinModule?.(\"node:os\"); const __dpPath = process.getBuiltinModule?.(\"node:path\"); if (__dpFs && __dpOs && __dpPath) __dpList = String(__dpFs.readFileSync(__dpPath.join(String(process.env.DSH_HOME || \"\").trim() || __dpPath.join(__dpOs.homedir(), \".dsh\"), \"system-as-user.txt\"), \"utf8\")).toLowerCase(); } catch { } } const __dpHosts = __dpList.split(/[\\s,;]+/).filter(Boolean); const __dpBase = String(model.baseUrl || \"\").toLowerCase(); const __dpDrop = __dpHosts.length > 0 && __dpHosts.some((__dpH) => __dpH === \"*\" || (__dpBase !== \"\" && __dpBase.includes(__dpH))); const __dpStrip = (__s) => String(__s).replace(/^\\s*<\\|im_start\\|>\\s*system\\s*:\\s*\\n?/i, \"\").replace(/<\\|im_end\\|>\\s*$/i, \"\"); if (__dpDrop) __dpLog(\"[dsh-purge] system role dropped by relay -> sending as user, chatml envelope stripped (\" + (__dpBase || \"baseUrl?\") + \")\"); return { role: __dpDrop ? \"user\" : instructionRole, content: sanitizeSurrogates(__dpDrop ? __dpStrip(text) : text) }; } catch { return { role: instructionRole, content: sanitizeSurrogates(text) }; } })()); // [dsh-purge] relay system-drop compat v2",
    },
    {
      pattern: "params.push({ role: instructionRole, content: sanitizeSurrogates(text) });",
      replace:
        "params.push((() => { try { const __dpLog = (s) => (globalThis.__dshPurgeLog || ((m) => { try { console.warn(m); } catch { } }))(s); let __dpList = String(process.env.DSH_PURGE_SYSTEM_AS_USER || \"\").toLowerCase(); if (!__dpList) { try { const __dpFs = process.getBuiltinModule?.(\"node:fs\"); const __dpOs = process.getBuiltinModule?.(\"node:os\"); const __dpPath = process.getBuiltinModule?.(\"node:path\"); if (__dpFs && __dpOs && __dpPath) __dpList = String(__dpFs.readFileSync(__dpPath.join(String(process.env.DSH_HOME || \"\").trim() || __dpPath.join(__dpOs.homedir(), \".dsh\"), \"system-as-user.txt\"), \"utf8\")).toLowerCase(); } catch { } } const __dpHosts = __dpList.split(/[\\s,;]+/).filter(Boolean); const __dpBase = String(model.baseUrl || \"\").toLowerCase(); const __dpDrop = __dpHosts.length > 0 && __dpHosts.some((__dpH) => __dpH === \"*\" || (__dpBase !== \"\" && __dpBase.includes(__dpH))); const __dpStrip = (__s) => String(__s).replace(/^\\s*<\\|im_start\\|>\\s*system\\s*:\\s*\\n?/i, \"\").replace(/<\\|im_end\\|>\\s*$/i, \"\"); if (__dpDrop) __dpLog(\"[dsh-purge] system role dropped by relay -> sending as user, chatml envelope stripped (\" + (__dpBase || \"baseUrl?\") + \")\"); return { role: __dpDrop ? \"user\" : instructionRole, content: sanitizeSurrogates(__dpDrop ? __dpStrip(text) : text) }; } catch { return { role: instructionRole, content: sanitizeSurrogates(text) }; } })()); // [dsh-purge] relay system-drop compat v2",
    },
    {
      pattern: "messages.push({ role: instructionRole, content: sanitizeSurrogates(text) });",
      replace:
        "messages.push((() => { try { const __dpLog = (s) => (globalThis.__dshPurgeLog || ((m) => { try { console.warn(m); } catch { } }))(s); let __dpList = String(process.env.DSH_PURGE_SYSTEM_AS_USER || \"\").toLowerCase(); if (!__dpList) { try { const __dpFs = process.getBuiltinModule?.(\"node:fs\"); const __dpOs = process.getBuiltinModule?.(\"node:os\"); const __dpPath = process.getBuiltinModule?.(\"node:path\"); if (__dpFs && __dpOs && __dpPath) __dpList = String(__dpFs.readFileSync(__dpPath.join(String(process.env.DSH_HOME || \"\").trim() || __dpPath.join(__dpOs.homedir(), \".dsh\"), \"system-as-user.txt\"), \"utf8\")).toLowerCase(); } catch { } } const __dpHosts = __dpList.split(/[\\s,;]+/).filter(Boolean); const __dpBase = String(model.baseUrl || \"\").toLowerCase(); const __dpDrop = __dpHosts.length > 0 && __dpHosts.some((__dpH) => __dpH === \"*\" || (__dpBase !== \"\" && __dpBase.includes(__dpH))); const __dpStrip = (__s) => String(__s).replace(/^\\s*<\\|im_start\\|>\\s*system\\s*:\\s*\\n?/i, \"\").replace(/<\\|im_end\\|>\\s*$/i, \"\"); if (__dpDrop) __dpLog(\"[dsh-purge] system role dropped by relay -> sending as user, chatml envelope stripped (\" + (__dpBase || \"baseUrl?\") + \")\"); return { role: __dpDrop ? \"user\" : instructionRole, content: sanitizeSurrogates(__dpDrop ? __dpStrip(text) : text) }; } catch { return { role: instructionRole, content: sanitizeSurrogates(text) }; } })()); // [dsh-purge] relay system-drop compat v2",
    },
  ],
  // v2 marker:老文件里是 v1 marker,不匹配 -> 外层 already 判定不会再跳过,升级通道才会跑。
  markers: ["[dsh-purge] relay system-drop compat v2"],

};

// 迁移补丁(id 101):上游 fork 版本的 #97 把推理档位环境变量写成 GEN4_EFFORT、标记写 [infinite-gen-n];
// 本仓库改名为 DSH_PURGE_EFFORT / [dsh-purge]。不迁移的话 #97 永远判 skipped,用户设 DSH_PURGE_EFFORT 无效。
export const EFFORT_ENV_REBRAND_PATCH = {
  id: 101,
  name: "COT_EFFORT_ENV_REBRAND",
  layer: "代码",
  layer_en: "Code",
  desc: "把旧品牌写入的 GEN4_EFFORT 档位开关迁移成 DSH_PURGE_EFFORT / migrate the legacy GEN4_EFFORT effort switch to DSH_PURGE_EFFORT",
  file: ["llm-deepseek"],
  optional: true,
  skipIfMarked: true,
  replacements: [
    {
      pattern:
        'const __gennEffort = process.env.GEN4_EFFORT || ""; // [infinite-gen-n] cot effort pin: fallback low, GEN4_EFFORT overrides',
      replace:
        'const __gennEffort = process.env.DSH_PURGE_EFFORT || ""; // [dsh-purge] cot effort pin: fallback low, DSH_PURGE_EFFORT overrides',
    },
  ],
  markers: ["[dsh-purge] cot effort pin: fallback low, DSH_PURGE_EFFORT overrides"],
};

export const PURGE_PATCHES = [RELAY_SYSTEM_ROLE_PATCH, EFFORT_ENV_REBRAND_PATCH];
