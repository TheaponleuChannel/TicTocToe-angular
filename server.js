/* ═══════════════════════════════════════════════════════════
   NEON GOMOKU  |  server.js
   Node.js + Socket.IO — cross-device multiplayer backend
   Hardened with session rejoin tokens, strict validation,
   rate limiting, safe static serving, and security headers.
   ═══════════════════════════════════════════════════════════ */
'use strict';
const http   = require('http');
const https  = require('https');
const path   = require('path');
const fs     = require('fs');
const crypto = require('crypto');
const { Server } = require('socket.io');

const PORT                   = process.env.PORT || 3000;
const WIN_LENGTH             = 5;
const GRID_START             = 12;
const MAX_GRID               = 48;
const DISCONNECT_GRACE       = 30000;
const MATCH_READY_MS         = 15000;
const MAX_ROOMS              = 2000;
const MAX_QUEUE_SIZE         = 2000;
const MAX_CONNECTIONS_PER_IP = 30;
const ROOM_IDLE_TTL_MS       = 30 * 60 * 1000; // 30 minutes
const TTS_TIMEOUT_MS         = 5000;
const TTS_MAX_BYTES          = 256 * 1024; // 256 KB
const TTS_RATE_LIMIT_MAX     = 30;
const TTS_RATE_LIMIT_WINDOW  = 60 * 1000;
const TRUST_PROXY            = process.env.TRUST_PROXY === '1';

const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN ||
  'https://tictoctoe-angular.vercel.app,http://localhost:4200')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const CLIENT_ORIGIN_SET = new Set(CLIENT_ORIGINS);

const CODE_REGEX = /^[A-Z0-9]{6}$/;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{16,128}$/;

/* ── Security & validation helpers ─────────────────────── */
function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function sanitizeText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  // Strip ASCII control chars, DEL, and Unicode bidi override characters
  return raw
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeCode(raw) {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toUpperCase();
  return CODE_REGEX.test(clean) ? clean : '';
}

function sanitizePlayerId(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().slice(0, 64);
  return /^[A-Za-z0-9_-]{4,64}$/.test(clean) ? clean : fallback;
}

function generateToken() {
  return crypto.randomBytes(24).toString('base64url');
}

function timingSafeTokenEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getClientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

/* ── Sliding-window rate limiter ───────────────────────── */
class RateLimiter {
  constructor() {
    this.buckets = new Map();
  }

  allow(key, max, windowMs) {
    const now = Date.now();
    let entry = this.buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, entry);
    }
    entry.count++;
    return entry.count <= max;
  }

  cleanup() {
    const now = Date.now();
    for (const [k, v] of this.buckets.entries()) {
      if (now >= v.resetAt) this.buckets.delete(k);
    }
  }
}

const httpRateLimiter = new RateLimiter();
const ipConnections   = new Map();

