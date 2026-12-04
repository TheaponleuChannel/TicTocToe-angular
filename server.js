/* ═══════════════════════════════════════════════════════════
   NEON GOMOKU  |  server.js
   Node.js + Socket.IO — cross-device multiplayer backend
   ═══════════════════════════════════════════════════════════ */
'use strict';
const http = require('http');
const https = require('https');
const path = require('path');
const fs   = require('fs');
const { Server } = require('socket.io');

const PORT              = process.env.PORT || 3000;
const WIN_LENGTH        = 5;
const GRID_START        = 12;
const MAX_GRID          = 48;
const DISCONNECT_GRACE  = 30000;
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN ||
  'https://tictoctoe-angular.vercel.app,http://localhost:4200')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

/* ── Room store & Matchmaking queue ────────────────────── */
const rooms = new Map();
const pendingMatches = new Map();
const MATCH_READY_MS = 15000;
let matchQueue = [];

function removeFromQueue(socketId) {
  matchQueue = matchQueue.filter(entry => entry.id !== socketId);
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
      // Re-queue the player who was ready / didn't decline
      removeFromQueue(p.id);
      matchQueue.unshift({ id: p.id, playerId: p.playerId, nickname: p.nickname });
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

/* ── Helpers ───────────────────────────────────────────── */
function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({length:6},()=>chars[~~(Math.random()*chars.length)]).join(''); }
  while (rooms.has(code));
  return code;
}

function checkResult(board, size, allowDraw = false) {
  const DIRS = [[0,1],[1,0],[1,1],[1,-1]];
  for (let idx = 0; idx < board.length; idx++) {
    const mark = board[idx]; if (!mark) continue;
    const r = Math.floor(idx/size), c = idx%size;
    for (const [dr,dc] of DIRS) {
      const combo = [idx];
      for (let k=1; k<WIN_LENGTH; k++) {
        const nr=r+dr*k, nc=c+dc*k;
        if (nr<0||nr>=size||nc<0||nc>=size) break;
        const ni = nr*size+nc;
        if (board[ni]!==mark) break;
        combo.push(ni);
      }
      if (combo.length===WIN_LENGTH) return {winner:mark,combo};
    }
  }
  if (allowDraw && board.every(c=>c!==null)) return {winner:'draw',combo:null};
  return null;
}

function view(room) {
  return {
    code:    room.code,
    players: room.players.map(p=>({nickname:p.nickname,mark:p.mark})),
    board:   room.board, turn: room.turn, status: room.status,
    scores:  room.scores, gridSize: room.gridSize,
  };
}

function findRoom(socketId) {
  for (const room of rooms.values()) {
    const player = room.players.find(p=>p.id===socketId);
    if (player) return {room,player};
  }
  return null;
}

