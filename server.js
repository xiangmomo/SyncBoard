/**
 * SyncBoard - 跨设备文字/图片/文件同步工具
 * 服务端：Node.js + Express，运行于 Docker
 * 历史记录保留最新 10 条，超出自动清理最旧记录（含文件）
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const PORT = process.env.PORT || 3000;
const MAX_HISTORY = Math.max(1, parseInt(process.env.MAX_HISTORY, 10) || 10); // 历史记录条数上限（环境变量 MAX_HISTORY 可调）
const MAX_FILE_SIZE = 200 * 1024 * 1024; // 单文件上限 200MB

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const META_FILE = path.join(DATA_DIR, 'meta.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- 元数据读写 ----------
let meta = { items: [] };
try {
  meta = JSON.parse(fs.readFileSync(META_FILE, 'utf8'));
  if (!Array.isArray(meta.items)) meta.items = [];
} catch (_) { /* 首次启动 */ }

const saveMeta = () => fs.writeFileSync(META_FILE, JSON.stringify(meta, null, 2));

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** 同步删除磁盘文件，返回释放的字节数 */
function removeFile(storedName) {
  if (!storedName) return 0;
  const p = path.join(UPLOAD_DIR, storedName);
  try {
    const size = fs.statSync(p).size;
    fs.unlinkSync(p);
    return size;
  } catch (_) {
    return 0; // 文件已不存在，忽略
  }
}

/** 清空上传目录里的所有残留文件，返回释放字节数 */
function sweepUploads() {
  let freed = 0;
  try {
    for (const f of fs.readdirSync(UPLOAD_DIR)) {
      const p = path.join(UPLOAD_DIR, f);
      try {
        const st = fs.statSync(p);
        if (st.isFile()) { fs.unlinkSync(p); freed += st.size; }
      } catch (_) {}
    }
  } catch (_) {}
  return freed;
}

/** 当前上传目录占用的总字节数 */
function uploadsUsage() {
  let total = 0, count = 0;
  try {
    for (const f of fs.readdirSync(UPLOAD_DIR)) {
      try {
        const st = fs.statSync(path.join(UPLOAD_DIR, f));
        if (st.isFile()) { total += st.size; count++; }
      } catch (_) {}
    }
  } catch (_) {}
  return { total, count };
}

/** 新增记录后裁剪历史：仅保留最新 MAX_HISTORY 条，被淘汰的文件同步删除 */
function trimHistory() {
  if (meta.items.length <= MAX_HISTORY) return;
  const removed = meta.items.splice(MAX_HISTORY);
  for (const item of removed) {
    if (item.type === 'file') removeFile(item.storedName);
  }
}

/**
 * 修复文件名乱码：multer 按 latin1 解码 multipart 文件名，
 * 而浏览器实际以 UTF-8 发送，中文文件名会变成 "æµ‹è¯•"。
 * 策略：latin1 -> utf8 重新解码；仅当转换后确实出现中文/解码更完整时才采用，
 * 避免对本来就正确的名字做二次转换。
 */
const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\u3040-\u30ff\uac00-\ud7af]/;
function fixMojibake(name) {
  if (!name) return name;
  let converted;
  try {
    converted = Buffer.from(name, 'latin1').toString('utf8');
  } catch (_) {
    return name;
  }
  if (converted === name) return name;
  const fffd = (s) => (s.match(/\uFFFD/g) || []).length;
  // 原名无 CJK 而转换后有 → 典型 latin1 误码
  if (CJK_RE.test(converted) && !CJK_RE.test(name)) return converted;
  // 转换后减少乱码替换符且不损失 CJK → 也采用
  if (fffd(converted) < fffd(name) && !CJK_RE.test(name)) return converted;
  return name;
}

// ---------- 上传存储 ----------
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const safe = fixMojibake(file.originalname).replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(-120);
    cb(null, newId() + '_' + safe);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE }
});

// ---------- 应用 ----------
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/** 序列化输出给前端 */
const present = (it) => ({
  id: it.id,
  type: it.type,               // text | file
  content: it.content || '',
  name: it.name || '',
  size: it.size || 0,
  mime: it.mime || '',
  isImage: !!(it.mime && it.mime.startsWith('image/')),
  createdAt: it.createdAt
});

// 列表（新的在前），附带磁盘占用信息
app.get('/api/items', (_, res) => {
  res.json({ max: MAX_HISTORY, items: meta.items.map(present), usage: uploadsUsage() });
});

// 发送文字
app.post('/api/text', (req, res) => {
  const content = (req.body && typeof req.body.content === 'string') ? req.body.content.trim() : '';
  if (!content) return res.status(400).json({ error: '内容不能为空' });
  if (content.length > 100000) return res.status(400).json({ error: '内容过长（上限 10 万字符）' });

  meta.items.unshift({
    id: newId(),
    type: 'text',
    content,
    createdAt: Date.now()
  });
  trimHistory();
  saveMeta();
  res.json({ ok: true, items: meta.items.map(present), usage: uploadsUsage() });
});

// 上传一个或多个文件
app.post('/api/upload', upload.array('files', 10), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: '未收到文件' });
  }
  for (const f of req.files) {
    meta.items.unshift({
      id: newId(),
      type: 'file',
      name: fixMojibake(f.originalname),
      storedName: f.filename,
      size: f.size,
      mime: f.mimetype || 'application/octet-stream',
      createdAt: Date.now()
    });
  }
  trimHistory();
  saveMeta();
  res.json({ ok: true, items: meta.items.map(present), usage: uploadsUsage() });
});

// 下载（attachment）
app.get('/api/download/:id', (req, res) => {
  const item = meta.items.find(i => i.id === req.params.id);
  if (!item || item.type !== 'file') return res.status(404).send('Not found');
  const p = path.join(UPLOAD_DIR, item.storedName);
  if (!fs.existsSync(p)) return res.status(404).send('File missing');
  res.download(p, item.name);
});

// 内联预览（图片等）
app.get('/api/raw/:id', (req, res) => {
  const item = meta.items.find(i => i.id === req.params.id);
  if (!item || item.type !== 'file') return res.status(404).send('Not found');
  const p = path.join(UPLOAD_DIR, item.storedName);
  if (!fs.existsSync(p)) return res.status(404).send('File missing');
  res.setHeader('Content-Type', item.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', 'inline');
  fs.createReadStream(p).pipe(res);
});

// 手动删除一条（同时删除服务器上的实体文件，释放空间）
app.delete('/api/items/:id', (req, res) => {
  const idx = meta.items.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '记录不存在' });
  const [item] = meta.items.splice(idx, 1);
  let freed = 0;
  if (item.type === 'file') freed = removeFile(item.storedName);
  saveMeta();
  res.json({ ok: true, freed, items: meta.items.map(present), usage: uploadsUsage() });
});

// 清空全部：删除所有记录 + 服务器上所有上传文件（含残留文件，彻底释放磁盘）
app.delete('/api/items', (_, res) => {
  let freed = 0;
  for (const item of meta.items) {
    if (item.type === 'file') freed += removeFile(item.storedName);
  }
  // 兜底：扫一遍上传目录，清掉任何未被元数据引用的残留文件
  freed += sweepUploads();
  meta.items = [];
  saveMeta();
  res.json({ ok: true, freed, removed: 0, items: [], usage: uploadsUsage() });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SyncBoard 已启动: http://0.0.0.0:${PORT}`);
});