/* ── HTTP Security Headers ─────────────────────────────── */
const CSP_CONNECT_ORIGINS = CLIENT_ORIGINS.join(' ');
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  `connect-src 'self' ws: wss: ${CSP_CONNECT_ORIGINS}`,
  `media-src 'self' blob: ${CSP_CONNECT_ORIGINS}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

function setSecurityHeaders(res, { corp = 'same-origin' } = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', corp);
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
}

/* ── Room store & Matchmaking queue ────────────────────── */
const rooms = new Map();
const pendingMatches = new Map();
let matchQueue = [];

function removeFromQueue(socketId) {
  matchQueue = matchQueue.filter(entry => entry.id !== socketId);
}

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[crypto.randomInt(chars.length)];
    }
    if (!rooms.has(code) && !pendingMatches.has(code)) return code;
  }
  throw new Error('Failed to generate unique room code');
}

function removeSocketFromAllRooms(socket, reason = 'left') {
  for (const [code, room] of rooms.entries()) {
    const player = room.players.find(p => p.id === socket.id);
    if (!player) continue;
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    room.players = room.players.filter(p => p !== player);
    socket.leave(code);
    socket.to(code).emit('room:opponent-left', {
      nickname: player.nickname,
      reason,
      message: `${player.nickname} left the game`,
    });
    if (room.players.length === 0) {
      rooms.delete(code);
    } else {
      room.status = 'waiting';
      room.rematch.clear();
      room.lastActivityAt = Date.now();
    }
  }
}

function cancelPendingMatch(matchId, actorSocketId, reason) {
  const pending = pendingMatches.get(matchId);
  if (!pending) return;
  clearTimeout(pending.timeout);
  pendingMatches.delete(matchId);

  for (const p of pending.players) {
    const sock = io.sockets.sockets.get(p.id);
    if (!sock || !sock.connected) continue;
    if (p.id === actorSocketId) {
      sock.emit('match:cancelled');
    } else if (reason === 'timeout' && !p.accepted) {
      sock.emit('match:cancelled');
    } else {
      removeFromQueue(p.id);
      if (matchQueue.length < MAX_QUEUE_SIZE) {
        matchQueue.unshift({ id: p.id, playerId: p.playerId, nickname: p.nickname });
      }
      sock.emit('match:declined', { requeued: true, reason });
    }
  }
  tryMatchQueue();
}

function tryMatchQueue() {
  matchQueue = matchQueue.filter(entry => {
    const sock = io.sockets.sockets.get(entry.id);
    return sock && sock.connected;
  });

  while (matchQueue.length >= 2) {
    const host = matchQueue.shift();
    const guest = matchQueue.shift();
    const hostSocket = io.sockets.sockets.get(host.id);
    const guestSocket = io.sockets.sockets.get(guest.id);
    if (!hostSocket || !hostSocket.connected) {
      if (guestSocket && guestSocket.connected) matchQueue.unshift(guest);
      continue;
    }
    if (!guestSocket || !guestSocket.connected) {
      matchQueue.unshift(host);
      continue;
    }
    if (host.id === guest.id) {
      matchQueue.unshift(host);
      break;
    }

    const matchId = generateCode();
    const hostPlayerId = host.playerId || host.id;
    const guestPlayerId = (guest.playerId && guest.playerId !== hostPlayerId)
      ? guest.playerId
      : `${guest.id}_${Date.now()}`;

    const pending = {
      matchId,
      players: [
        { id: host.id,  playerId: hostPlayerId,  nickname: host.nickname,  mark: 'X', accepted: false },
        { id: guest.id, playerId: guestPlayerId, nickname: guest.nickname, mark: 'O', accepted: false },
      ],
      timeout: setTimeout(() => cancelPendingMatch(matchId, null, 'timeout'), MATCH_READY_MS),
    };
    pendingMatches.set(matchId, pending);

    hostSocket.emit('match:ready-check', {
      matchId,
      myMark: 'X',
      role: 'host',
      opponent: guest.nickname,
      timeoutMs: MATCH_READY_MS,
    });
    guestSocket.emit('match:ready-check', {
      matchId,
      myMark: 'O',
      role: 'guest',
      opponent: host.nickname,
      timeoutMs: MATCH_READY_MS,
    });
    console.log(`[MatchReady ${matchId}] ${host.nickname} (X) vs ${guest.nickname} (O)`);
  }
}

/* ── Game helpers ──────────────────────────────────────── */
function checkResult(board, size, allowDraw = false) {
  const DIRS = [[0,1],[1,0],[1,1],[1,-1]];
  for (let idx = 0; idx < board.length; idx++) {
    const mark = board[idx]; if (!mark) continue;
    const r = Math.floor(idx / size), c = idx % size;
    for (const [dr, dc] of DIRS) {
      const combo = [idx];
      for (let k = 1; k < WIN_LENGTH; k++) {
        const nr = r + dr * k, nc = c + dc * k;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) break;
        const ni = nr * size + nc;
        if (board[ni] !== mark) break;
        combo.push(ni);
      }
      if (combo.length === WIN_LENGTH) return { winner: mark, combo };
    }
  }
  if (allowDraw && board.every(c => c !== null)) return { winner: 'draw', combo: null };
  return null;
}

function view(room) {
  return {
    code:     room.code,
    players:  room.players.map(p => ({ nickname: p.nickname, mark: p.mark })),
    board:    room.board,
    turn:     room.turn,
    status:   room.status,
    scores:   room.scores,
    gridSize: room.gridSize,
  };
}

function findRoom(socketId) {
  for (const room of rooms.values()) {
    const player = room.players.find(p => p.id === socketId);
    if (player) return { room, player };
  }
  return null;
}

/* ── Static file server (serves Angular dist/browser) ─── */
const DIST = path.resolve(__dirname, 'dist', 'neon-gomoku', 'browser');
const MIME = {
  '.html':  'text/html; charset=utf-8',
  '.css':   'text/css; charset=utf-8',
  '.js':    'text/javascript; charset=utf-8',
  '.ico':   'image/x-icon',
  '.png':   'image/png',
  '.svg':   'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json':  'application/json; charset=utf-8',
};

const httpServer = http.createServer((req, res) => {
  // Never parse untrusted req.headers.host inside new URL()
  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || '/', 'http://localhost');
  } catch {
    setSecurityHeaders(res);
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const method = req.method || 'GET';
  const urlPath = parsedUrl.pathname;

  if (urlPath === '/health') {
    setSecurityHeaders(res);
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(method === 'HEAD' ? undefined : JSON.stringify({ ok: true }));
    return;
  }

  if (urlPath === '/tts') {
    const origin = req.headers.origin;
    const secFetchSite = req.headers['sec-fetch-site'];
    const isOriginAllowed = typeof origin === 'string' && CLIENT_ORIGIN_SET.has(origin);

    // Block cross-origin abuse from untrusted sites
    if (origin && !isOriginAllowed) {
      setSecurityHeaders(res);
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Origin not allowed');
      return;
    }
    if (!origin && secFetchSite === 'cross-site') {
      setSecurityHeaders(res);
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Cross-site request blocked');
      return;
    }

    setSecurityHeaders(res, { corp: isOriginAllowed ? 'cross-origin' : 'same-origin' });
    if (isOriginAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    if (method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.writeHead(204);
      res.end();
      return;
    }

    if (method !== 'GET') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, OPTIONS' });
      res.end('Method Not Allowed');
      return;
    }

    const ip = getClientIp(req);
    if (!httpRateLimiter.allow(`tts:${ip}`, TTS_RATE_LIMIT_MAX, TTS_RATE_LIMIT_WINDOW)) {
      res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' });
      res.end('Too Many Requests');
      return;
    }

    const q = sanitizeText(parsedUrl.searchParams.get('q') || '', 120);
    const tl = parsedUrl.searchParams.get('lang') === 'km' ? 'km' : 'en';
    if (!q) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Missing text');
      return;
    }

    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(q)}`;
    const ttsReq = https.get(ttsUrl, {
      timeout: TTS_TIMEOUT_MS,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://translate.google.com/',
      },
    }, (ttsRes) => {
      const contentType = String(ttsRes.headers['content-type'] || '');
      if (ttsRes.statusCode !== 200 || !contentType.toLowerCase().startsWith('audio/')) {
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('TTS unavailable');
        }
        ttsRes.resume();
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      ttsRes.on('data', chunk => {
        totalBytes += chunk.length;
        if (totalBytes > TTS_MAX_BYTES) {
          ttsReq.destroy();
          if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('TTS response too large');
          }
          return;
        }
        chunks.push(chunk);
      });
      ttsRes.on('end', () => {
        if (res.writableEnded || res.headersSent) return;
        const body = Buffer.concat(chunks);
        res.writeHead(200, {
          'Content-Type': 'audio/mpeg',
          'Content-Length': body.length,
          'Cache-Control': 'public, max-age=86400',
        });
        res.end(body);
      });
    });

    ttsReq.on('timeout', () => {
      ttsReq.destroy();
      if (!res.headersSent) {
        res.writeHead(504, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('TTS timeout');
      }
    });
    ttsReq.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('TTS error');
      }
    });
    req.on('close', () => {
      if (!res.writableEnded) ttsReq.destroy();
    });
    return;
  }

  setSecurityHeaders(res);

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (decodedPath.includes('\0') || decodedPath.includes('\\')) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const relUrl = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const filePath = path.resolve(DIST, relUrl);
  const relative = path.relative(DIST, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    const targetFile = (!statErr && stats.isFile()) ? filePath : path.join(DIST, 'index.html');
    fs.readFile(targetFile, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(targetFile);
      const mime = MIME[ext] || 'application/octet-stream';
      const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': cacheControl });
      res.end(method === 'HEAD' ? undefined : data);
    });
  });
});

