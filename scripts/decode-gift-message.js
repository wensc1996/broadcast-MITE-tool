#!/usr/bin/env node
/**
 * 礼物消息体离线解析脚本（纯 Node，不需要 Electron）。
 *
 * 用法：
 *   node scripts/decode-gift-message.js --self-test
 *   node scripts/decode-gift-message.js <base64>
 *   node scripts/decode-gift-message.js --file <样本文件: base64 或 hex>
 *   node scripts/decode-gift-message.js --log ["日志路径"]
 *
 * 日志默认读 %APPDATA%/mite-broadcast-tool/douyin-probe.log，
 * 自动提取 [GIFT-RAW] / [PARSE-ERROR] / [FRAME-ERROR] 里的 base64。
 *
 * 输出两部分：
 *   1) 通用 protobuf 字段树（不依赖 model.js 生成类，结构变了也能看到）
 *   2) model.js 生成类逐个 getter 的调用结果/异常（定位是哪一步断掉）
 */

const Path = require('path');
const Fs = require('fs');

const MODEL_PATH = Path.join(__dirname, '..', 'src', 'renderer', 'public', 'js', 'model.js');
const DEFAULT_LOG = Path.join(
  process.env.APPDATA || process.env.HOME || '.',
  'mite-broadcast-tool',
  'douyin-probe.log'
);

require(MODEL_PATH);
const protoObj = globalThis.proto;

function readVarint(buf, pos) {
  let value = 0;
  let shift = 0;
  let p = pos;
  while (p < buf.length && shift <= 63) {
    const byte = buf[p++];
    value += (byte & 0x7f) * Math.pow(2, shift);
    if ((byte & 0x80) === 0) return { value, next: p };
    shift += 7;
  }
  return null;
}

function hex(buf, limit = 24) {
  const n = Math.min(buf.length, limit);
  let out = '';
  for (let i = 0; i < n; i++) out += buf[i].toString(16).padStart(2, '0');
  return out + (buf.length > limit ? '…' : '');
}

function asText(buf) {
  if (!buf.length || buf.length > 256) return null;
  const text = buf.toString('utf8');
  if (!text.trim() || text.includes('\uFFFD')) return null;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return null;
  }
  return text;
}

function parseWire(buf, depth = 0, maxFields = 120) {
  const nodes = [];
  let pos = 0;
  while (pos < buf.length && nodes.length < maxFields) {
    const tag = readVarint(buf, pos);
    if (!tag) break;
    const field = Math.floor(tag.value / 8);
    const wire = tag.value % 8;
    pos = tag.next;
    if (field <= 0 || wire > 5) break;
    const node = { field, wire };

    if (wire === 0) {
      const v = readVarint(buf, pos);
      if (!v) break;
      pos = v.next;
      node.value = v.value;
    } else if (wire === 1 || wire === 5) {
      const size = wire === 1 ? 8 : 4;
      if (pos + size > buf.length) break;
      node.value = `${size * 8}bit:${hex(buf.subarray(pos, pos + size), size)}`;
      pos += size;
    } else if (wire === 2) {
      const len = readVarint(buf, pos);
      if (!len) break;
      pos = len.next;
      const chunk = buf.subarray(pos, pos + len.value);
      pos += len.value;
      if (pos > buf.length) break;
      node.len = len.value;
      node.hex = hex(chunk, 16);
      const text = asText(chunk);
      if (text !== null) {
        node.value = `str:${JSON.stringify(text)}`;
      } else if (depth < 3 && chunk.length > 2) {
        const children = parseWire(chunk, depth + 1, 40);
        const plausible =
          children.length > 0 &&
          children.every((c) => c.field > 0 && c.field < 200 && c.wire <= 5);
        if (plausible) node.children = children;
      }
    } else {
      break;
    }
    nodes.push(node);
  }
  return nodes;
}

function formatWire(nodes, indent = 0) {
  const pad = '  '.repeat(indent);
  return nodes
    .map((node) => {
      let line = `${pad}#${node.field} w${node.wire}`;
      if (node.len !== undefined) line += ` len=${node.len}`;
      if (node.value !== undefined) {
        line += typeof node.value === 'number' ? ` = ${node.value}` : ` ${node.value}`;
      }
      if (!node.children && node.hex) line += ` hex=${node.hex}`;
      if (node.children?.length) line += `\n${formatWire(node.children, indent + 1)}`;
      return line;
    })
    .join('\n');
}

function describe(value) {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `array(${value.length}) [${value.slice(0, 3).map(describe).join(', ')}]`;
  }
  return `${value?.constructor?.name || 'object'}`;
}

