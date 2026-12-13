const express = require('express'); // 載入 Express 以提供靜態網頁與健康檢查
const http = require('http'); // 載入 Node.js HTTP 伺服器以承載 Socket.IO
const fs = require('fs'); // 載入檔案系統工具以判斷 public 網頁是否已建立
const path = require('path'); // 載入路徑工具以安全定位 public 資料夾
const { timingSafeEqual } = require('crypto'); // 載入固定時間比較以驗證老師重設密碼
const { Server } = require('socket.io'); // 載入 Socket.IO 伺服器
const app = express(); // 建立 Express 網頁應用程式
const httpServer = http.createServer(app); // 建立共用 HTTP 與即時通訊伺服器
const allowedOrigins = (process.env.ALLOW_ORIGIN || '').split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean); // 讀取可選的逗號分隔跨網域來源清單
const io = new Server(httpServer, { // 建立 Socket.IO 伺服器並設定跨網域連線規則
  cors: { origin: allowedOrigins.length ? allowedOrigins : false, methods: ['GET', 'POST'] }, // 僅允許環境變數列出的網頁來源
  maxHttpBufferSize: 16384, // 限制單筆 Socket.IO 訊息大小以降低資源濫用
  allowRequest: (request, callback) => { // 同時限制 WebSocket 與長輪詢的來源
    const origin = request.headers.origin; // 取得瀏覽器傳送的來源網址
    if (!origin) { // 確認連線不是由瀏覽器跨網域頁面發起
      callback(null, true); // 允許沒有 Origin 標頭的非瀏覽器用戶端
      return; // 結束來源檢查
    } // 結束 Origin 標頭檢查
    const originHost = /^https?:\/\/([^/?#]+)$/i.exec(origin); // 從來源網址擷取主機名稱與連接埠
    const sameHost = originHost && request.headers.host && originHost[1].toLowerCase() === request.headers.host.toLowerCase(); // 比對來源主機與目前伺服器主機
    if (allowedOrigins.length > 0) { // 確認管理者已設定跨網域允許清單
      callback(null, allowedOrigins.includes(origin) || Boolean(sameHost)); // 允許清單來源與目前伺服器的同主機頁面
      return; // 結束允許清單檢查
    } // 結束跨網域允許清單檢查
    callback(null, Boolean(sameHost)); // 未設定允許清單時只允許同主機瀏覽器連線
  } // 結束跨網域請求檢查
}); // 完成 Socket.IO 伺服器設定
const publicDirectory = path.join(__dirname, 'public'); // 設定要提供給瀏覽器的 public 資料夾
const players = new Map(); // 在記憶體保存目前連線玩家與遊戲進度
const maxPlayers = 100; // 限制同時加入遊戲的玩家數量
const worldLimit = 100; // 限制玩家座標在地圖世界範圍內
const roleIdLimit = 99; // 限制角色編號的最大值
const publicIndex = path.join(publicDirectory, 'index.html'); // 定位 public 資料夾中的首頁
let nextFinishOrder = 1; // 記錄下一位完成六題的順序
let lastRankSignature = '[]'; // 保存上次廣播排行榜內容以判斷是否有變化
app.disable('x-powered-by'); // 隱藏 Express 版本標頭
app.use(express.static(publicDirectory, { dotfiles: 'ignore', index: 'index.html' })); // 從 public 資料夾提供網頁與靜態檔案
if (!fs.existsSync(publicIndex)) { // 確認目前尚未建立 public 首頁
  app.get('/', (request, response, next) => { // public 尚未建立首頁時提供專案現有地圖首頁
    response.sendFile(path.join(__dirname, 'index.html'), (error) => { if (error) next(error); }); // 傳送專案根目錄現有首頁並回報傳送錯誤
  }); // 結束現有地圖首頁備援路由
  app.get('/index.html', (request, response, next) => { // 支援明確使用 index.html 路徑開啟現有地圖
    response.sendFile(path.join(__dirname, 'index.html'), (error) => { if (error) next(error); }); // 傳送專案根目錄現有首頁並回報傳送錯誤
  }); // 結束 index.html 備援路由
  app.get('/style.css', (request, response, next) => { // 提供專案根目錄中的現有樣式表
    response.sendFile(path.join(__dirname, 'style.css'), (error) => { if (error) next(error); }); // 傳送既有樣式表並回報傳送錯誤
  }); // 結束樣式表備援路由
  app.get('/scene.js', (request, response, next) => { // 提供專案根目錄中的現有 Three.js 場景程式
    response.sendFile(path.join(__dirname, 'scene.js'), (error) => { if (error) next(error); }); // 傳送既有場景程式並回報傳送錯誤
  }); // 結束場景程式備援路由
  app.get('/sketch.js', (request, response, next) => { // 提供專案根目錄中的現有 p5.js 草圖程式
    response.sendFile(path.join(__dirname, 'sketch.js'), (error) => { if (error) next(error); }); // 傳送既有草圖程式並回報傳送錯誤
  }); // 結束草圖程式備援路由
  app.use('/libraries', express.static(path.join(__dirname, 'libraries'), { dotfiles: 'ignore' })); // 提供專案根目錄現有的第三方前端程式庫
} // 結束目前地圖首頁備援服務
app.get('/healthz', (request, response) => { // 提供伺服器健康檢查端點
  response.json({ ok: true, players: players.size }); // 回傳服務狀態與目前玩家數量
}); // 結束健康檢查路由
function isRecord(value) { // 確認收到的是一般物件而非陣列或空值
  return value !== null && typeof value === 'object' && !Array.isArray(value); // 回傳一般物件檢查結果
} // 結束物件格式檢查
function respond(socket, acknowledgement, ok, code, message, details) { // 統一回覆事件結果與資料驗證錯誤
  const result = Object.assign({ ok: ok, code: code, message: message }, details || {}); // 建立回覆狀態與額外資料
  if (typeof acknowledgement === 'function') { // 確認用戶端提供事件回覆函式
    acknowledgement(result); // 以 Socket.IO acknowledgement 回覆結果
  } else if (!ok) { // 沒有回覆函式且操作失敗時
    socket.emit('server:error', result); // 傳送可辨識的伺服器錯誤事件
  } // 結束事件回覆方式選擇
} // 結束事件回覆函式
function makeRank() { // 依完成順序與答題進度建立目前排行榜
  const orderedPlayers = Array.from(players.values()).sort((first, second) => { // 複製玩家清單並依排名規則排序
    const firstFinished = first.finishedAt !== null; // 判斷第一位玩家是否已完成六題
    const secondFinished = second.finishedAt !== null; // 判斷第二位玩家是否已完成六題
    if (firstFinished && secondFinished) { // 確認兩位玩家都已完成挑戰
      return first.finishOrder - second.finishOrder; // 已完成玩家依伺服器記錄的完成順序排名
    } // 結束已完成玩家排序
    if (firstFinished !== secondFinished) { // 確認只有一位玩家完成挑戰
      return firstFinished ? -1 : 1; // 已完成玩家排在尚未完成的玩家之前
    } // 結束完成狀態排序
    return second.correctCount - first.correctCount || second.firstTryCount - first.firstTryCount || first.startedAt - second.startedAt || first.id.localeCompare(second.id); // 未完成玩家依答對數、首答答對數與加入時間排序
  }); // 完成排行榜排序
  return orderedPlayers.map((player, index) => ({ // 將玩家狀態轉成不含伺服器內部欄位的排行榜資料
    rank: index + 1, // 設定由一開始的名次
    id: player.id, // 提供玩家 Socket.IO 識別碼
    nickname: player.nickname, // 提供玩家暱稱
    roleId: player.roleId, // 提供玩家角色編號
    correctCount: player.correctCount, // 提供答對題數
    firstTryCount: player.firstTryCount, // 提供第一次就答對題數
    finished: player.finishedAt !== null, // 提供是否完成六題的狀態
    finishOrder: player.finishOrder, // 提供伺服器記錄的完成順序
    elapsedMs: player.finishedAt === null ? null : player.finishedAt - player.startedAt // 提供伺服器計算的完成用時毫秒數
  })); // 完成排行榜資料轉換
} // 結束排行榜建立函式
function broadcastRank(force) { // 僅在排行榜有變化時廣播最新排名
  const rank = makeRank(); // 依目前記憶體狀態建立排行榜
  const signature = JSON.stringify(rank); // 將排行榜序列化以比較內容是否改變
  if (force || signature !== lastRankSignature) { // 確認排行榜有變化或需要強制同步
    lastRankSignature = signature; // 記錄目前已廣播的排行榜內容
    io.emit('rank', rank); // 將排行榜傳送給所有連線玩家
  } // 結束排行榜變化檢查
} // 結束排行榜廣播函式
function broadcastPositions() { // 建立並傳送目前所有玩家的位置快照
  const positions = Array.from(players.values(), (player) => ({ id: player.id, nickname: player.nickname, roleId: player.roleId, x: player.x, z: player.z, facing: player.facing })); // 只傳送遊戲場景需要的位置欄位
  io.emit('positions', positions); // 將所有玩家位置廣播給全部連線用戶端
} // 結束玩家位置廣播函式
function validTeacherKey(candidate) { // 使用固定時間比較確認老師重設密碼
  const configuredKey = process.env.TEACHER_KEY; // 讀取伺服器環境變數中的老師密碼
  if (typeof configuredKey !== 'string' || configuredKey.length === 0 || typeof candidate !== 'string') { // 確認伺服器有設定密碼且收到字串
    return false; // 未設定密碼或格式錯誤時拒絕重設
  } // 結束密碼格式檢查
  const expected = Buffer.from(configuredKey, 'utf8'); // 將伺服器密碼轉成位元組
  const supplied = Buffer.from(candidate, 'utf8'); // 將用戶端密碼轉成位元組
  return expected.length === supplied.length && timingSafeEqual(expected, supplied); // 比較等長密碼並避免一般字串比較的時間差
} // 結束老師密碼驗證
io.on('connection', (socket) => { // 處理新的 Socket.IO 連線
  socket.on('join', (payload, acknowledgement) => { // 接收玩家加入事件與玩家暱稱和角色編號
    if (!isRecord(payload) || typeof payload.nickname !== 'string' || !Number.isInteger(payload.roleId) || payload.roleId < 0 || payload.roleId > roleIdLimit) { // 驗證加入資料的欄位與角色編號範圍
      respond(socket, acknowledgement, false, 'INVALID_JOIN', '請提供有效暱稱與 0 至 99 的角色編號。'); // 拒絕欄位格式或範圍錯誤的加入請求
      return; // 結束無效加入處理
    } // 結束加入欄位檢查
    const nickname = payload.nickname.trim().replace(/\s+/gu, ' '); // 清除暱稱首尾空白並合併連續空白
    const nicknameLength = Array.from(nickname).length; // 以 Unicode 字元數計算暱稱長度
    if (nicknameLength < 1 || nicknameLength > 12 || /[\u0000-\u001f\u007f]/u.test(nickname)) { // 驗證暱稱長度並拒絕控制字元
      respond(socket, acknowledgement, false, 'INVALID_NICKNAME', '暱稱必須為 1 至 12 個字，且不可包含控制字元。'); // 拒絕無效暱稱
      return; // 結束暱稱檢查
    } // 結束暱稱格式驗證
    if (players.has(socket.id)) { // 確認同一連線是否已加入本局
      respond(socket, acknowledgement, false, 'ALREADY_JOINED', '此連線已加入遊戲。'); // 防止重複加入重設遊戲時間
      return; // 結束重複加入處理
    } // 結束重複連線檢查
    if (players.size >= maxPlayers) { // 確認目前玩家數是否達到伺服器上限
      respond(socket, acknowledgement, false, 'ROOM_FULL', '目前遊戲人數已滿。'); // 拒絕超出房間上限的加入請求
      return; // 結束人數上限檢查
    } // 結束房間人數檢查
    const now = Date.now(); // 以伺服器時間記錄玩家加入時刻
    players.set(socket.id, { id: socket.id, nickname: nickname, roleId: payload.roleId, x: 0, z: 0, facing: 0, correctCount: 0, firstTryCount: 0, startedAt: now, finishedAt: null, finishOrder: null }); // 建立新玩家記憶體狀態
    broadcastRank(false); // 玩家加入後更新並廣播排行榜
    broadcastPositions(); // 立即同步目前所有玩家的位置
    respond(socket, acknowledgement, true, 'JOINED', '已加入遊戲。', { id: socket.id, startedAt: now }); // 確認加入並回傳伺服器記錄的開始時間
  }); // 結束玩家加入事件
  socket.on('move', (payload, acknowledgement) => { // 接收玩家移動位置與面向更新
    const player = players.get(socket.id); // 取得目前連線玩家狀態
    if (!player) { // 確認玩家已先完成加入
      respond(socket, acknowledgement, false, 'NOT_JOINED', '請先加入遊戲再移動。'); // 拒絕尚未加入玩家的位置更新
      return; // 結束未加入玩家的移動處理
    } // 結束玩家加入狀態檢查
    if (!isRecord(payload) || !Number.isFinite(payload.x) || !Number.isFinite(payload.z) || !Number.isFinite(payload.facing) || Math.abs(payload.x) > worldLimit || Math.abs(payload.z) > worldLimit || payload.facing < -Math.PI || payload.facing > Math.PI) { // 驗證位置、面向與世界座標範圍
      respond(socket, acknowledgement, false, 'INVALID_MOVE', '位置必須介於 -100 至 100，面向必須介於 -π 至 π。'); // 拒絕超出合理範圍的位置
      return; // 結束無效移動處理
    } // 結束移動資料範圍檢查
    player.x = payload.x; // 更新玩家世界水平座標
    player.z = payload.z; // 更新玩家世界深度座標
    player.facing = payload.facing; // 更新玩家面向角度
    respond(socket, acknowledgement, true, 'MOVE_UPDATED', '位置已更新。'); // 確認玩家位置資料已更新
  }); // 結束玩家移動事件
  socket.on('progress', (payload, acknowledgement) => { // 接收答對題數與首次答對題數
    const player = players.get(socket.id); // 取得目前連線玩家狀態
    if (!player) { // 確認玩家已先完成加入
      respond(socket, acknowledgement, false, 'NOT_JOINED', '請先加入遊戲再更新答題進度。'); // 拒絕未加入玩家的進度更新
      return; // 結束未加入玩家的進度處理
    } // 結束玩家加入狀態檢查
    if (!isRecord(payload) || !Number.isInteger(payload.correctCount) || !Number.isInteger(payload.firstTryCount) || payload.correctCount < 0 || payload.correctCount > 6 || payload.firstTryCount < 0 || payload.firstTryCount > payload.correctCount) { // 驗證答對與首次答對題數範圍
      respond(socket, acknowledgement, false, 'INVALID_PROGRESS', '答對題數必須介於 0 至 6，首次答對題數不得大於答對題數。'); // 拒絕超出範圍或不一致的答題進度
      return; // 結束無效進度處理
    } // 結束進度範圍檢查
    if (player.finishedAt !== null && (payload.correctCount !== player.correctCount || payload.firstTryCount !== player.firstTryCount)) { // 確認完成玩家是否試圖更改已結算成績
      respond(socket, acknowledgement, false, 'ALREADY_FINISHED', '六題完成後不可再修改答題進度。'); // 保留完成時間與名次資料
      return; // 結束已完成玩家的進度處理
    } // 結束完成狀態檢查
    const correctIncrease = payload.correctCount - player.correctCount; // 計算此次新增的答對題數
    const firstTryIncrease = payload.firstTryCount - player.firstTryCount; // 計算此次新增的首次答對題數
    if (correctIncrease < 0 || firstTryIncrease < 0 || firstTryIncrease > correctIncrease) { // 防止成績倒退或首答數量不合理增加
      respond(socket, acknowledgement, false, 'PROGRESS_REGRESSION', '答題進度不可倒退，首次答對的增加數不可超過答對題數的增加數。'); // 拒絕不合理的進度變更
      return; // 結束進度單調性檢查
    } // 結束進度增加範圍檢查
    if (correctIncrease === 0 && firstTryIncrease === 0) { // 確認此次進度與目前記錄完全相同
      respond(socket, acknowledgement, true, 'PROGRESS_UNCHANGED', '答題進度沒有變化。'); // 回覆重複進度但不觸發排行榜廣播
      return; // 結束重複進度處理
    } // 結束進度重複檢查
    player.correctCount = payload.correctCount; // 更新伺服器記錄的答對題數
    player.firstTryCount = payload.firstTryCount; // 更新伺服器記錄的首次答對題數
    if (player.correctCount === 6) { // 確認玩家首次達到六題全對
      player.finishedAt = Date.now(); // 以伺服器時間記錄完成時刻
      player.finishOrder = nextFinishOrder; // 記錄伺服器確認的完成順序
      nextFinishOrder += 1; // 預備下一位玩家的完成順序
    } // 結束全對完成狀態處理
    broadcastRank(false); // 進度或完成順序改變後更新排行榜
    respond(socket, acknowledgement, true, 'PROGRESS_UPDATED', '答題進度已更新。', { finished: player.finishedAt !== null, finishOrder: player.finishOrder, elapsedMs: player.finishedAt === null ? null : player.finishedAt - player.startedAt }); // 回傳伺服器結算的完成資訊
  }); // 結束答題進度事件
  socket.on('reset', (payload, acknowledgement) => { // 接收老師要求清空本局並開始新一局
    if (!isRecord(payload) || !validTeacherKey(payload.password)) { // 驗證老師提供的密碼
      respond(socket, acknowledgement, false, 'UNAUTHORIZED_RESET', '老師密碼錯誤或伺服器尚未設定 TEACHER_KEY。'); // 拒絕未授權的重設請求
      return; // 結束無效重設處理
    } // 結束老師密碼檢查
    const now = Date.now(); // 以伺服器時間記錄新一局開始時刻
    for (const player of players.values()) { // 逐一重設所有目前連線玩家
      player.x = 0; // 將玩家水平座標重設至新局起點
      player.z = 0; // 將玩家深度座標重設至新局起點
      player.facing = 0; // 將玩家面向重設為預設方向
      player.correctCount = 0; // 清除玩家答對題數
      player.firstTryCount = 0; // 清除玩家首次答對題數
      player.startedAt = now; // 設定新一局的伺服器起始時間
      player.finishedAt = null; // 清除上一局的完成時間
      player.finishOrder = null; // 清除上一局的完成順序
    } // 結束所有玩家進度重設
    nextFinishOrder = 1; // 將新一局完成順序重新由一開始計算
    broadcastRank(true); // 強制廣播新一局的空白或重設後排行榜
    broadcastPositions(); // 立即廣播重設後的所有玩家位置
    respond(socket, acknowledgement, true, 'GAME_RESET', '新一局已開始。', { startedAt: now }); // 確認新一局已開始
  }); // 結束老師重設事件
  socket.on('disconnect', () => { // 處理玩家連線中斷
    if (players.delete(socket.id)) { // 移除目前連線玩家並確認排行榜需要更新
      broadcastRank(false); // 玩家離線後廣播更新的排行榜
      broadcastPositions(); // 立即同步玩家離線後的位置清單
    } // 結束離線玩家清理
  }); // 結束斷線事件
}); // 結束 Socket.IO 連線事件註冊
const positionTimer = setInterval(broadcastPositions, 100); // 每 0.1 秒廣播所有連線玩家的位置
const configuredPort = process.env.PORT === undefined ? 3000 : Number(process.env.PORT); // 讀取 PORT 環境變數或使用預設埠號
if (!Number.isInteger(configuredPort) || configuredPort < 1 || configuredPort > 65535) { // 驗證 HTTP 服務埠號範圍
  throw new RangeError('PORT 必須是介於 1 至 65535 的整數。'); // 設定錯誤埠號時明確停止啟動
} // 結束埠號範圍檢查
httpServer.on('error', (error) => { // 接收伺服器啟動或監聽期間的錯誤
  console.error('HTTP 伺服器錯誤：', error.message); // 將伺服器錯誤明確輸出至終端機
  process.exitCode = 1; // 標記程序以錯誤狀態結束
}); // 結束 HTTP 錯誤處理
httpServer.listen(configuredPort, () => { // 啟動 HTTP 與 Socket.IO 伺服器
  console.log(`多人遊戲伺服器已啟動：http://localhost:${configuredPort}`); // 輸出本機伺服器網址
  console.log(`靜態網頁目錄：${publicDirectory}`); // 輸出 public 靜態檔案目錄
  console.log(`允許跨網域來源：${allowedOrigins.length ? allowedOrigins.join(', ') : '僅同主機'}`); // 顯示目前跨網域政策
}); // 結束 HTTP 伺服器啟動
function shutdown() { // 安全停止位置廣播與網路伺服器
  clearInterval(positionTimer); // 停止每 0.1 秒的位置廣播計時器
  io.close(() => { // 關閉 Socket.IO 與底層 HTTP 伺服器
    process.exit(0); // 在所有連線關閉後正常結束程序
  }); // 結束 Socket.IO 關閉回呼
} // 結束伺服器關閉程序
process.on('SIGINT', shutdown); // 接收 Ctrl+C 並安全關閉伺服器
process.on('SIGTERM', shutdown); // 接收系統終止訊號並安全關閉伺服器