/* ── Static file server (serves Angular dist/browser) ─── */
const DIST = path.join(__dirname, 'dist', 'neon-gomoku', 'browser');
const MIME = {'.html':'text/html','.css':'text/css','.js':'text/javascript',
              '.ico':'image/x-icon','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};

const httpServer = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let urlPath = parsedUrl.pathname;
  if (urlPath === '/health') {
    res.writeHead(200, {'Content-Type':'application/json'});
    res.end(JSON.stringify({ok:true}));
    return;
  }
  if (urlPath === '/tts') {
    const q = (parsedUrl.searchParams.get('q') || '').trim().slice(0, 120);
    const tl = parsedUrl.searchParams.get('lang') === 'km' ? 'km' : 'en';
    if (!q) { res.writeHead(400); res.end('Missing text'); return; }
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(q)}`;
    https.get(ttsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://translate.google.com/',
      }
    }, (ttsRes) => {
      if (ttsRes.statusCode !== 200) {
        res.writeHead(502, {'Access-Control-Allow-Origin':'*'});
        res.end('TTS unavailable');
        ttsRes.resume();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400',
      });
      ttsRes.pipe(res);
    }).on('error', () => {
      res.writeHead(502, {'Access-Control-Allow-Origin':'*'});
      res.end('TTS error');
    });
    return;
  }
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(DIST, urlPath);
  if (!filePath.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      // SPA fallback
      fs.readFile(path.join(DIST,'index.html'), (e2,d2) => {
        if (e2) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200,{'Content-Type':'text/html'});
        res.end(d2);
      });
      return;
    }
    const mime = MIME[path.extname(filePath)] || 'application/octet-stream';
    res.writeHead(200, {'Content-Type':mime,'Cache-Control':'public,max-age=31536000'});
    res.end(data);
  });
});

/* ── Socket.IO ─────────────────────────────────────────── */
const io = new Server(httpServer, { 
  cors: {
    origin: CLIENT_ORIGINS,
    methods: ["GET", "POST"]
  } 
});

io.on('connection', socket => {
  console.log(`[+] ${socket.id}`);

  socket.on('room:create', ({nickname, playerId}) => {
    if (!nickname) return;
    removeFromQueue(socket.id);
    const code = generateCode();
    rooms.set(code, {
      code,
      players:[{
        id: socket.id,
        playerId: playerId || socket.id,
        nickname: nickname.trim().slice(0,16),
        mark: 'X',
        disconnected: false,
        disconnectTimer: null,
      }],
      board: Array(GRID_START*GRID_START).fill(null),
      turn: 'X',
      status: 'waiting',
      scores: {X:0,O:0,draw:0},
      gridSize: GRID_START,
      rematch: new Set(),
      lastMoveIndex: null,
      lastResult: null,
    });
    socket.join(code);
    socket.emit('room:created',{room:view(rooms.get(code))});
    console.log(`[Room ${code}] created by ${nickname}`);
  });

  socket.on('room:join', ({nickname, code, playerId}) => {
    removeFromQueue(socket.id);
    const room = rooms.get(code);
    if (!room)                   { socket.emit('room:error',{code:'ROOM_NOT_FOUND', message:'Room not found'}); return; }
    if (room.status!=='waiting') { socket.emit('room:error',{code:'ROOM_UNAVAILABLE', message:'Room not available'}); return; }
    const guestPlayerId = (playerId && !room.players.some(p => p.playerId === playerId))
      ? playerId
      : `${socket.id}_${Date.now()}`;
    room.players.push({
      id: socket.id,
      playerId: guestPlayerId,
      nickname: nickname.trim().slice(0,16),
      mark: 'O',
      disconnected: false,
      disconnectTimer: null,
    });
    room.status='playing';
    socket.join(code);
    socket.emit('room:joined',{room:view(room)});
    io.to(code).emit('game:start',{room:view(room)});
    console.log(`[Room ${code}] ${nickname} joined`);
  });

  socket.on('room:rejoin', ({code, playerId, nickname, mark}) => {
    const room = rooms.get(code);
    if (!room) {
      socket.emit('room:rejoin-failed', {code:'ROOM_NOT_FOUND'});
      return;
    }
    // Always respect mark first so a duplicated browser tab can never hijack the other player's seat
    const player =
      (mark && playerId ? room.players.find(p => p.mark === mark && p.playerId === playerId) : null) ||
      (mark ? room.players.find(p => p.mark === mark && p.disconnected) : null) ||
      (playerId ? room.players.find(p => p.playerId === playerId && p.disconnected) : null) ||
      (mark ? room.players.find(p => p.mark === mark) : null) ||
      (playerId ? room.players.find(p => p.playerId === playerId) : null) ||
      (nickname ? room.players.find(p => p.disconnected && p.nickname === nickname.trim().slice(0,16)) : null);
    if (!player) {
      socket.emit('room:rejoin-failed', {code:'PLAYER_NOT_FOUND'});
      return;
    }
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    player.id = socket.id;
    player.disconnected = false;
    socket.join(code);
    socket.emit('room:rejoined', {
      room: view(room),
      myMark: player.mark,
      role: player.mark === 'X' ? 'host' : 'guest',
      lastMoveIndex: room.lastMoveIndex,
      result: room.lastResult,
    });
    socket.to(code).emit('room:opponent-rejoined', {
      nickname: player.nickname,
      room: view(room),
    });
    console.log(`[Room ${code}] ${player.nickname} (${player.mark}) rejoined`);
  });

  socket.on('game:move', ({code,index}) => {
    const room = rooms.get(code);
    if (!room) { socket.emit('room:error',{code:'ROOM_NOT_FOUND', message:'Room not found'}); return; }
    if (room.status!=='playing') return;
    const player = room.players.find(p=>p.id===socket.id);
    if (!player) { socket.emit('room:error',{code:'ROOM_UNAVAILABLE', message:'Reconnecting to room...'}); return; }
    if (player.mark!==room.turn) { socket.emit('room:error',{code:'NOT_YOUR_TURN', message:"Not your turn"}); return; }
    if (index<0||index>=room.board.length||room.board[index]!==null) { socket.emit('room:error',{code:'INVALID_MOVE', message:'Invalid move'}); return; }

    room.board[index]=player.mark;
    room.lastMoveIndex=index;
    const result = checkResult(room.board, room.gridSize, room.gridSize >= MAX_GRID);

    if (result) {
      room.status='done';
      room.lastResult=result;
      if (result.winner==='draw') room.scores.draw++;
      else room.scores[result.winner]++;
      io.to(code).emit('game:move',{board:room.board,turn:room.turn,result,scores:room.scores,index,mark:player.mark});
      console.log(`[Room ${code}] winner:${result.winner}`);
    } else {
      // Check board full → expand grid
      if (room.board.every(c=>c!==null) && room.gridSize < MAX_GRID) {
        const oldSize=room.gridSize, newSize=oldSize*2;
        const offset=Math.floor((newSize-oldSize)/2);
        const newBoard=Array(newSize*newSize).fill(null);
        room.board.forEach((m,i)=>{
          if(m){ const r=Math.floor(i/oldSize),c=i%oldSize; newBoard[(r+offset)*newSize+(c+offset)]=m; }
        });
        room.board=newBoard; room.gridSize=newSize; room.lastMoveIndex=null;
        room.turn=room.turn==='X'?'O':'X';
        io.to(code).emit('game:expand',{gridSize:newSize,board:newBoard,turn:room.turn});
        console.log(`[Room ${code}] grid expanded to ${newSize}x${newSize}`);
      } else {
        room.turn=room.turn==='X'?'O':'X';
        io.to(code).emit('game:move',{board:room.board,turn:room.turn,result:null,scores:room.scores,index,mark:player.mark});
      }
    }
  });

  socket.on('quick:play', ({code, kind, content, voice, lang}) => {
    const room=rooms.get(code); if(!room) return;
    const player=room.players.find(p=>p.id===socket.id); if(!player) return;
    const clean = String(content || '').trim().slice(0,80);
    if (!clean || !['sticker','message'].includes(kind)) return;
    socket.to(code).emit('quick:play',{
      id: Date.now(),
      kind,
      content: clean,
      from: player.nickname,
      mark: player.mark,
      voice: voice !== false,
      lang: lang === 'km' ? 'km' : 'en',
    });
  });

  socket.on('game:rematch', ({code}) => {
    const room=rooms.get(code); if(!room) return;
    const player=room.players.find(p=>p.id===socket.id); if(!player) return;
    room.rematch.add(player.playerId);
    if (room.rematch.size===2) {
      const prevWinner = room.lastResult?.winner;
      const prevStart  = room.startingTurn || 'X';
      const nextTurn   = prevWinner === 'X'
        ? 'O'
        : prevWinner === 'O'
          ? 'X'
          : (prevStart === 'X' ? 'O' : 'X');
      room.board=Array(GRID_START*GRID_START).fill(null);
      room.turn=nextTurn;
      room.startingTurn=nextTurn;
      room.status='playing';
      room.gridSize=GRID_START;
      room.lastMoveIndex=null;
      room.lastResult=null;
      room.rematch.clear();
      io.to(code).emit('game:rematch',{room:view(room)});
    } else {
      socket.emit('game:rematch-waiting',{message:'Waiting for opponent...'});
      socket.to(code).emit('game:rematch-requested',{message:'Opponent wants a rematch!'});
    }
  });

  socket.on('room:leave', ({code}) => {
    const room=rooms.get(code); if(!room) return;
    const player=room.players.find(p=>p.id===socket.id); if(!player) return;
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    room.players=room.players.filter(p=>p.id!==socket.id);
    socket.leave(code);
    socket.to(code).emit('room:opponent-left',{nickname:player.nickname, reason:'left', message:`${player.nickname} left the game`});
    if(room.players.length===0) rooms.delete(code);
    else { room.status='waiting'; room.rematch.clear(); }
  });

  socket.on('match:search', ({nickname, playerId} = {}, ack) => {
    const cleanNick = String(nickname || '').trim().slice(0, 16) || 'PLAYER';
    removeFromQueue(socket.id);

    matchQueue.push({
      id: socket.id,
      playerId: playerId || socket.id,
      nickname: cleanNick,
    });

    if (typeof ack === 'function') ack({ ok: true });
    socket.emit('match:searching', { queueSize: matchQueue.length });
    console.log(`[Queue] ${cleanNick} searching (${matchQueue.length} waiting)`);

    tryMatchQueue();
  });

  socket.on('match:accept', ({matchId} = {}) => {
    const pending = pendingMatches.get(matchId);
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
        cancelPendingMatch(matchId, null, 'disconnected');
        return;
      }

      const code = generateCode();
      const room = {
        code,
        players: [
          {
            id: host.id,
            playerId: host.playerId,
            nickname: host.nickname,
            mark: 'X',
            disconnected: false,
            disconnectTimer: null,
          },
          {
            id: guest.id,
            playerId: guest.playerId,
            nickname: guest.nickname,
            mark: 'O',
            disconnected: false,
            disconnectTimer: null,
          },
        ],
        board: Array(GRID_START * GRID_START).fill(null),
        turn: 'X',
        status: 'playing',
        scores: { X: 0, O: 0, draw: 0 },
        gridSize: GRID_START,
        rematch: new Set(),
        lastMoveIndex: null,
        lastResult: null,
      };
      rooms.set(code, room);
      hostSocket.join(code);
      guestSocket.join(code);

      hostSocket.emit('match:found',  { room: view(room), role: 'host',  myMark: 'X' });
      guestSocket.emit('match:found', { room: view(room), role: 'guest', myMark: 'O' });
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

  socket.on('match:decline', ({matchId} = {}) => {
    cancelPendingMatch(matchId, socket.id, 'declined');
  });

  socket.on('match:cancel', () => {
    removeFromQueue(socket.id);
    socket.emit('match:cancelled');
  });

  socket.on('disconnect', () => {
    removeFromQueue(socket.id);
    for (const [mid, pending] of pendingMatches.entries()) {
      if (pending.players.some(p => p.id === socket.id)) {
        cancelPendingMatch(mid, socket.id, 'disconnected');
      }
    }
    const found=findRoom(socket.id); if(!found) return;
    const {room,player}=found;
    player.disconnected = true;
    console.log(`[~] ${socket.id} (${player.nickname}) disconnected — waiting ${DISCONNECT_GRACE/1000}s for rejoin`);
    if (room.status === 'playing' || room.status === 'done') {
      socket.to(room.code).emit('room:opponent-reconnecting', {
        nickname: player.nickname,
        graceMs: DISCONNECT_GRACE,
      });
    }
    player.disconnectTimer = setTimeout(() => {
      if (!player.disconnected) return;
      room.players = room.players.filter(p => p !== player);
      io.to(room.code).emit('room:opponent-left',{nickname:player.nickname, reason:'disconnected', message:`${player.nickname} disconnected`});
      if (room.players.length === 0) rooms.delete(room.code);
      else { room.status='waiting'; room.rematch.clear(); }
      console.log(`[-] ${player.nickname} removed from room ${room.code}`);
    }, DISCONNECT_GRACE);
  });
});

httpServer.listen(PORT, () => {
  console.log(`\n  🟢 NEON GOMOKU SERVER`);
  console.log(`  Running at  http://localhost:${PORT}`);
  console.log(`  Build Angular first: npm run build`);
  console.log(`  Then share your IP for LAN play\n`);
});