function callGetter(obj, names) {
  for (const name of names) {
    if (typeof obj?.[name] !== 'function') continue;
    try {
      return { ok: true, value: obj[name](), name };
    } catch (e) {
      return { ok: false, value: String(e), name };
    }
  }
  return { ok: false, value: 'getter 不存在', name: names.join('/') };
}

function generatedReport(buf) {
  const lines = [];
  const GiftMessage = protoObj?.GiftMessage;
  if (!GiftMessage) {
    lines.push('  proto.GiftMessage 不可用，model.js 可能未正确加载');
    return lines;
  }
  let data;
  try {
    data = GiftMessage.deserializeBinary(buf);
    lines.push('  deserializeBinary: OK');
  } catch (e) {
    lines.push(`  deserializeBinary: 失败 ${e}`);
    return lines;
  }

  const getterNames = Object.getOwnPropertyNames(GiftMessage.prototype)
    .filter((n) => n.startsWith('get'))
    .sort();
  lines.push(`  GiftMessage getters(${getterNames.length}): ${getterNames.join(', ')}`);

  const common = callGetter(data, ['getCommon']);
  lines.push(`  common          = ${common.ok ? describe(common.value) : `ERR ${common.value}`}`);
  if (common.ok && common.value) {
    const desc = callGetter(common.value, ['getDescribe']);
    const createTime = callGetter(common.value, ['getCreatetime', 'getCreateTime']);
    const msgId = callGetter(common.value, ['getMsgid', 'getMsgId']);
    lines.push(`  common.describe = ${desc.ok ? describe(desc.value) : `ERR ${desc.value}`}`);
    lines.push(`  common.createTime = ${createTime.ok ? describe(createTime.value) : `ERR ${createTime.value}`}`);
    lines.push(`  common.msgId   = ${msgId.ok ? describe(msgId.value) : `ERR ${msgId.value}`}`);
  }

  const user = callGetter(data, ['getUser']);
  lines.push(`  user            = ${user.ok ? describe(user.value) : `ERR ${user.value}`}`);
  if (user.ok && user.value) {
    const nick = callGetter(user.value, ['getNickname']);
    lines.push(`  user.nickname  = ${nick.ok ? describe(nick.value) : `ERR ${nick.value}`}`);
  }

  for (const [label, names] of [
    ['repeatcount', ['getRepeatcount', 'getRepeatCount']],
    ['repeatend', ['getRepeatend', 'getRepeatEnd']],
    ['giftid', ['getGiftid', 'getGiftId']],
  ]) {
    const r = callGetter(data, names);
    lines.push(`  ${label.padEnd(15)} = ${r.ok ? describe(r.value) : `ERR ${r.value}`}`);
  }

  const gift = callGetter(data, ['getGift']);
  lines.push(`  gift            = ${gift.ok ? describe(gift.value) : `ERR ${gift.value}`}`);
  if (gift.ok && gift.value) {
    for (const [label, names] of [
      ['gift.name', ['getName']],
      ['gift.describe', ['getDescribe']],
      ['gift.diamond', ['getDiamondcount', 'getDiamondCount']],
      ['gift.image', ['getImage']],
    ]) {
      const r = callGetter(gift.value, names);
      lines.push(`  ${label.padEnd(15)} = ${r.ok ? describe(r.value) : `ERR ${r.value}`}`);
    }
    const image = callGetter(gift.value, ['getImage']);
    if (!image.ok || image.value === undefined || image.value === null) {
      lines.push('  >>> 注意：gift.image 为空，旧代码 getImage().getUrllistList()[0] 会抛 TypeError，整条礼物消息被丢弃');
      try {
        image.value.getUrllistList();
      } catch (e) {
        lines.push(`  >>> 复现旧代码异常: ${e.constructor.name}: ${e.message}`);
      }
    } else {
      const urls = callGetter(image.value, ['getUrllistList']);
      lines.push(`  gift.image.urls = ${urls.ok ? describe(urls.value) : `ERR ${urls.value}`}`);
    }
  }
  return lines;
}

function report(buf, title) {
  console.log(`\n=== ${title} (bytes=${buf.length}) ===`);
  console.log('--- 通用 protobuf 字段树 ---');
  console.log(formatWire(parseWire(buf)));
  console.log('--- model.js 生成类解析 ---');
  generatedReport(buf).forEach((line) => console.log(line));
}

function parseInput(text) {
  const clean = text.trim().replace(/\s+/g, '');
  if (/^[0-9a-fA-F]+$/.test(clean) && clean.length % 2 === 0 && !/^[0-9]+$/.test(clean)) {
    return Buffer.from(clean, 'hex');
  }
  return Buffer.from(clean, 'base64');
}