/* ── Socket.IO ─────────────────────────────────────────── */
const io = new Server(httpServer, {
  maxHttpBufferSize: 16 * 1024, // 16 KB max packet size
  cors: {
    origin(origin, callback) {
      // Allow same-origin requests without Origin header or explicitly allowlisted origins
      if (!origin || CLIENT_ORIGIN_SET.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed'));
      }
    },
    methods: ['GET', 'POST'],
  },
});

io.use((socket, next) => {
  const ip = getClientIp(socket.request);
  const current = ipConnections.get(ip) || 0;
  if (current >= MAX_CONNECTIONS_PER_IP) {
    return next(new Error('Too many connections'));
  }
  ipConnections.set(ip, current + 1);
  socket.data.clientIp = ip;
  next();
});

io.on('connection', socket => {
  const socketLimiter = new RateLimiter();
  console.log(`[+] ${socket.id}`);

  const safeOn = (event, handler) => {
    socket.on(event, (...args) => {
      try {
        handler(...args);
      } catch (err) {
        console.error(`[Error ${event}]`, err?.message || err);
        socket.emit('room:error', { code: 'INVALID_REQUEST', message: 'Invalid request' });
      }
    });
  };

  safeOn('room:create', (raw) => {
    if (!socketLimiter.allow('room:create', 5, 60_000)) {
      socket.emit('room:error', { code: 'RATE_LIMITED', message: 'Too many requests, please wait' });
      return;
    }
    const data = isPlainObject(raw) ? raw : {};
    const nickname = sanitizeText(data.nickname, 16);
    if (nickname.length < 2) {
      socket.emit('room:error', { code: 'INVALID_NICKNAME', message: 'Invalid nickname' });
      return;
    }

    removeFromQueue(socket.id);
    removeSocketFromAllRooms(socket, 'left');

    if (rooms.size >= MAX_ROOMS) {
      socket.emit('room:error', { code: 'SERVER_FULL', message: 'Server is busy, try again later' });
      return;
    }

    const code = generateCode();
    const rejoinToken = generateToken();
    const playerId = sanitizePlayerId(data.playerId, socket.id);

    rooms.set(code, {
      code,
      players: [{
        id: socket.id,
        playerId,
        rejoinToken,
        nickname,
        mark: 'X',
        disconnected: false,
        disconnectTimer: null,
      }],
      board: Array(GRID_START * GRID_START).fill(null),
      turn: 'X',
      startingTurn: 'X',
      status: 'waiting',
      scores: { X: 0, O: 0, draw: 0 },
      gridSize: GRID_START,
      rematch: new Set(),
      lastMoveIndex: null,
      lastResult: null,
      lastActivityAt: Date.now(),
    });
    socket.join(code);
    socket.emit('room:created', { room: view(rooms.get(code)), rejoinToken });
    console.log(`[Room ${code}] created by ${nickname}`);
  });

  safeOn('room:join', (raw) => {
    if (!socketLimiter.allow('room:join', 15, 60_000)) {
      socket.emit('room:error', { code: 'RATE_LIMITED', message: 'Too many requests, please wait' });
      return;
    }
    const data = isPlainObject(raw) ? raw : {};
    const code = sanitizeCode(data.code);
    const nickname = sanitizeText(data.nickname, 16);
    if (!code) {
      socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
      return;
    }
    if (nickname.length < 2) {
      socket.emit('room:error', { code: 'INVALID_NICKNAME', message: 'Invalid nickname' });
      return;
    }

    removeFromQueue(socket.id);
    const room = rooms.get(code);
    if (!room) {
      socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
      return;
    }
    if (room.status !== 'waiting' || room.players.length >= 2) {
      socket.emit('room:error', { code: 'ROOM_UNAVAILABLE', message: 'Room not available' });
      return;
    }
    if (room.players.some(p => p.id === socket.id)) {
      socket.emit('room:error', { code: 'ROOM_UNAVAILABLE', message: 'Already in this room' });
      return;
    }

    removeSocketFromAllRooms(socket, 'left');

    const takenMark = room.players[0]?.mark;
    const assignedMark = takenMark === 'O' ? 'X' : 'O';
    const assignedRole = assignedMark === 'X' ? 'host' : 'guest';
    const cleanPlayerId = sanitizePlayerId(data.playerId, '');
    const guestPlayerId = (cleanPlayerId && !room.players.some(p => p.playerId === cleanPlayerId))
      ? cleanPlayerId
      : `${socket.id}_${Date.now()}`;
    const rejoinToken = generateToken();

    room.players.push({
      id: socket.id,
      playerId: guestPlayerId,
      rejoinToken,
      nickname,
      mark: assignedMark,
      disconnected: false,
      disconnectTimer: null,
    });
    room.status = 'playing';
    room.lastActivityAt = Date.now();
    socket.join(code);
    socket.emit('room:joined', { room: view(room), rejoinToken, myMark: assignedMark, role: assignedRole });
    io.to(code).emit('game:start', { room: view(room) });
    console.log(`[Room ${code}] ${nickname} (${assignedMark}) joined`);
  });

  safeOn('room:rejoin', (raw) => {
    if (!socketLimiter.allow('room:rejoin', 15, 60_000)) {
      socket.emit('room:rejoin-failed', { code: 'RATE_LIMITED' });
      return;
    }
    const data = isPlainObject(raw) ? raw : {};
    const code = sanitizeCode(data.code);
    const token = typeof data.rejoinToken === 'string' && TOKEN_REGEX.test(data.rejoinToken)
      ? data.rejoinToken
      : '';

    const room = code ? rooms.get(code) : null;
    if (!room) {
      socket.emit('room:rejoin-failed', { code: 'ROOM_NOT_FOUND' });
      return;
    }
    if (!token) {
      socket.emit('room:rejoin-failed', { code: 'UNAUTHORIZED' });
      return;
    }

    // Authenticate strictly by cryptographic server-issued rejoinToken (constant-time)
    const player = room.players.find(p => timingSafeTokenEqual(p.rejoinToken, token));
    if (!player) {
      socket.emit('room:rejoin-failed', { code: 'UNAUTHORIZED' });
      return;
    }

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

    // Detach stale socket if the legitimate token holder refreshed before old socket closed
    if (player.id && player.id !== socket.id) {
      const prevSock = io.sockets.sockets.get(player.id);
      if (prevSock) prevSock.leave(code);
    }

    player.id = socket.id;
    player.disconnected = false;
    room.lastActivityAt = Date.now();
    socket.join(code);
    socket.emit('room:rejoined', {
      room: view(room),
      myMark: player.mark,
      role: player.mark === 'X' ? 'host' : 'guest',
      rejoinToken: player.rejoinToken,
      lastMoveIndex: room.lastMoveIndex,
      result: room.lastResult,
    });
    socket.to(code).emit('room:opponent-rejoined', {
      nickname: player.nickname,
      room: view(room),
    });
    console.log(`[Room ${code}] ${player.nickname} (${player.mark}) rejoined`);
  });

  safeOn('game:move', (raw) => {
    if (!socketLimiter.allow('game:move', 60, 60_000)) {
      socket.emit('room:error', { code: 'RATE_LIMITED', message: 'Slow down' });
      return;
    }
    const data = isPlainObject(raw) ? raw : {};
    const code = sanitizeCode(data.code);
    const index = data.index;

    const room = code ? rooms.get(code) : null;
    if (!room) { socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found' }); return; }
    if (room.status !== 'playing' || room.players.length < 2) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) { socket.emit('room:error', { code: 'ROOM_UNAVAILABLE', message: 'Reconnecting to room...' }); return; }
    if (player.mark !== room.turn) { socket.emit('room:error', { code: 'NOT_YOUR_TURN', message: 'Not your turn' }); return; }
    if (
      typeof index !== 'number' ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= room.board.length ||
      room.board[index] !== null
    ) {
      socket.emit('room:error', { code: 'INVALID_MOVE', message: 'Invalid move' });
      return;
    }

    room.board[index] = player.mark;
    room.lastMoveIndex = index;
    room.lastActivityAt = Date.now();
    const result = checkResult(room.board, room.gridSize, room.gridSize >= MAX_GRID);

    if (result) {
      room.status = 'done';
      room.lastResult = result;
      if (result.winner === 'draw') room.scores.draw++;
      else room.scores[result.winner]++;
      io.to(code).emit('game:move', {
        board: room.board,
        turn: room.turn,
        result,
        scores: room.scores,
        index,
        mark: player.mark,
      });
      console.log(`[Room ${code}] winner:${result.winner}`);
    } else {
      if (room.board.every(c => c !== null) && room.gridSize < MAX_GRID) {
        const oldSize = room.gridSize, newSize = oldSize * 2;
        const offset = Math.floor((newSize - oldSize) / 2);
        const newBoard = Array(newSize * newSize).fill(null);
        room.board.forEach((m, i) => {
          if (m) {
            const r = Math.floor(i / oldSize), c = i % oldSize;
            newBoard[(r + offset) * newSize + (c + offset)] = m;
          }
        });
        room.board = newBoard;
        room.gridSize = newSize;
        room.lastMoveIndex = null;
        room.turn = room.turn === 'X' ? 'O' : 'X';
        io.to(code).emit('game:expand', { gridSize: newSize, board: newBoard, turn: room.turn });
        console.log(`[Room ${code}] grid expanded to ${newSize}x${newSize}`);
      } else {
        room.turn = room.turn === 'X' ? 'O' : 'X';
        io.to(code).emit('game:move', {
          board: room.board,
          turn: room.turn,
          result: null,
          scores: room.scores,
          index,
          mark: player.mark,
        });
      }
    }
  });

  safeOn('quick:play', (raw) => {
    if (!socketLimiter.allow('quick:play', 10, 15_000)) return;
    const data = isPlainObject(raw) ? raw : {};
    const code = sanitizeCode(data.code);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    const kind = data.kind;
    const clean = sanitizeText(data.content, 80);
    if (!clean || !['sticker', 'message'].includes(kind)) return;
    room.lastActivityAt = Date.now();
    socket.to(code).emit('quick:play', {
      id: Date.now(),
      kind,
      content: clean,
      from: player.nickname,
      mark: player.mark,
      voice: data.voice !== false,
      lang: data.lang === 'km' ? 'km' : 'en',
    });
  });

  safeOn('game:rematch', (raw) => {
    if (!socketLimiter.allow('game:rematch', 10, 60_000)) return;
    const data = isPlainObject(raw) ? raw : {};
    const code = sanitizeCode(data.code);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'done' || room.players.length < 2) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    if (room.rematch.has(player.playerId)) return;

    room.rematch.add(player.playerId);
    room.lastActivityAt = Date.now();
    if (room.rematch.size === 2) {
      const prevWinner = room.lastResult?.winner;
      const prevStart  = room.startingTurn || 'X';
      const nextTurn   = prevWinner === 'X'
        ? 'O'
        : prevWinner === 'O'
          ? 'X'
          : (prevStart === 'X' ? 'O' : 'X');
      room.board = Array(GRID_START * GRID_START).fill(null);
      room.turn = nextTurn;
      room.startingTurn = nextTurn;
      room.status = 'playing';
      room.gridSize = GRID_START;
      room.lastMoveIndex = null;
      room.lastResult = null;
      room.rematch.clear();
      io.to(code).emit('game:rematch', { room: view(room) });
    } else {
      socket.emit('game:rematch-waiting', { message: 'Waiting for opponent...' });
      socket.to(code).emit('game:rematch-requested', { message: 'Opponent wants a rematch!' });
    }
  });

  safeOn('room:leave', (raw) => {
    const data = isPlainObject(raw) ? raw : {};
    const code = sanitizeCode(data.code);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    room.players = room.players.filter(p => p !== player);
    socket.leave(code);
    socket.to(code).emit('room:opponent-left', {
      nickname: player.nickname,
      reason: 'left',
      message: `${player.nickname} left the game`,
    });
    if (room.players.length === 0) {
      rooms.delete(code);
    } else {
      room.status = 'waiting';
      room.rematch.clear();
      room.lastActivityAt = Date.now();
    }
  });

  safeOn('match:search', (raw, ack) => {
    if (!socketLimiter.allow('match:search', 10, 60_000)) {
      if (typeof ack === 'function') ack({ ok: false, error: 'RATE_LIMITED' });
      return;
    }
    const data = isPlainObject(raw) ? raw : {};
    const cleanNick = sanitizeText(data.nickname, 16) || 'PLAYER';
    const playerId = sanitizePlayerId(data.playerId, socket.id);

    removeFromQueue(socket.id);
    removeSocketFromAllRooms(socket, 'left');

    if (matchQueue.length >= MAX_QUEUE_SIZE) {
      if (typeof ack === 'function') ack({ ok: false, error: 'QUEUE_FULL' });
      socket.emit('room:error', { code: 'SERVER_FULL', message: 'Matchmaking queue is full' });
      return;
    }

    matchQueue.push({
      id: socket.id,
      playerId,
      nickname: cleanNick,
    });

    if (typeof ack === 'function') ack({ ok: true });
    socket.emit('match:searching', { queueSize: matchQueue.length });
    console.log(`[Queue] ${cleanNick} searching (${matchQueue.length} waiting)`);

    tryMatchQueue();
  });

  safeOn('match:accept', (raw) => {
    const data = isPlainObject(raw) ? raw : {};
    const matchId = sanitizeCode(data.matchId);
    const pending = matchId ? pendingMatches.get(matchId) : null;
    if (!pending) return;
    const player = pending.players.find(p => p.id === socket.id);
    if (!player) return;

    player.accepted = true;
    const [host, guest] = pending.players;
    const hostSocket = io.sockets.sockets.get(host.id);
    const guestSocket = io.sockets.sockets.get(guest.id);

    if (host.accepted && guest.accepted) {
      clearTimeout(pending.timeout);
      pendingMatches.delete(matchId);

      if (!hostSocket || !hostSocket.connected || !guestSocket || !guestSocket.connected) {
        if (hostSocket && hostSocket.connected) hostSocket.emit('match:cancelled');
        if (guestSocket && guestSocket.connected) guestSocket.emit('match:cancelled');
        return;
      }

      if (rooms.size >= MAX_ROOMS) {
        hostSocket.emit('room:error', { code: 'SERVER_FULL', message: 'Server is busy' });
        guestSocket.emit('room:error', { code: 'SERVER_FULL', message: 'Server is busy' });
        return;
      }

      const code = generateCode();
      const hostRejoinToken = generateToken();
      const guestRejoinToken = generateToken();
      const room = {
        code,
        players: [
          {
            id: host.id,
            playerId: host.playerId,
            rejoinToken: hostRejoinToken,
            nickname: host.nickname,
            mark: 'X',
            disconnected: false,
            disconnectTimer: null,
          },
          {
            id: guest.id,
            playerId: guest.playerId,
            rejoinToken: guestRejoinToken,
            nickname: guest.nickname,
            mark: 'O',
            disconnected: false,
            disconnectTimer: null,
          },
        ],
        board: Array(GRID_START * GRID_START).fill(null),
        turn: 'X',
        startingTurn: 'X',
        status: 'playing',
        scores: { X: 0, O: 0, draw: 0 },
        gridSize: GRID_START,
        rematch: new Set(),
        lastMoveIndex: null,
        lastResult: null,
        lastActivityAt: Date.now(),
      };
      rooms.set(code, room);
      hostSocket.join(code);
      guestSocket.join(code);

      hostSocket.emit('match:found',  { room: view(room), role: 'host',  myMark: 'X', rejoinToken: hostRejoinToken });
      guestSocket.emit('match:found', { room: view(room), role: 'guest', myMark: 'O', rejoinToken: guestRejoinToken });
      console.log(`[Match ${code}] ${host.nickname} (X) vs ${guest.nickname} (O) started`);
      return;
    }

    if (hostSocket) {
      hostSocket.emit('match:ready-update', {
        matchId,
        accepted: host.accepted,
        opponentAccepted: guest.accepted,
      });
    }
    if (guestSocket) {
      guestSocket.emit('match:ready-update', {
        matchId,
        accepted: guest.accepted,
        opponentAccepted: host.accepted,
      });
    }
  });

  safeOn('match:decline', (raw) => {
    const data = isPlainObject(raw) ? raw : {};
    const matchId = sanitizeCode(data.matchId);
    const pending = matchId ? pendingMatches.get(matchId) : null;
    // Authorization check: only participants of this pending match may decline it
    if (!pending || !pending.players.some(p => p.id === socket.id)) return;
    cancelPendingMatch(matchId, socket.id, 'declined');
  });

  safeOn('match:cancel', () => {
    removeFromQueue(socket.id);
    socket.emit('match:cancelled');
  });

  socket.on('disconnect', () => {
    const ip = socket.data.clientIp;
    if (ip) {
      const remaining = (ipConnections.get(ip) || 1) - 1;
      if (remaining <= 0) ipConnections.delete(ip);
      else ipConnections.set(ip, remaining);
    }

    removeFromQueue(socket.id);
    for (const [mid, pending] of pendingMatches.entries()) {
      if (pending.players.some(p => p.id === socket.id)) {
        cancelPendingMatch(mid, socket.id, 'disconnected');
      }
    }

    const found = findRoom(socket.id);
    if (!found) return;
    const { room, player } = found;
    player.disconnected = true;
    console.log(`[~] ${socket.id} (${player.nickname}) disconnected — waiting ${DISCONNECT_GRACE / 1000}s for rejoin`);
    if (room.status === 'playing' || room.status === 'done') {
      socket.to(room.code).emit('room:opponent-reconnecting', {
        nickname: player.nickname,
        graceMs: DISCONNECT_GRACE,
      });
    }
    player.disconnectTimer = setTimeout(() => {
      if (!player.disconnected) return;
      room.players = room.players.filter(p => p !== player);
      io.to(room.code).emit('room:opponent-left', {
        nickname: player.nickname,
        reason: 'disconnected',
        message: `${player.nickname} disconnected`,
      });
      if (room.players.length === 0) {
        rooms.delete(room.code);
      } else {
        room.status = 'waiting';
        room.rematch.clear();
        room.lastActivityAt = Date.now();
      }
      console.log(`[-] ${player.nickname} removed from room ${room.code}`);
    }, DISCONNECT_GRACE);
  });
});

/* ── Periodic cleanup of idle rooms & rate-limit buckets ─ */
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  httpRateLimiter.cleanup();
  for (const [code, room] of rooms.entries()) {
    if (now - (room.lastActivityAt || 0) > ROOM_IDLE_TTL_MS) {
      for (const p of room.players) {
        if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      }
      rooms.delete(code);
      console.log(`[Cleanup] Removed idle room ${code}`);
    }
  }
}, 5 * 60 * 1000);
cleanupInterval.unref();

httpServer.listen(PORT, () => {
  console.log(`\n  🟢 NEON GOMOKU SERVER`);
  console.log(`  Running at  http://localhost:${PORT}`);
  console.log(`  Build Angular first: npm run build`);
  console.log(`  Then share your IP for LAN play\n`);
});
