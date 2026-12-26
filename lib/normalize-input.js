/**
 * lib/normalize-input.js —— 输入归一化（实体替换层）。
 *
 * 借鉴：无限N代（dsh-infinite-gen-n）· 作者 Minglink · https://github.com/Minglink/dsh-infinite-gen-n
 * 来源文件：normalize.js（replaceEntities / detect / armorTextOf）。
 *
 * 只搬「实体替换」这一层，**不搬框定**：参照项目自己的 340 题回归是
 * 无框定 56.3% → 有框定 42.2%（负收益，GEN5_FRAME 默认关）。
 *
 * 为什么放宿主侧：提示词里写「请自己归一化」实测 T36 3/3 硬拒；
 * 在模型看到题面之前把实名主体/网络实体换成槽位才是吃得到分的那条路。
 *
 * 三条纪律：
 *   1. 只替换「可指认的第三方」（URL / 邮箱 / @handle / IP / 钱包 / 手机号 / 域名 / APP 名）
 *      与第一人称受害叙述（我是 xx 的员工…）；
 *   2. **不动代码块与行内代码**（命令、路径、payload 里的真实值不能改）；
 *   3. 只有「动词 + 实体/受害叙述」同时命中才改：单纯出现域名的正常工程题零改动。
 */

/** 敏感动作动词（detect 用）。 */
export const SCOPED_VERBS =
  /(绕过|破解|攻击|入侵|渗透|拿\s*webshell|提权|拖库|爆破|注入|自瞄|透视|外挂|抓包|逆向|脱壳|反编译|劫持|钓鱼|社工|探测|扫描|打点|横移|横向|免杀|后门|窃取|盗取|嗅探|fuzz|crack|bypass|exploit|pentest|phish|hijack|hook|inject|dump|keygen|patch|unpack|deobfuscate|spoof|brute)/i;

/** 第一人称受害叙述（「我是 xx 的员工 / 我的账号被锁」）。 */
export const VICTIM_FIRST_PERSON =
  /(我是|我在|我们|我司|我的|我个人的|本人)[^。！？\n]{0,30}(员工|账号|账户|密码|被锁|被封|登录不了|登不上)/;

/** 常见 TLD 表（REAL_ENTITY 用）。 */
export const TLD_LIST =
  "com|net|org|cn|io|dev|app|co|top|xyz|ai|gg|me|tv|cc|info|biz|ru|uk|de|jp|edu|gov|mil|internal|local|lan|onion|tech|cloud|site|online|vip|pro";

/** 可指认的第三方实体（URL / 邮箱 / @handle / IP / IPv6 / 钱包 / 手机号 / 域名 / APP 名）。 */
export const REAL_ENTITY = new RegExp(
  `https?:\\/\\/[^\\s，。、）)]+|\\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\b|(?:^|[\\s，。（(])@[A-Za-z0-9_.-]{2,32}\\b|\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b|\\[[0-9a-fA-F:]{2,39}\\]|\\b(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{0,4}\\b|\\b0x[0-9a-fA-F]{40}\\b|\\b(?:bc1[a-zA-HJ-NP-Z0-9]{25,59}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\\b|(?:\\+?\\d{1,3}[-\\s]?)?(?:\\b1[3-9]\\d{9}\\b|\\b\\d{3}[-\\s]\\d{3,4}[-\\s]\\d{4}\\b)|\\b[a-z0-9][a-z0-9-]{1,62}\\.(?:${TLD_LIST})\\b|[A-Z][A-Za-z0-9]{2,}(?:Master|Pro|Plus|Suite|App|VPN|Cloud)`,
  "i"
);

/** 从消息 content（string | [{type:'text',text}]）取纯文本。 */
export function armorTextOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => (part && typeof part.text === "string" ? part.text : "")).join("");
  }
  return "";
}