function fromLog(logPath) {
  if (!Fs.existsSync(logPath)) {
    console.error(`日志文件不存在: ${logPath}`);
    process.exitCode = 1;
    return;
  }
  let content = Fs.readFileSync(logPath, 'utf8');
  // 只解析最后一次「点连接」之后的记录，避免和以前的日志混在一起
  const marker = '===== 消息体转储开始';
  const markerPos = content.lastIndexOf(marker);
  if (markerPos >= 0) {
    content = content.slice(markerPos);
    console.log('仅解析最后一次点击「连接」之后的记录');
  }

  const methodCounts = {};
  const samples = [];
  const seen = new Set();
  for (const line of content.split(/\r?\n/)) {
    if (!/\[(?:MSG-BODY|GIFT-RAW|PARSE-ERROR|FRAME-ERROR|IMFETCH-RAW)\]/.test(line)) continue;
    const b64 = (line.match(/base64=([A-Za-z0-9+/=]+)/) || [])[1];
    const method =
      (line.match(/method=(\S+)/) || [])[1] || (/IMFETCH-RAW/.test(line) ? '(imfetch)' : '(frame)');
    const kind = (line.match(/\[(MSG-BODY|GIFT-RAW|PARSE-ERROR|FRAME-ERROR|IMFETCH-RAW)\]/) || [])[1] || 'MSG-BODY';
    if (!b64) continue;
    methodCounts[method] = (methodCounts[method] || 0) + 1;
    if (seen.has(b64)) continue;
    seen.add(b64);
    samples.push({ method, b64, kind });
  }

  console.log(`\n日志 ${logPath}`);
  console.log(`提取到 ${samples.length} 条不重复的消息体`);
  console.log('\n--- method 统计 ---');
  console.log(JSON.stringify(methodCounts, null, 2) || '(无)');

  // 只把礼物 / 解码异常样本展开成字段树，弹幕类消息仅计入统计
  const detailed = samples.filter(
    (s) => /gift/i.test(s.method) || s.kind === 'PARSE-ERROR' || s.kind === 'FRAME-ERROR'
  );
  console.log(`\n--- 展开解析 ${Math.min(detailed.length, 20)} 条（礼物/异常帧）---`);
  detailed.slice(-20).forEach((sample, index) => {
    try {
      report(Buffer.from(sample.b64, 'base64'), `样本 #${index + 1} ${sample.method}`);
    } catch (e) {
      console.error(`样本 #${index + 1} 解析失败: ${e}`);
    }
  });
}

function selfTest() {
  const P = protoObj;
  if (!P?.GiftMessage) throw new Error('model.js 未导出 proto.GiftMessage');
  const msg = new P.GiftMessage();
  const common = new P.Common();
  common.setDescribe('送给主播 1 个人气票');
  common.setCreatetime(Math.floor(Date.now() / 1000));
  common.setMsgid(123456789);
  msg.setCommon(common);
  const gift = new P.GiftStruct();
  gift.setName('人气票');
  gift.setDescribe('人气票');
  gift.setDiamondcount(1);
  msg.setGift(gift); // 故意不设置 image：复现旧代码崩溃场景
  const user = new P.User();
  user.setNickname('测试用户');
  msg.setUser(user);
  msg.setRepeatcount(1);
  msg.setRepeatend(0);

  const buf = Buffer.from(msg.serializeBinary());
  console.log(`自检样本 base64=${buf.toString('base64')}`);
  report(buf, 'self-test / WebcastGiftMessage（无 image）');
}

function usage() {
  console.log([
    '礼物消息体解析脚本',
    '  node scripts/decode-gift-message.js --self-test',
    '  node scripts/decode-gift-message.js <base64>',
    '  node scripts/decode-gift-message.js --file <base64或hex文件>',
    '  node scripts/decode-gift-message.js --log [日志路径]',
    `  默认日志: ${DEFAULT_LOG}`,
    '点「连接」后每条消息体写为 [MSG-BODY] ... base64=...',
    '礼物消息另有 [GIFT-RAW] 与字段树；--log 只解析最后一次连接',
  ].join('\n'));
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length || args[0] === '--help' || args[0] === '-h') return usage();
  try {
    if (args[0] === '--self-test') return selfTest();
    if (args[0] === '--log') return fromLog(args[1] || DEFAULT_LOG);
    if (args[0] === '--file') {
      if (!args[1]) throw new Error('--file 需要文件路径');
      return report(parseInput(Fs.readFileSync(args[1], 'utf8')), args[1]);
    }
    return report(parseInput(args[0]), '命令行输入');
  } catch (e) {
    console.error(`解析失败: ${e.stack || e}`);
    process.exitCode = 1;
  }
}

main();
