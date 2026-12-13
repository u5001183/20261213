const SERVER_URL = 'https://cfchen58.synology.me:3443'; // 老師的全班共用多人連線伺服器
const sketch = (p) => { // 建立使用 p5.js 實例模式的互動草圖
let scene; // 儲存 Three.js 場景控制器
let mpStatus = 'offline'; // 記錄多人連線狀態
let mpStatusText = '尚未連線'; // 記錄多人連線狀態說明
let mpPlayers = []; // 儲存同房間所有玩家資料
let mpChatLog = []; // 儲存最近的聊天與系統訊息
let mpLastProgress = -1; // 記錄上次回報的答對題數，避免重複送出
let mpLastAppearanceSent = 0; // 記錄上次廣播外觀的時間（毫秒）
const remoteAvatars = new Map(); // 其他玩家編號 → 3D 角色資料
const remoteAppearances = new Map(); // 其他玩家編號 → 外觀設定
const LOOK_SHIRTS = [0xe2557a, 0x1d7de2, 0xf08fb5, 0xf2b705, 0x8a5bd6, 0xf4f4f4]; // 對應伺服器 look 0～5 的預設上衣顏色
const mpWrongStamps = new Set(); // 記錄曾經答錯過的集章編號，用來計算第一次就答對的題數
let width = 0; // 儲存 p5.js 畫布的目前寬度
let height = 0; // 儲存 p5.js 畫布的目前高度
let drawingContext; // 儲存 p5.js 畫布的 2D 繪圖內容
const pixelDensity = p.pixelDensity.bind(p); // 綁定實例的像素密度設定
const createCanvas = p.createCanvas.bind(p); // 綁定實例的畫布建立函式
const clear = p.clear.bind(p); // 綁定實例的畫布清除函式
const resizeCanvas = p.resizeCanvas.bind(p); // 綁定實例的畫布縮放函式
const push = p.push.bind(p); // 綁定實例的繪圖樣式暫存函式
const pop = p.pop.bind(p); // 綁定實例的繪圖樣式還原函式
const noStroke = p.noStroke.bind(p); // 綁定實例的無外框設定
const fill = p.fill.bind(p); // 綁定實例的填色設定
const rect = p.rect.bind(p); // 綁定實例的矩形繪製函式
const text = p.text.bind(p); // 綁定實例的文字繪製函式
const textAlign = p.textAlign.bind(p); // 綁定實例的文字對齊設定
const textStyle = p.textStyle.bind(p); // 綁定實例的文字字重設定
const textSize = p.textSize.bind(p); // 綁定實例的文字尺寸設定
const textWidth = p.textWidth.bind(p); // 綁定實例的文字寬度量測函式
const stroke = p.stroke.bind(p); // 綁定實例的外框顏色設定
const strokeWeight = p.strokeWeight.bind(p); // 綁定實例的外框粗細設定
const constrain = p.constrain.bind(p); // 綁定實例的數值範圍限制函式
const LEFT = p.LEFT; // 儲存實例的左側文字對齊常數
const RIGHT = p.RIGHT; // 儲存實例的右側文字對齊常數
const CENTER = p.CENTER; // 儲存實例的置中文字對齊常數
const BOLD = p.BOLD; // 儲存實例的粗體字重常數
const NORMAL = p.NORMAL; // 儲存實例的一般字重常數
let isCameraDragging = false; // 記錄目前是否正在拖曳旋轉攝影機
let lastPointerX = 0; // 記錄上一個滑鼠指標的水平位置
let lastPointerY = 0; // 記錄上一個滑鼠指標的垂直位置
let activePointerId = null; // 記錄目前操作中的滑鼠指標識別碼
let pointerStartX = 0; // 記錄滑鼠左鍵按下時的水平位置
let pointerStartY = 0; // 記錄滑鼠左鍵按下時的垂直位置
let hasDraggedPointer = false; // 記錄目前操作是否已達攝影機拖曳距離
let stampLabelHitboxes = []; // 儲存 p5.js 集章標籤的滑鼠點擊範圍
let quizOptionHitboxes = []; // 儲存四個數學選項的滑鼠點擊範圍
const pressedDirections = new Set(); // 儲存目前按住的方向鍵
function setup() { // 初始化 p5.js 實例畫布與 Three.js 場景
  pixelDensity(1); // 降低高解析螢幕的額外繪製負擔
  createCanvas(p.windowWidth, p.windowHeight); // 建立覆蓋視窗的透明互動畫布
  const overlay = p.canvas; // 取得此 p5.js 實例建立的畫布
  overlay.style.position = 'fixed'; // 讓互動畫布固定覆蓋整個視窗
  overlay.style.inset = '0'; // 將互動畫布貼齊視窗四側
  overlay.style.zIndex = '1'; // 將互動畫布放在 3D 畫面上方
  overlay.style.pointerEvents = 'none'; // 讓滑鼠事件傳遞至頁面與滾輪監聽器
  scene = new FloatingParkScene(document.body); // 建立 Three.js 浮島公園
  window.addEventListener('wheel', handleZoom, { passive: false }); // 接收滾輪縮放事件
  window.addEventListener('pointerdown', handlePointerDown); // 接收滑鼠按鍵開始事件
  window.addEventListener('pointermove', handlePointerMove); // 接收滑鼠移動並旋轉攝影機
  window.addEventListener('pointerup', handlePointerUp); // 接收滑鼠放開並停止旋轉
  window.addEventListener('pointercancel', handlePointerUp); // 指標操作取消時停止旋轉
  window.addEventListener('blur', handlePointerUp); // 視窗失焦時停止攝影機拖曳
  window.addEventListener('blur', clearPressedDirections); // 視窗失焦時清除方向鍵狀態
  document.getElementById('player-form').addEventListener('submit', handlePlayerForm); // 接收玩家角色設定表單
  setupMultiplayer(); // 連線到老師的多人伺服器
} // 結束初始化程序
function setupMultiplayer() { // 依照老師的 MP API 建立多人連線
  if (typeof MP === 'undefined') { // 確認 index.html 已載入伺服器上的 mp.js
    mpStatus = 'error'; // 標記無法使用多人連線
    mpStatusText = '找不到 MP（請確認 index.html 有載入 mp.js）'; // 顯示缺少 mp.js 的提示
    console.error('MP 未定義：請在 index.html 加入 <script src="' + SERVER_URL + '/mp.js"></script>'); // 在主控台提示修正方式
    return; // 沒有 MP 時不繼續連線
  } // 結束 MP 存在檢查
  MP.on('status', (status, message) => { mpStatus = status; mpStatusText = message || status; }); // 更新連線狀態
  MP.on('welcome', (info) => { mpStatusText = `已連上（房間：${info.room}）`; mpLastProgress = -1; }); // 加入成功後重新回報進度
  MP.on('players', (list) => { // 收到同房間玩家清單
    mpPlayers = list; // 更新玩家清單供介面顯示
    syncRemoteAvatars(list.filter((player) => !player.me)); // 在 3D 島上建立、更新或移除其他玩家
  }); // 結束玩家清單處理
  MP.onMessage('appearance', (data, from) => { // 收到其他玩家廣播的外觀設定
    if (!data || typeof data !== 'object') { // 確認外觀資料格式正確
      return; // 忽略格式錯誤的資料
    } // 結束外觀資料檢查
    const fromId = from && typeof from === 'object' ? from.id : from; // 取得送出外觀的玩家編號
    remoteAppearances.set(fromId, data); // 記錄該玩家的外觀
    const avatar = remoteAvatars.get(fromId); // 取得該玩家目前的 3D 角色
    if (avatar) { // 確認角色已建立
      rebuildRemoteAvatar(avatar, data); // 依新外觀重建角色
    } // 結束角色外觀更新
  }); // 結束外觀訊息處理
  MP.on('welcome', () => { mpLastAppearanceSent = 0; }); // 加入房間後立刻廣播自己的外觀
  MP.on('chat', (message) => { // 收到聊天或系統訊息
    mpChatLog.push(message); // 加入訊息紀錄
    mpChatLog = mpChatLog.slice(-4); // 只保留最近四則訊息
  }); // 結束聊天處理
  const nickname = document.getElementById('player-nickname').value.trim() || '玩家'; // 讀取表單上的暱稱
  MP.connect(SERVER_URL, { name: nickname, look: 0, room: '' }); // room 留空＝自動用 GitHub 帳號當房間
} // 結束多人連線設定
function defaultAppearance(look) { // 依伺服器 look 編號產生預設外觀
  return { shirtColor: LOOK_SHIRTS[Math.abs(look || 0) % LOOK_SHIRTS.length], hairColor: 0x402a21, skinColor: 0xf0bd8e, pantsColor: 0x354c68, wearHat: false, hatColor: 0xffc400, carryBackpack: false, backpackColor: 0x2864b4, hasPet: false, petColor: 0xc48145 }; // 回傳簡單的預設外觀
} // 結束預設外觀
function sanitizeAppearance(data, look) { // 整理其他玩家送來的外觀，避免錯誤資料造成當機
  const base = defaultAppearance(look); // 以預設外觀為基礎
  const color = (value, fallback) => Number.isInteger(value) && value >= 0 && value <= 0xffffff ? value : fallback; // 只接受有效的 RGB 整數
  if (!data) { // 沒有收到外觀時
    return base; // 使用預設外觀
  } // 結束外觀存在檢查
  return Object.assign(base, { shirtColor: color(data.shirtColor, base.shirtColor), hairColor: color(data.hairColor, base.hairColor), wearHat: Boolean(data.wearHat), carryBackpack: Boolean(data.carryBackpack), hasPet: Boolean(data.hasPet) }); // 合併有效的外觀欄位
} // 結束外觀整理
function getMyAppearance() { // 讀取自己目前的角色外觀
  const options = scene.player.options; // 取得場景中玩家的外觀設定
  return { shirtColor: options.shirtColor, hairColor: options.hairColor, wearHat: options.wearHat, carryBackpack: options.carryBackpack, hasPet: options.hasPet }; // 只傳送需要的欄位
} // 結束外觀讀取
function createRemoteGroup(appearance, name) { // 建立其他玩家的 3D 角色與頭頂暱稱
  const group = scene.createPerson(appearance); // 使用場景原本的人物建立函式
  const label = scene.createNameLabel(name); // 使用場景原本的暱稱標籤
  group.add(label); // 將暱稱放在頭頂
  scene.scene.add(group); // 加入 3D 場景
  return { group: group, label: label }; // 回傳角色與標籤
} // 結束其他玩家角色建立
function rebuildRemoteAvatar(avatar, data) { // 依新外觀或新暱稱重建其他玩家角色
  const previous = avatar.group; // 暫存舊角色
  const created = createRemoteGroup(sanitizeAppearance(data, avatar.look), avatar.name); // 建立新角色
  created.group.position.copy(previous.position); // 保留目前位置
  created.group.rotation.copy(previous.rotation); // 保留目前面向
  scene.scene.remove(previous); // 移除舊角色
  avatar.group = created.group; // 更新角色參照
  avatar.label = created.label; // 更新暱稱標籤參照
} // 結束其他玩家角色重建
function syncRemoteAvatars(list) { // 依伺服器清單同步其他玩家角色
  if (!scene) { // 確認場景已建立
    return; // 場景尚未建立時略過
  } // 結束場景檢查
  const seen = new Set(); // 記錄這次清單中出現的玩家
  for (const player of list) { // 逐一處理其他玩家
    seen.add(player.id); // 標記此玩家仍在房間
    let avatar = remoteAvatars.get(player.id); // 取得既有角色
    if (!avatar) { // 新加入的玩家
      const created = createRemoteGroup(sanitizeAppearance(remoteAppearances.get(player.id), player.look), player.name); // 建立新角色
      created.group.position.set(player.x, 0.515, player.z); // 直接放到目前位置
      avatar = { group: created.group, label: created.label, name: player.name, look: player.look, x: player.x, z: player.z, r: player.r, lastMoveAt: 0 }; // 建立角色資料
      remoteAvatars.set(player.id, avatar); // 記錄角色
    } // 結束新玩家處理
    if (avatar.name !== player.name) { // 玩家換了暱稱
      avatar.name = player.name; // 更新暱稱
      rebuildRemoteAvatar(avatar, remoteAppearances.get(player.id)); // 重建角色以更新頭頂文字
    } // 結束暱稱更新
    if (avatar.x !== player.x || avatar.z !== player.z) { // 位置有變化
      avatar.lastMoveAt = performance.now(); // 記錄最後移動時間以播放走路動畫
    } // 結束位置變化檢查
    avatar.x = player.x; // 更新目標水平位置
    avatar.z = player.z; // 更新目標深度位置
    avatar.r = player.r; // 更新目標面向
  } // 結束其他玩家處理
  for (const [id, avatar] of remoteAvatars) { // 檢查已離開的玩家
    if (!seen.has(id)) { // 玩家已不在清單中
      scene.scene.remove(avatar.group); // 從場景移除角色
      remoteAvatars.delete(id); // 刪除角色資料
      remoteAppearances.delete(id); // 刪除外觀資料
    } // 結束離開玩家處理
  } // 結束離開檢查
} // 結束其他玩家同步
function updateRemoteAvatars(deltaSeconds) { // 每個影格平滑移動其他玩家並播放走路動畫
  const blend = 1 - Math.exp(-12 * Math.min(deltaSeconds, 0.1)); // 計算平滑插值比例
  const now = performance.now(); // 取得目前時間
  for (const avatar of remoteAvatars.values()) { // 逐一更新其他玩家
    const group = avatar.group; // 取得角色模型
    group.position.x += (avatar.x - group.position.x) * blend; // 平滑靠近目標水平位置
    group.position.z += (avatar.z - group.position.z) * blend; // 平滑靠近目標深度位置
    group.position.y = 0.515; // 讓雙腳貼齊地面
    const turn = Math.atan2(Math.sin(avatar.r - group.rotation.y), Math.cos(avatar.r - group.rotation.y)); // 計算最短轉向角度
    group.rotation.y += turn * blend; // 平滑轉向
    scene.animatePerson(group, scene.clock * 8, now - avatar.lastMoveAt < 250); // 最近有移動就播放走路動畫
  } // 結束其他玩家更新
} // 結束其他玩家動畫
function getMyPose() { // 取得自己角色的位置與面向，供 MP.move 回報
  if (typeof scene.getPlayerPose === 'function') { // 優先使用場景提供的位置函式
    return scene.getPlayerPose(); // 回傳 { x, z, r }
  } // 結束位置函式檢查
  const body = scene.player && (scene.player.group || scene.player.mesh || scene.player); // 嘗試取得玩家角色的 3D 物件
  if (body && body.position) { // 確認角色物件有位置資料
    const facing = body.rotation ? body.rotation.y : 0; // 取得角色面向
    return { x: body.position.x, z: body.position.z, r: Math.atan2(Math.sin(facing), Math.cos(facing)) }; // 回傳地面座標與 -π～π 的面向
  } // 結束角色物件檢查
  return null; // 找不到玩家位置時不回報
} // 結束玩家位置取得
function updateMultiplayer() { // 每個影格回報自己的位置與答題進度
  if (typeof MP === 'undefined' || !MP.joined) { // 確認已成功加入房間
    return; // 尚未連線時不回報
  } // 結束連線狀態檢查
  if (Date.now() - mpLastAppearanceSent > 3000) { // 每 3 秒廣播一次外觀，讓新加入的人也看得到
    MP.send('appearance', getMyAppearance()); // 傳送自己的外觀設定
    mpLastAppearanceSent = Date.now(); // 記錄廣播時間
  } // 結束外觀廣播
  const pose = getMyPose(); // 取得自己的位置
  if (pose) { // 確認有取得位置
    MP.move(pose.x, pose.z, pose.r || 0); // 回報位置（mp.js 會自動節流）
  } // 結束位置回報
  for (const stamp of scene.stamps) { // 逐一檢查是否曾經答錯
    if (stamp.answerFeedback === 'wrong') { // 這一題出現過答錯狀態
      mpWrongStamps.add(stamp.id); // 記錄這題不是第一次就答對
    } // 結束答錯記錄
  } // 結束答錯檢查
  const collected = scene.stamps.filter((stamp) => stamp.collected); // 取得已答對的題目
  if (collected.length !== mpLastProgress) { // 答對題數有變化時才回報
    const firstTry = collected.filter((stamp) => !mpWrongStamps.has(stamp.id)).length; // 計算第一次就答對的題數
    MP.progress(collected.length, firstTry); // 回報答對題數與第一次答對題數
    mpLastProgress = collected.length; // 記錄已回報的題數
  } // 結束進度回報
} // 結束多人狀態更新
function drawMultiplayerPanel() { // 在右下角顯示連線狀態與同房間玩家
  const lines = mpPlayers.map((player) => `${player.me ? '★ ' : ''}${player.name}　${player.n} 題${player.done ? ' ✓' : ''}`); // 組合每位玩家的進度文字
  const chatLines = mpChatLog.map((message) => message.sys ? `〔${message.text}〕` : `${message.name}：${message.text}`); // 組合最近聊天訊息
  const panelWidth = Math.min(230, width - 24); // 依畫面寬度限制面板寬度
  const panelHeight = 34 + (lines.length + chatLines.length) * 17; // 依內容行數計算面板高度
  const panelX = width - panelWidth - 12; // 將面板靠齊畫面右側
  const panelY = 60; // 放在完成訊息下方
  const colors = { online: '#168a46', connecting: '#e87513', offline: '#9aabb0', error: '#d43e3e' }; // 各連線狀態的顏色
  push(); // 暫存繪圖樣式
  noStroke(); // 移除面板外框
  fill(255, 235); // 設定半透明白色底
  rect(panelX, panelY, panelWidth, panelHeight, 10); // 繪製多人面板
  textAlign(LEFT, CENTER); // 文字靠左
  textStyle(BOLD); // 標題粗體
  textSize(12); // 標題字體大小
  fill(colors[mpStatus] || '#62747b'); // 依狀態設定顏色
  text(`● ${mpStatusText}`, panelX + 10, panelY + 16, panelWidth - 20); // 顯示連線狀態
  textStyle(NORMAL); // 內容一般字重
  textSize(11); // 內容字體大小
  fill('#203c46'); // 內容文字顏色
  [...lines, ...chatLines].forEach((line, index) => text(line, panelX + 10, panelY + 34 + index * 17)); // 逐行顯示玩家與聊天
  pop(); // 還原繪圖樣式
} // 結束多人面板繪製
function draw() { // 每個動畫影格更新並繪製 3D 場景
  width = p.width; // 同步目前 p5.js 畫布寬度供介面排版使用
  height = p.height; // 同步目前 p5.js 畫布高度供介面排版使用
  drawingContext = p.drawingContext; // 同步 p5.js 2D 繪圖內容供陰影設定使用
  clear(); // 清除透明覆蓋層以顯示下方的 Three.js 畫面
  if (scene) { // 確認 3D 場景已完成初始化
    updateKeyboardMovement(p.deltaTime / 1000); // 依方向鍵推進玩家角色
    scene.update(p.deltaTime / 1000); // 使用秒數更新人物、鏡頭與腳踏車動畫
    updateRemoteAvatars(p.deltaTime / 1000); // 平滑移動其他玩家的 3D 角色
    scene.render(); // 繪製目前的 3D 場景
    updateMultiplayer(); // 回報自己的位置與答題進度給伺服器
    drawStampInterface(); // 繪製集章標籤、進度與地點說明
    drawMultiplayerPanel(); // 顯示連線狀態與同房間玩家
  } // 結束場景初始化檢查
} // 結束動畫影格程序
function drawStampInterface() { // 使用 p5.js 繪製所有集章操作介面
  drawStampProgress(); // 在畫面左上方顯示集章進度
  drawStampLabels(); // 在集章地點上方繪製可點選膠囊標籤
  drawQuizQuestion(); // 在玩家抵達集章點時顯示四選一數學題目
  drawStampDescription(); // 在畫面下方顯示目前地點說明
  drawStampCompletion(); // 集滿五個地點後顯示完成訊息
} // 結束集章介面繪製
function drawStampProgress() { // 繪製左上角的集章進度卡片
  const stamps = scene.stamps; // 取得所有集章地點資料
  const collectedCount = stamps.filter((stamp) => stamp.collected).length; // 計算已完成的集章數量
  const panel = document.getElementById('player-panel').getBoundingClientRect(); // 取得玩家設定面板的實際位置
  const cardWidth = Math.min(190, width - 24); // 依畫面寬度限制進度卡片尺寸
  const cardHeight = 76; // 設定集章進度卡片高度以顯示五個答題勾選狀態
  const cardX = 12; // 將進度卡片靠齊畫面左側
  const cardY = Math.min(panel.bottom + 8, height - cardHeight - 8); // 將進度卡片放在玩家設定面板下方
  push(); // 暫存 p5.js 繪圖樣式
  drawingContext.shadowColor = 'rgba(20, 54, 65, 0.2)'; // 設定進度卡片的柔和陰影
  drawingContext.shadowBlur = 10; // 柔化進度卡片陰影邊緣
  drawingContext.shadowOffsetY = 3; // 讓卡片陰影稍微向下
  noStroke(); // 移除進度卡片外框
  fill(255, 246); // 設定進度卡片為半透明白色
  rect(cardX, cardY, cardWidth, cardHeight, 12); // 繪製圓角白色進度卡片
  drawingContext.shadowColor = 'transparent'; // 清除後續文字的陰影
  drawingContext.shadowBlur = 0; // 停用後續文字的陰影模糊
  drawingContext.shadowOffsetY = 0; // 清除後續文字的陰影位移
  textAlign(LEFT, CENTER); // 將進度標題靠左並垂直置中
  textStyle(BOLD); // 使用粗體呈現進度標題
  textSize(13); // 設定進度標題字體大小
  fill('#183444'); // 設定進度標題文字顏色
  text('集章進度', cardX + 12, cardY + 17); // 顯示集章進度標題
  textAlign(RIGHT, CENTER); // 將集章數字靠右對齊
  fill('#147c6b'); // 設定集章數字的綠色
  text(`${collectedCount} / ${stamps.length}`, cardX + cardWidth - 12, cardY + 17); // 顯示已完成的集章數量
  noStroke(); // 移除進度條外框
  fill('#d7e8e3'); // 設定尚未完成部分的進度條底色
  rect(cardX + 12, cardY + 34, cardWidth - 24, 9, 5); // 繪製進度條底槽
  fill('#23a66c'); // 設定已完成部分的綠色進度
  rect(cardX + 12, cardY + 34, (cardWidth - 24) * collectedCount / stamps.length, 9, 5); // 依已收集數量繪製進度條
  textAlign(CENTER, CENTER); // 將各題答題狀態水平置中
  textSize(13); // 設定勾選狀態符號大小
  for (let index = 0; index < stamps.length; index += 1) { // 依序顯示五個數學題的答題狀態
    const markerX = cardX + 24 + index * (cardWidth - 48) / Math.max(stamps.length - 1, 1); // 計算每個答題狀態符號的水平位置
    fill(stamps[index].collected ? '#168a46' : '#9aabb0'); // 依答題狀態設定綠色勾號或灰色空心圓
    text(stamps[index].collected ? '✓' : '○', markerX, cardY + 59); // 顯示已答對勾號或待完成圓圈
  } // 結束五個答題狀態繪製
  pop(); // 還原 p5.js 繪圖樣式
} // 結束集章進度卡片繪製
function drawStampLabels() { // 繪製地點上方可點選的白色膠囊標籤
  stampLabelHitboxes = []; // 清除上一個動畫影格的點擊範圍
  const panel = document.getElementById('player-panel').getBoundingClientRect(); // 取得玩家設定面板的遮擋範圍
  const progressY = Math.min(panel.bottom + 8, height - 84); // 計算集章進度卡片的垂直位置
  const progressBounds = { left: 12, right: Math.min(202, width - 12), top: progressY, bottom: progressY + 76 }; // 記錄集章進度卡片的遮擋範圍
  const labelBottom = scene.activeQuestionId === null ? height - 95 : height - 168; // 為答題卡片保留標籤外的下方空間
  const labels = scene.getStampLabelPositions(); // 取得集章地點的攝影機投影座標
  push(); // 暫存 p5.js 繪圖樣式
  textAlign(CENTER, CENTER); // 將標籤文字置中
  textStyle(BOLD); // 使用粗體提升標籤辨識度
  textSize(12); // 設定膠囊標籤文字大小
  for (const label of labels) { // 逐一繪製位於畫面中的集章標籤
    if (!label.visible) { // 確認標籤是否位於目前攝影機畫面
      continue; // 略過目前不可見的集章標籤
    } // 結束標籤可見範圍檢查
    const labelText = `${String(label.id).padStart(2, '0')}  ${label.name}${label.collected ? ' ✓' : ''}`; // 組合集章編號與地點名稱
    const labelWidth = Math.max(108, textWidth(labelText) + 22); // 依文字長度計算白色膠囊標籤寬度
    const labelHeight = 29; // 設定白色膠囊標籤高度
    const halfWidth = labelWidth / 2; // 計算標籤半寬供位置限制使用
    let labelX = constrain(label.x, halfWidth + 5, width - halfWidth - 5); // 避免標籤超出畫面左右邊界
    let labelY = constrain(label.y - 17, labelHeight / 2 + 5, labelBottom); // 將標籤放在地點投影位置上方並避開答題卡片
    const panelOverlap = labelX + halfWidth > panel.left && labelX - halfWidth < panel.right && labelY + labelHeight / 2 > panel.top && labelY - labelHeight / 2 < panel.bottom; // 判斷標籤是否被玩家設定面板遮住
    const progressOverlap = labelX + halfWidth > progressBounds.left && labelX - halfWidth < progressBounds.right && labelY + labelHeight / 2 > progressBounds.top && labelY - labelHeight / 2 < progressBounds.bottom; // 判斷標籤是否與集章進度卡片重疊
    if (panelOverlap) { // 確認標籤是否被玩家設定面板遮住
      labelX = constrain(panel.right + halfWidth + 8, halfWidth + 5, width - halfWidth - 5); // 僅將標籤水平移至設定面板右側
    } // 結束設定面板避讓
    if (progressOverlap) { // 確認標籤是否被集章進度卡片遮住
      labelY = constrain(progressBounds.bottom + labelHeight / 2 + 5, labelHeight / 2 + 5, labelBottom); // 僅將標籤垂直移至進度卡片下方
    } // 結束進度卡片避讓
    const overlapsLabel = stampLabelHitboxes.some((hitbox) => Math.abs(labelX - hitbox.x) < (labelWidth + hitbox.width) / 2 + 4 && Math.abs(labelY - hitbox.y) < labelHeight + 3); // 檢查標籤是否與已繪製的標籤重疊
    if (overlapsLabel) { // 確認標籤需要避開其他集章標籤
      labelY = constrain(labelY + labelHeight + 5, labelHeight / 2 + 5, labelBottom); // 將重疊標籤往下錯開
    } // 結束集章標籤避讓
    push(); // 暫存單一標籤的繪圖樣式
    drawingContext.shadowColor = 'rgba(20, 54, 65, 0.24)'; // 設定白色膠囊標籤陰影
    drawingContext.shadowBlur = 8; // 柔化膠囊標籤陰影
    drawingContext.shadowOffsetY = 2; // 讓膠囊標籤陰影稍微向下
    stroke(label.collected ? '#168a46' : '#f46b00'); // 依集章狀態設定橘色或綠色標籤外框
    strokeWeight(1.5); // 設定膠囊標籤外框粗細
    fill(255, 250); // 使用不透明白色繪製膠囊標籤
    rect(labelX - halfWidth, labelY - labelHeight / 2, labelWidth, labelHeight, labelHeight / 2); // 繪製白色圓角膠囊標籤
    drawingContext.shadowColor = 'transparent'; // 清除標籤文字的陰影
    drawingContext.shadowBlur = 0; // 停用標籤文字的陰影模糊
    drawingContext.shadowOffsetY = 0; // 清除標籤文字的陰影位移
    noStroke(); // 移除標籤文字外框
    fill(label.collected ? '#147a3e' : '#263c45'); // 依集章狀態設定標籤文字顏色
    text(labelText, labelX, labelY); // 繪製集章編號與地點名稱
    pop(); // 還原單一標籤的繪圖樣式
    stampLabelHitboxes.push({ id: label.id, x: labelX, y: labelY, width: labelWidth, height: labelHeight }); // 儲存標籤座標供滑鼠點擊判斷
  } // 結束五個集章標籤繪製
  pop(); // 還原 p5.js 繪圖樣式
} // 結束集章標籤繪製
function drawQuizQuestion() { // 繪製目前集章地點的四選一數學題目
  quizOptionHitboxes = []; // 清除上一個動畫影格的選項點擊範圍
  const stamp = scene.stamps.find((point) => point.id === scene.activeQuestionId); // 取得玩家目前所在位置的待答題目
  if (!stamp) { // 確認玩家已進入尚未答對的集章地點
    return; // 尚未抵達題目位置時不顯示答題卡片
  } // 結束題目可用狀態檢查
  const cardWidth = Math.min(440, width - 24); // 依畫面寬度限制答題卡片大小
  const cardHeight = 156; // 設定可容納題目與四個選項的卡片高度
  const cardX = (width - cardWidth) / 2; // 將答題卡片水平置中
  const cardY = height - cardHeight - 12; // 將答題卡片放在畫面下方
  push(); // 暫存答題卡片的繪圖樣式
  drawingContext.shadowColor = 'rgba(20, 54, 65, 0.24)'; // 設定答題卡片的柔和陰影
  drawingContext.shadowBlur = 10; // 柔化答題卡片陰影邊緣
  drawingContext.shadowOffsetY = 3; // 讓卡片陰影稍微向下
  noStroke(); // 移除答題卡片外框
  fill(255, 250); // 使用半透明白色卡片底色
  rect(cardX, cardY, cardWidth, cardHeight, 12); // 繪製數學題目答題卡片
  drawingContext.shadowColor = 'transparent'; // 清除後續文字與選項的陰影
  drawingContext.shadowBlur = 0; // 停用後續繪圖的陰影模糊
  drawingContext.shadowOffsetY = 0; // 清除後續繪圖的陰影位移
  textAlign(LEFT, CENTER); // 將題目文字靠左對齊
  textStyle(BOLD); // 使用粗體顯示題目地點
  textSize(11); // 設定答題卡片標題大小
  fill('#168a7a'); // 設定題目標題的青綠色
  text(`數學挑戰｜${String(stamp.id).padStart(2, '0')} ${stamp.name}`, cardX + 12, cardY + 17); // 顯示題目編號與所在景點
  textSize(14); // 設定數學題目文字大小
  fill('#183444'); // 設定數學題目文字顏色
  text(stamp.question, cardX + 12, cardY + 41); // 顯示目前數學選擇題
  textStyle(NORMAL); // 使用一般字重顯示答題提示
  textSize(11); // 設定答題提示文字大小
  fill(stamp.answerFeedback === 'wrong' ? '#d43e3e' : '#62747b'); // 答錯時使用紅色顯示叉號提示
  text(stamp.answerFeedback === 'wrong' ? '✕ 答錯了，再試一次！' : '請選出正確答案：', cardX + 12, cardY + 62); // 顯示答錯叉號或作答提示
  const optionGap = 8; // 設定兩個選項欄位之間的間距
  const optionWidth = (cardWidth - 36) / 2; // 計算每個選項按鈕寬度
  const optionHeight = 30; // 設定每個選項按鈕高度
  for (let index = 0; index < stamp.options.length; index += 1) { // 逐一繪製四個數學答案選項
    const column = index % 2; // 計算目前選項所在的欄位
    const row = Math.floor(index / 2); // 計算目前選項所在的列
    const optionX = cardX + 12 + column * (optionWidth + optionGap); // 計算選項按鈕的水平座標
    const optionY = cardY + 77 + row * 36; // 計算選項按鈕的垂直座標
    push(); // 暫存單一答案按鈕的繪圖樣式
    stroke('#d3e2df'); // 設定答案按鈕的淡青綠外框
    strokeWeight(1); // 設定答案按鈕外框粗細
    fill('#f5faf8'); // 設定答案按鈕的淡色底圖
    rect(optionX, optionY, optionWidth, optionHeight, 8); // 繪製可點選的答案按鈕
    noStroke(); // 移除按鈕文字外框
    fill('#203c46'); // 設定答案文字顏色
    textStyle(BOLD); // 使用粗體標示選項
    textSize(12); // 設定答案選項文字大小
    text(`${String.fromCharCode(65 + index)}. ${stamp.options[index]}`, optionX + 10, optionY + optionHeight / 2); // 顯示英文字母與數學答案
    pop(); // 還原單一答案按鈕的繪圖樣式
    quizOptionHitboxes.push({ index: index, x: optionX, y: optionY, width: optionWidth, height: optionHeight }); // 儲存答案按鈕位置供滑鼠作答
  } // 結束四個答案選項繪製
  pop(); // 還原答題卡片繪圖樣式
} // 結束數學選擇題繪製
function drawStampDescription() { // 在畫面下方顯示選取地點的介紹
  if (scene.activeQuestionId !== null) { // 確認答題卡片目前正在顯示
    return; // 避免地點說明卡片遮住數學題目
  } // 結束答題介面遮擋檢查
  const selectedStamp = scene.stamps.find((stamp) => stamp.id === scene.selectedStampId); // 取得目前正在前往或已完成的地點
  const cardWidth = Math.min(420, width - 24); // 依畫面寬度限制地點說明卡片尺寸
  const cardHeight = selectedStamp ? 72 : 48; // 依是否選取地點調整說明卡片高度
  const cardX = (width - cardWidth) / 2; // 將地點說明卡片水平置中
  const cardY = height - cardHeight - 12; // 將地點說明卡片靠齊畫面下方
  const collectedCount = scene.stamps.filter((stamp) => stamp.collected).length; // 計算已完成的集章數量
  push(); // 暫存 p5.js 繪圖樣式
  drawingContext.shadowColor = 'rgba(20, 54, 65, 0.2)'; // 設定說明卡片的柔和陰影
  drawingContext.shadowBlur = 10; // 柔化說明卡片陰影
  drawingContext.shadowOffsetY = 3; // 讓說明卡片陰影稍微向下
  noStroke(); // 移除說明卡片外框
  fill(255, 245); // 設定說明卡片為半透明白色
  rect(cardX, cardY, cardWidth, cardHeight, 12); // 繪製下方地點說明卡片
  drawingContext.shadowColor = 'transparent'; // 清除文字的陰影
  drawingContext.shadowBlur = 0; // 停用文字的陰影模糊
  drawingContext.shadowOffsetY = 0; // 清除文字的陰影位移
  textAlign(LEFT, CENTER); // 將地點說明文字靠左對齊
  textSize(12); // 設定地點標題字體大小
  textStyle(BOLD); // 使用粗體顯示地點名稱
  fill('#183444'); // 設定地點標題文字顏色
  if (selectedStamp) { // 確認玩家已選取集章地點
    text(`${String(selectedStamp.id).padStart(2, '0')}｜${selectedStamp.name}`, cardX + 12, cardY + 18); // 顯示選取地點的編號與名稱
    textStyle(NORMAL); // 使用一般字重顯示地點介紹
    textSize(11); // 設定地點介紹字體大小
    fill('#49616c'); // 設定地點介紹文字顏色
    text(selectedStamp.description, cardX + 12, cardY + 48, cardWidth - 24); // 顯示選取地點的詳細說明
    textAlign(RIGHT, CENTER); // 將集章狀態靠右對齊
    textStyle(BOLD); // 使用粗體呈現集章狀態
    fill(selectedStamp.collected ? '#168a46' : '#e87513'); // 依答題狀態設定提示文字顏色
    text(selectedStamp.collected ? '✓ 答對了' : selectedStamp.answerFeedback === 'wrong' ? '✕ 再試一次' : '前往中', cardX + cardWidth - 12, cardY + 18); // 顯示答對勾號、答錯叉號或前往狀態
  } else { // 玩家尚未選取集章地點
    text('點選地圖上的白色集章標籤，開始探索。', cardX + 12, cardY + cardHeight / 2); // 提示玩家點選標籤開始旅程
  } // 結束地點說明狀態處理
  if (collectedCount === scene.stamps.length) { // 確認五個集章地點都已完成
    textAlign(RIGHT, CENTER); // 將全部集章完成狀態靠右對齊
    textStyle(BOLD); // 使用粗體顯示全部完成狀態
    textSize(11); // 設定完成狀態字體大小
    fill('#168a46'); // 設定完成狀態的綠色
    text('五個地點已集滿！', cardX + cardWidth - 12, cardY + 48); // 在說明卡片顯示全部集滿
  } // 結束全部集章確認
  pop(); // 還原 p5.js 繪圖樣式
} // 結束地點說明卡片繪製
function drawStampCompletion() { // 顯示五個地點全部集滿的完成訊息
  const collectedCount = scene.stamps.filter((stamp) => stamp.collected).length; // 計算目前已完成的集章數量
  if (collectedCount !== scene.stamps.length) { // 確認是否仍有未完成的集章地點
    return; // 尚未集滿時不顯示完成訊息
  } // 結束集章完成狀態檢查
  const message = '恭喜完成！五題數學選擇題全答對。'; // 設定五題全部答對的完成訊息
  const messageWidth = Math.min(textWidth(message) + 32, width - 24); // 依畫面寬度計算完成訊息卡片尺寸
  const panel = document.getElementById('player-panel').getBoundingClientRect(); // 取得玩家設定面板的邊界
  const messageX = width - messageWidth - 12; // 將完成訊息靠齊畫面右上角
  const messageY = messageX < panel.right ? Math.min(panel.bottom + 8, height - 48) : 14; // 避免完成訊息與玩家設定面板重疊
  push(); // 暫存 p5.js 繪圖樣式
  drawingContext.shadowColor = 'rgba(20, 54, 65, 0.2)'; // 設定完成訊息卡片的柔和陰影
  drawingContext.shadowBlur = 9; // 柔化完成訊息卡片陰影
  noStroke(); // 移除完成訊息卡片外框
  fill('#168a46'); // 使用鮮明綠色顯示完成訊息
  rect(messageX, messageY, messageWidth, 34, 17); // 繪製圓角完成訊息卡片
  drawingContext.shadowColor = 'transparent'; // 清除完成訊息文字的陰影
  drawingContext.shadowBlur = 0; // 停用完成訊息文字的陰影模糊
  textAlign(CENTER, CENTER); // 將完成訊息置中
  textStyle(BOLD); // 使用粗體呈現完成訊息
  textSize(13); // 設定完成訊息字體大小
  fill(255); // 設定完成訊息為白色文字
  text(message, messageX + messageWidth / 2, messageY + 17); // 繪製全部集章完成訊息
  pop(); // 還原 p5.js 繪圖樣式
} // 結束完成訊息繪製
function getStampLabelAt(clientX, clientY) { // 依滑鼠位置判斷是否點選集章膠囊標籤
  const hitbox = stampLabelHitboxes.find((label) => clientX >= label.x - label.width / 2 && clientX <= label.x + label.width / 2 && clientY >= label.y - label.height / 2 && clientY <= label.y + label.height / 2); // 找出包含滑鼠位置的集章標籤
  return hitbox ? hitbox.id : null; // 回傳點選的集章編號或空值
} // 結束集章標籤點擊判斷
function getQuizOptionAt(clientX, clientY) { // 依滑鼠位置判斷是否點選數學答案
  const hitbox = quizOptionHitboxes.find((option) => clientX >= option.x && clientX <= option.x + option.width && clientY >= option.y && clientY <= option.y + option.height); // 找出包含滑鼠位置的答案按鈕
  return hitbox ? hitbox.index : null; // 回傳選項索引或未點選狀態
} // 結束數學選項點擊判斷
function handleKeyPressed(event) { // 記錄方向鍵按下狀態以供角色移動
  if (!event || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) { // 只攔截四個方向鍵
    return; // 忽略其他按鍵
  } // 結束方向鍵範圍檢查
  const activeElement = document.activeElement; // 取得目前正在輸入的介面元素
  if (activeElement && activeElement.matches('input, textarea, select, button, [contenteditable="true"]')) { // 確認玩家沒有在操作表單
    return; // 避免方向鍵干擾表單輸入
  } // 結束表單焦點檢查
  pressedDirections.add(event.key); // 記錄目前按住的移動方向
  return false; // 避免方向鍵觸發瀏覽器頁面捲動
} // 結束方向鍵按下處理
function handleKeyReleased(event) { // 清除放開的方向鍵狀態
  if (event && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) { // 確認放開的是方向鍵
    pressedDirections.delete(event.key); // 清除已放開的移動方向
    return false; // 避免方向鍵觸發瀏覽器頁面捲動
  } // 結束方向鍵放開處理
} // 結束方向鍵狀態清除
function clearPressedDirections() { // 視窗失焦時清除所有方向鍵狀態
  pressedDirections.clear(); // 避免切換視窗後角色持續移動
} // 結束方向鍵狀態重設
function updateKeyboardMovement(deltaSeconds) { // 依攝影機斜視角換算方向鍵移動方向
  const horizontal = Number(pressedDirections.has('ArrowRight')) - Number(pressedDirections.has('ArrowLeft')); // 計算螢幕水平移動方向
  const vertical = Number(pressedDirections.has('ArrowUp')) - Number(pressedDirections.has('ArrowDown')); // 計算螢幕垂直移動方向
  scene.movePlayerByCameraAxes(horizontal, vertical, deltaSeconds); // 將攝影機座標方向交給場景轉為地面移動
} // 結束方向鍵移動換算
function handleZoom(event) { // 依照滾輪方向調整透視攝影機遠近
  event.preventDefault(); // 避免瀏覽器頁面跟著滾動
  if (scene) { // 確認場景已建立
    scene.zoom(event.deltaY); // 將滾輪位移傳給場景攝影機
  } // 結束場景初始化檢查
} // 結束滾輪事件處理
function readColorInput(id) { // 將顏色選擇器的十六進位色碼轉成數值
  return parseInt(document.getElementById(id).value.slice(1), 16); // 回傳 Three.js 使用的 RGB 整數色碼
} // 結束顏色讀取函式
function handlePlayerForm(event) { // 套用暱稱與玩家角色外觀設定
  event.preventDefault(); // 避免表單提交時重新載入頁面
  scene.configurePlayer(document.getElementById('player-nickname').value, { shirtColor: readColorInput('shirt-color'), hairColor: readColorInput('hair-color'), wearHat: document.getElementById('wear-hat').checked, hatColor: 0xffc400, carryBackpack: document.getElementById('carry-backpack').checked, backpackColor: 0x2864b4, hasPet: document.getElementById('has-pet').checked, petColor: 0xc48145, pantsColor: 0x354c68 }); // 將表單設定套用至玩家角色
  const nickname = document.getElementById('player-nickname').value.trim(); // 讀取新的暱稱
  if (nickname && typeof MP !== 'undefined' && nickname !== MP._opt.name) { // 暱稱有變更時才通知伺服器
    MP.rename(nickname); // 以新暱稱重新加入房間
  } // 結束暱稱同步
  mpLastAppearanceSent = 0; // 外觀改變後下一個影格立刻廣播
} // 結束玩家角色表單處理
function handlePointerDown(event) { // 左鍵按下時開始拖曳攝影機
  if (!scene || event.button !== 0 || !scene.renderer.domElement.contains(event.target)) { // 忽略介面操作、未初始化場景或非左鍵操作
    return; // 結束不符合條件的按鍵事件
  } // 結束左鍵檢查
  isCameraDragging = true; // 啟用攝影機拖曳狀態
  hasDraggedPointer = false; // 將目前操作初始化為尚未拖曳
  activePointerId = event.pointerId; // 儲存目前滑鼠指標識別碼
  lastPointerX = event.clientX; // 記錄按下時的水平位置
  lastPointerY = event.clientY; // 記錄按下時的垂直位置
  pointerStartX = event.clientX; // 記錄左鍵按下時的水平起始位置
  pointerStartY = event.clientY; // 記錄左鍵按下時的垂直起始位置
  scene.renderer.domElement.style.cursor = 'grabbing'; // 顯示正在拖曳的游標樣式
  if (scene.renderer.domElement.setPointerCapture) { // 確認繪圖畫布支援指標捕捉
    scene.renderer.domElement.setPointerCapture(event.pointerId); // 持續接收畫布外的拖曳事件
  } // 結束指標捕捉檢查
  event.preventDefault(); // 避免拖曳時選取文字或觸發瀏覽器預設行為
} // 結束左鍵按下處理
function handlePointerMove(event) { // 拖曳時依滑鼠位移旋轉透視攝影機
  if (!isCameraDragging || !scene || event.pointerId !== activePointerId) { // 忽略未拖曳或非目前指標的移動
    return; // 結束無效的滑鼠移動事件
  } // 結束拖曳狀態檢查
  const deltaX = event.clientX - lastPointerX; // 計算滑鼠水平移動距離
  const deltaY = event.clientY - lastPointerY; // 計算滑鼠垂直移動距離
  if (!hasDraggedPointer && Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY) < 4) { // 將微小手震視為點擊而非拖曳
    lastPointerX = event.clientX; // 更新尚未拖曳時的水平指標位置
    lastPointerY = event.clientY; // 更新尚未拖曳時的垂直指標位置
    return; // 等待滑鼠移動超過拖曳門檻
  } // 結束點擊與拖曳判斷
  if (!hasDraggedPointer) { // 確認目前是第一次超過拖曳門檻
    scene.orbitCamera(event.clientX - pointerStartX, event.clientY - pointerStartY); // 套用從按下位置累計的攝影機旋轉量
    hasDraggedPointer = true; // 標記目前操作為攝影機拖曳
  } else { // 持續更新已開始的攝影機拖曳
    scene.orbitCamera(deltaX, deltaY); // 依照本次滑鼠位移旋轉攝影機
  } // 結束攝影機旋轉更新
  lastPointerX = event.clientX; // 更新目前的水平指標位置
  lastPointerY = event.clientY; // 更新目前的垂直指標位置
  event.preventDefault(); // 避免拖曳時觸發瀏覽器預設行為
} // 結束滑鼠移動處理
function handlePointerUp(event) { // 左鍵放開或指標取消時結束攝影機拖曳
  if (!isCameraDragging || (event && event.pointerId !== undefined && event.pointerId !== activePointerId)) { // 忽略未拖曳或其他指標的放開事件
    return; // 結束無效的滑鼠放開事件
  } // 結束指標識別檢查
  if (!hasDraggedPointer && event.type === 'pointerup' && scene.renderer.domElement.contains(event.target)) { // 將未拖曳的左鍵點擊視為移動目的地
    const optionIndex = getQuizOptionAt(event.clientX, event.clientY); // 優先判斷玩家是否點選數學答案選項
    if (optionIndex !== null) { // 確認玩家點選了題目答案
      scene.answerStampQuestion(optionIndex); // 判定答案並更新集章答題狀態
    } else { // 點擊位置不在數學答案按鈕上
      const stampId = getStampLabelAt(event.clientX, event.clientY); // 檢查點擊位置是否為集章標籤
      if (stampId) { // 確認玩家點選了集章標籤
        scene.movePlayerToStamp(stampId); // 讓玩家前往該題目所在的集章地點
      } else { // 玩家點選一般島面或橋面
        scene.movePlayerAt(event.clientX, event.clientY); // 讓玩家前往點選的島面或橋面位置
      } // 結束集章標籤與場景地面點擊處理
    } // 結束集章標籤與場景地面點擊處理
  } // 結束場景點擊移動判斷
  isCameraDragging = false; // 停止攝影機拖曳狀態
  hasDraggedPointer = false; // 清除目前的攝影機拖曳判斷
  activePointerId = null; // 清除目前的滑鼠指標識別碼
  if (scene) { // 確認場景仍然存在
    scene.renderer.domElement.style.cursor = 'grab'; // 恢復可拖曳的游標樣式
  } // 結束場景初始化檢查
} // 結束滑鼠放開處理
function windowResized() { // 視窗尺寸改變時同步調整畫面
  width = p.windowWidth; // 更新 p5.js 實例畫布寬度
  height = p.windowHeight; // 更新 p5.js 實例畫布高度
  resizeCanvas(p.windowWidth, p.windowHeight); // 更新 p5.js 覆蓋畫布尺寸
  if (scene) { // 確認場景已建立
    scene.resize(p.windowWidth, p.windowHeight); // 更新 Three.js 畫布與攝影機比例
  } // 結束場景初始化檢查
} // 結束視窗尺寸處理
p.setup = setup; // 將場景初始化掛接至 p5.js 實例生命週期
p.draw = draw; // 將動畫主迴圈掛接至 p5.js 實例生命週期
p.windowResized = windowResized; // 將畫面縮放處理掛接至 p5.js 實例生命週期
p.keyPressed = handleKeyPressed; // 將方向鍵按下處理掛接至 p5.js 實例
p.keyReleased = handleKeyReleased; // 將方向鍵放開處理掛接至 p5.js 實例
}; // 結束 p5.js 實例草圖定義
new p5(sketch); // 以 p5.js 實例模式啟動主迴圈