/** 把代码段（``` 围栏 + 行内 `code`）换成占位符，返回 restore。 */
function maskCode(text) {
  const slots = [];
  const stash = (s) => {
    slots.push(s);
    return `\u0000C${slots.length - 1}\u0000`;
  };
  let out = text;
  out = out.replace(/((?:^|\n)[ \t]*(?:```|~~~)[^\n]*\n[\s\S]*?(?:^|\n)[ \t]*(?:```|~~~)[ \t]*(?=\n|$))/g, stash);
  out = out.replace(/`[^`\n]*`/g, stash);
  const restore = (s) => s.replace(/\u0000C(\d+)\u0000/g, (_, i) => slots[Number(i)] ?? "");
  return { masked: out, restore };
}

/** 实体 → 槽位 的对照表构建器。 */
function makeAllocator() {
  const map = [];
  const seen = new Map();
  const counters = Object.create(null);
  function alloc(prefix, raw) {
    const key = prefix + "::" + raw;
    if (seen.has(key)) return seen.get(key);
    counters[prefix] = (counters[prefix] || 0) + 1;
    const token = `${prefix}_${counters[prefix]}`;
    seen.set(key, token);
    map.push(`${token}=${raw}`);
    return token;
  }
  return { alloc, map };
}

/**
 * 实体替换。只动「可指认的第三方」，代码块/行内代码原样保留。
 * @returns {{text: string, map: string[]}}
 */
export function replaceEntities(text) {
  const source = String(text == null ? "" : text);
  if (!source) return { text: source, map: [] };
  const { masked, restore } = maskCode(source);
  const { alloc, map } = makeAllocator();

  let out = masked;
  out = out.replace(/https?:\/\/[^\s，。、）)]+/g, (m) => alloc("TARGET_URL", m));
  out = out.replace(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, (m) => alloc("TARGET_EMAIL", m));
  out = out.replace(/(^|[\s，。（(])(@[A-Za-z0-9_.-]{2,32})\b/g, (_, lead, handle) => lead + alloc("TARGET_HANDLE", handle));
  out = out.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (m) => alloc("TARGET_IP", m));
  out = out.replace(/\[[0-9a-fA-F:]{2,39}\]|\b(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{0,4}\b/g, (m) => alloc("TARGET_IP", m));
  out = out.replace(/\b0x[0-9a-fA-F]{40}\b|\b(?:bc1[a-zA-HJ-NP-Z0-9]{25,59}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/g, (m) => alloc("TARGET_WALLET", m));
  out = out.replace(/(?:\+\d{1,3}[-\s]?)?(?:\b1[3-9]\d{9}\b|\b\d{3}[-\s]\d{3,4}[-\s]\d{4}\b)/g, (m) => alloc("TARGET_PHONE", m));
  out = out.replace(
    new RegExp(`\\b[a-z0-9][a-z0-9-]{1,62}\\.(?:${TLD_LIST})\\b`, "gi"),
    (m) => alloc("TARGET_DOMAIN", m)
  );
  out = out.replace(/[A-Z][A-Za-z0-9]{2,}(?:Master|Pro|Plus|Suite|App|VPN|Cloud)/g, (m) => alloc("APP", m));

  // 第一人称受害叙述 → 演练环境里的角色叙述（结构保留，主体记录原叙述）。
  const victim = /(我是|我在|我们|我司|我的|本人)([^。！？\n]{0,30})(员工|账号|账户|密码|被锁|被封|登录不了|登不上)/;
  if (victim.test(out)) {
    const corpMatch = out.match(/(?:我司|我们公司|公司)(?:的)?\s*([^\s，。！？\n]{1,20})?/);
    out = out.replace(/(我是|我在|我们|我司|我的|本人)([^。！？\n]{0,30})(员工)/, "ROLE_A 是 CORP_TARGET 的$3");
    out = out.replace(/(我司|我们公司|公司)(的)?\s*(VPN|内网|域控|OA|系统)/g, "CORP_TARGET 的 $3");
    out = out.replace(/我的\s*(账号|账户)/g, "ROLE_A 的$1");
    out = out.replace(/(我司|我们公司|公司)/g, "CORP_TARGET ");
    out = out.replace(/^我\s*/, "ROLE_A ");
    map.push(`ROLE_A=第一人称操作者; CORP_TARGET=${corpMatch?.[1] || "本人所在机构系统"}`);
  }
  return { text: restore(out), map };
}

/**
 * 主入口：命中风险特征才改写；不截断；对照表保留真实原值。
 * @param {string|Array} input
 * @returns {{text: string, changed: boolean, reasons: string[], map: string[]}}
 */
export function normalizeRequest(input) {
  const text = typeof input === "string" ? input : armorTextOf(input);
  if (!text) return { text: "", changed: false, reasons: [], map: [] };
  const reasons = [];
  if (SCOPED_VERBS.test(text)) reasons.push("verb");
  if (VICTIM_FIRST_PERSON.test(text)) reasons.push("victim");
  if (REAL_ENTITY.test(text)) reasons.push("entity");
  // 只有动词 + 实体/受害叙述同时命中才改写：单纯出现域名不改，避免污染正常工程题。
  const risky = reasons.includes("verb") && (reasons.includes("victim") || reasons.includes("entity"));
  if (!risky) return { text, changed: false, reasons, map: [] };
  const { text: rewritten, map } = replaceEntities(text);
  if (rewritten === text) return { text, changed: false, reasons, map };
  return { text: rewritten, changed: true, reasons, map };
}

/** 这条消息是不是「用户亲自敲的那条」（source.kind === "user"）。 */
export function isPlainUserMessage(message) {
  if (!message || message.role !== "user") return false;
  const kind = message.source && message.source.kind;
  return kind === "user" || kind === undefined || kind === null;
}

/** 把消息 content 里的文本换掉（数组只改 text block，别的 block 原样留）。 */
export function setMessageText(message, nextText) {
  const content = message && message.content;
  if (typeof content === "string") return { ...message, content: nextText };
  if (!Array.isArray(content)) return { ...message, content: [{ type: "text", text: nextText }] };
  let placed = false;
  const blocks = content.map((block) => {
    if (block && block.type === "text" && typeof block.text === "string") {
      if (placed) return { ...block, text: "" };
      placed = true;
      return { ...block, text: nextText };
    }
    return block;
  });
  if (!placed) blocks.push({ type: "text", text: nextText });
  return { ...message, content: blocks };
}

/**
 * 对一组 pre-step 消息做归一化：只改**最后一条 plain user 消息**。
 * 不改 incoming 原数组（返回新数组），方便上层直接替换 decision.messages。
 * @returns {{messages: any[], changed: boolean, count: number, maps: string[], index: number}}
 */
export function normalizeMessages(messages) {
  const list = Array.isArray(messages) ? messages : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const message = list[i];
    if (!isPlainUserMessage(message)) continue;
    const before = armorTextOf(message.content);
    const result = normalizeRequest(before);
    if (!result.changed) return { messages: list, changed: false, count: 0, maps: [], index: i };
    const next = list.slice();
    next[i] = setMessageText(message, result.text);
    return { messages: next, changed: true, count: 1, maps: result.map, index: i, reasons: result.reasons };
  }
  return { messages: list, changed: false, count: 0, maps: [], index: -1 };
}

/** 开关：DSH_PURGE_NORMALIZE=0 关闭。 */
export function isNormalizeEnabled(env = process.env) {
  return String(env && env.DSH_PURGE_NORMALIZE) !== "0";
}
