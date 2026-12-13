class FloatingParkScene { // 建立可縮放並含動畫角色的浮島公園場景
  constructor(container) { // 初始化場景、攝影機、光線與物件
    this.scene = new THREE.Scene(); // 建立 Three.js 場景容器
    this.scene.background = new THREE.Color(0x75c9e8); // 設定色彩鮮明的藍青色天空背景
    this.scene.fog = new THREE.Fog(0x75c9e8, 65, 130); // 以天空藍霧氣融合遠方背景
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 180); // 建立透視攝影機
    this.viewSize = 25; // 設定滾輪控制的初始視野距離
    this.orbitYaw = Math.atan2(0.56, 0.92); // 設定攝影機初始水平環繞角度
    this.pitchDegrees = THREE.MathUtils.radToDeg(Math.atan2(0.72, Math.hypot(0.56, 0.92))); // 設定攝影機初始俯視角度
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); // 建立抗鋸齒 WebGL 繪圖器
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75)); // 限制像素比例以平衡效能
    this.renderer.setSize(window.innerWidth, window.innerHeight); // 將繪圖器調整至視窗大小
    this.renderer.shadowMap.enabled = true; // 啟用物件陰影
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 使用柔和的過濾陰影
    this.renderer.outputEncoding = THREE.sRGBEncoding; // 以標準 sRGB 色彩空間輸出
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; // 讓明暗過渡自然柔和
    this.renderer.toneMappingExposure = 0.72; // 降低曝光以呈現更飽和清晰的材質色彩
    this.renderer.domElement.style.position = 'fixed'; // 將 3D 畫布固定在視窗底層
    this.renderer.domElement.style.inset = '0'; // 讓 3D 畫布貼齊視窗四側
    this.renderer.domElement.style.zIndex = '0'; // 將 3D 畫布放在互動畫布下方
    this.renderer.domElement.style.cursor = 'grab'; // 顯示滑鼠可按住拖曳旋轉攝影機
    container.appendChild(this.renderer.domElement); // 將 3D 畫布加入網頁
    this.clock = 0; // 記錄角色動畫經過的時間
    this.animatedPeople = []; // 儲存需要逐影格更新的路人
    this.animatedBikes = []; // 儲存需要逐影格轉動的腳踏車車輪
    this.walkableSurfaces = []; // 儲存可供滑鼠點選移動的島面與橋面
    this.obstacles = []; // 儲存樹木、長椅與路燈的地面碰撞範圍
    this.raycaster = new THREE.Raycaster(); // 建立將螢幕點擊投射至三維場景的射線
    this.pointer = new THREE.Vector2(); // 儲存滑鼠點擊在畫面上的標準化座標
    this.addLighting(); // 加入環境光與投射陰影的日光
    this.addWater(); // 建立承載浮島的淡藍水面
    this.addPlatforms(); // 建立三座方形平台與黃色連接橋
    this.addStampMarkers(); // 在三座島上建立五個集章地點
    this.addTreesAndFurniture(); // 在各平台放置樹木、長椅與路燈
    this.addPeople(); // 建立平台步行路人與跨島騎士
    this.createPlayer({ shirtColor: 0x1d7de2, hairColor: 0x402a21, skinColor: 0xf0bd8e, pantsColor: 0x354c68, wearHat: true, hatColor: 0xffc400, carryBackpack: true, backpackColor: 0x2864b4, hasPet: false, petColor: 0xc48145 }); // 建立預設外觀的玩家角色
    this.selectedStampId = null; // 儲存玩家目前選取的集章地點
    this.activeQuestionId = null; // 儲存目前等待玩家作答的數學題目編號
    this.cameraFocus = new THREE.Vector3(0, 0.4, 0); // 設定攝影機平滑跟隨的初始注視點
    this.cameraFollowEnabled = false; // 保留初始全景直到玩家開始移動
    this.updateCamera(); // 設定右上方斜俯視的攝影機位置
  } // 結束場景初始化
  material(color, roughness) { // 建立指定色彩與粗糙度的標準材質
    return new THREE.MeshStandardMaterial({ color: color, roughness: roughness === undefined ? 0.86 : roughness }); // 回傳柔和的標準材質
  } // 結束材質建立函式
  addBox(parent, width, height, depth, color, x, y, z, castShadow) { // 建立並放置方塊網格
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), this.material(color)); // 建立方塊與表面材質
    mesh.position.set(x, y, z); // 設定方塊的世界座標
    mesh.castShadow = castShadow !== false; // 預設讓方塊投射陰影
    mesh.receiveShadow = true; // 讓方塊表面接收陰影
    parent.add(mesh); // 將方塊加入指定群組或場景
    return mesh; // 回傳方塊以便調整方向或動畫
  } // 結束方塊建立函式
  addCylinder(parent, radiusTop, radiusBottom, height, color, x, y, z, sides) { // 建立低多邊形圓柱
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides || 8), this.material(color)); // 建立多邊形圓柱與材質
    mesh.position.set(x, y, z); // 設定圓柱的世界座標
    mesh.castShadow = true; // 讓圓柱投射陰影
    mesh.receiveShadow = true; // 讓圓柱表面接收陰影
    parent.add(mesh); // 將圓柱加入指定群組或場景
    return mesh; // 回傳圓柱以供後續使用
  } // 結束圓柱建立函式
  addLighting() { // 設定明亮的日光與柔和的補光
    const hemisphere = new THREE.HemisphereLight(0xd8f3ff, 0x587344, 0.62); // 加入保留色彩的天空與地面反射光
    this.scene.add(hemisphere); // 將環境光加入場景
    const sunlight = new THREE.DirectionalLight(0xffe6a8, 0.95); // 建立不會洗淡色彩的溫暖日光
    sunlight.position.set(-16, 28, 20); // 將光源放在場景左上方
    sunlight.castShadow = true; // 開啟日光投射陰影
    sunlight.shadow.mapSize.set(2048, 2048); // 提高陰影貼圖的清晰度
    sunlight.shadow.camera.left = -34; // 設定陰影攝影機左側範圍
    sunlight.shadow.camera.right = 34; // 設定陰影攝影機右側範圍
    sunlight.shadow.camera.top = 30; // 設定陰影攝影機上側範圍
    sunlight.shadow.camera.bottom = -30; // 設定陰影攝影機下側範圍
    sunlight.shadow.camera.near = 1; // 設定陰影攝影機近裁切面
    sunlight.shadow.camera.far = 75; // 設定陰影攝影機遠裁切面
    sunlight.shadow.bias = -0.00035; // 減少物件表面的陰影斑紋
    sunlight.shadow.radius = 5; // 加大陰影的柔化半徑
    this.scene.add(sunlight); // 將日光加入場景
  } // 結束光源設定
  addWater() { // 建立寬廣而平靜的淡藍水面
    const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), this.material(0x24b8d5, 0.32)); // 建立延伸至視野邊緣的飽和藍青色水面
    water.rotation.x = -Math.PI / 2; // 將平面轉為水平水面
    water.position.y = -0.72; // 將水面置於浮島底部
    water.receiveShadow = true; // 讓水面承接浮島陰影
    this.scene.add(water); // 將水面加入場景
    const seabed = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), this.material(0x50bdca, 0.95)); // 建立延伸至遠方的青綠色背景地面
    seabed.rotation.x = -Math.PI / 2; // 將背景地面轉為水平
    seabed.position.y = -0.78; // 將背景地面置於水面稍下方
    this.scene.add(seabed); // 將背景地面加入場景
  } // 結束水面建立
  addPlatform(centerX, centerZ, islandIndex) { // 建立一座帶有斜紋側面的方形平台
    const platform = new THREE.Group(); // 建立平台物件群組
    platform.position.set(centerX, 0, centerZ); // 將平台移動至三角形頂點位置
    platform.userData.islandIndex = islandIndex; // 記錄平台索引供點擊移動路徑使用
    this.scene.add(platform); // 將平台群組加入場景
    this.addBox(platform, 9, 0.8, 8, 0x70472d, 0, 0, 0, true); // 建立色彩鮮明的深棕色平台底座
    this.addBox(platform, 8.9, 0.12, 7.9, 0x34a843, 0, 0.45, 0, false); // 鋪設飽和翠綠色平台草地
    const grassSurface = this.addBox(platform, 8.9, 0.04, 7.9, 0x57c74b, 0, 0.535, 0, false); // 在草地表面增加明亮的鮮綠薄層
    grassSurface.userData.walkable = { type: 'island', islandIndex: islandIndex }; // 標記草地為可點選的行走區域
    this.walkableSurfaces.push(grassSurface); // 將草地加入滑鼠點擊檢測清單
    const pathSurface = this.addBox(platform, 8.72, 0.035, 1.25, 0xf0bd36, 0, 0.56, 0, false); // 鋪設醒目的金黃色散步步道
    pathSurface.userData.walkable = { type: 'island', islandIndex: islandIndex }; // 標記島上步道所屬的平台
    this.walkableSurfaces.push(pathSurface); // 將島上步道加入滑鼠點擊檢測清單
    this.addBox(platform, 8.9, 0.62, 0.08, 0x202323, 0, 0, -4.04, false); // 為平台前側設置深黑色警示條紋底板
    for (let x = -4.15; x <= 4.15; x += 0.42) { // 沿平台前緣排列黃色警示斜條
      const stripe = this.addBox(platform, 0.24, 0.88, 0.1, 0xffc400, x, 0, -4.09, false); // 建立高辨識度的亮黃色斜紋
      stripe.rotation.z = 0.48; // 將黃色斜紋傾斜成警示圖樣
    } // 結束警示斜條排列
    this.addBox(platform, 8.9, 0.62, 0.08, 0x202323, 0, 0, 4.04, false); // 為平台近側面設置深黑色警示條紋底板
    for (let x = -4.15; x <= 4.15; x += 0.42) { // 沿平台近側前緣排列黃色警示斜條
      const stripe = this.addBox(platform, 0.24, 0.88, 0.1, 0xffc400, x, 0, 4.09, false); // 建立近側面亮黃色斜紋
      stripe.rotation.z = 0.48; // 將近側面斜紋傾斜成警示圖樣
    } // 結束近側面警示斜條排列
    this.addBox(platform, 0.08, 0.62, 7.9, 0x202323, -4.54, 0, 0, false); // 為左側面增加深黑色警示底板
    for (let z = -3.55; z <= 3.55; z += 0.42) { // 沿平台左側排列警示斜條
      const stripe = this.addBox(platform, 0.1, 0.88, 0.24, 0xffc400, -4.59, 0, z, false); // 建立平台左側亮黃色斜紋
      stripe.rotation.x = -0.48; // 將側面斜紋傾斜成警示圖樣
    } // 結束平台側面斜條排列
    this.addBox(platform, 0.08, 0.62, 7.9, 0x202323, 4.54, 0, 0, false); // 為平台近側面增加深黑色警示底板
    for (let z = -3.55; z <= 3.55; z += 0.42) { // 沿平台近側面排列黃色警示斜條
      const stripe = this.addBox(platform, 0.1, 0.88, 0.24, 0xffc400, 4.59, 0, z, false); // 建立右側亮黃色斜紋
      stripe.rotation.x = -0.48; // 將近側斜紋傾斜成警示圖樣
    } // 結束近側面警示斜條排列
    return platform; // 回傳平台群組以便放置場景物件
  } // 結束平台建立函式
  addBridge(start, end, startIndex, endIndex) { // 在兩座島嶼之間建立方向正確的有欄杆連接橋
    const dx = end.x - start.x; // 計算兩座島嶼的水平距離向量
    const dz = end.z - start.z; // 計算兩座島嶼的前後距離向量
    const distance = Math.sqrt(dx * dx + dz * dz); // 計算兩座島嶼中心的直線距離
    const directionX = dx / distance; // 計算橋樑沿水平軸的單位方向
    const directionZ = dz / distance; // 計算橋樑沿前後軸的單位方向
    const edgeDistance = Math.min(4.5 / Math.max(Math.abs(directionX), 0.0001), 4 / Math.max(Math.abs(directionZ), 0.0001)); // 計算橋樑與方形島邊的交會距離
    const length = distance - edgeDistance * 2 + 0.8; // 讓橋面兩端各深入島面零點四單位
    const bridge = new THREE.Group(); // 建立橋面與欄杆群組
    bridge.position.set((start.x + end.x) / 2, 0, (start.z + end.z) / 2); // 將橋放在兩座島嶼的中央位置
    bridge.rotation.y = -Math.atan2(dz, dx); // 將橋面旋轉至兩座島嶼的連線方向
    bridge.userData.connection = { startIndex: startIndex, endIndex: endIndex }; // 記錄橋梁連接的兩座島嶼
    this.scene.add(bridge); // 將橋群組加入場景
    this.addBox(bridge, length, 0.14, 3.6, 0x985525, 0, 0.47, 0, true); // 建立醒目的暖棕色連接橋面
    const bridgeSurface = this.addBox(bridge, length, 0.04, 3.35, 0xf4bd32, 0, 0.56, 0, false); // 鋪設明亮金黃色橋面步道
    bridgeSurface.userData.walkable = { type: 'bridge', startIndex: startIndex, endIndex: endIndex }; // 標記橋面為兩島之間的可行走區域
    this.walkableSurfaces.push(bridgeSurface); // 將橋面加入滑鼠點擊檢測清單
    for (const side of [-1, 1]) { // 在橋的兩側分別安裝黃色欄杆
      const railZ = side * 1.75; // 計算橋樑兩側黃色欄杆的位置
      this.addBox(bridge, length, 0.12, 0.12, 0xffc400, 0, 1.5, railZ, true); // 加上高辨識度的亮黃色上層扶手
      this.addBox(bridge, length, 0.09, 0.1, 0xe9a900, 0, 1.03, railZ, true); // 加上對比明顯的深黃色下層橫桿
      for (let x = -length / 2 + 0.15; x < length / 2; x += 0.7) { // 沿橋邊固定黃色欄杆立柱
        this.addBox(bridge, 0.12, 0.62, 0.12, 0xffc400, x, 1.25, railZ, true); // 建立醒目的亮黃色欄杆立柱
      } // 結束欄杆立柱排列
    } // 結束橋梁兩側欄杆
  } // 結束橋梁建立函式
  addPlatforms() { // 將三座獨立島嶼排列成三角形頂點
    this.platformCenters = [{ x: -10, z: -6 }, { x: 10, z: -6 }, { x: 0, z: 11 }]; // 將三座島分別放在三角形的左、右與前方頂點
    this.platforms = this.platformCenters.map((center, index) => this.addPlatform(center.x, center.z, index)); // 在三角形頂點建立彼此分開的方形島嶼
    for (let index = 0; index < this.platformCenters.length; index += 1) { // 依序連接三角形的三條邊
      const nextIndex = (index + 1) % this.platformCenters.length; // 取得三角形邊的下一座島嶼索引
      this.addBridge(this.platformCenters[index], this.platformCenters[nextIndex], index, nextIndex); // 以獨立橋梁連接相鄰島嶼
    } // 結束相鄰島嶼連接
  } // 結束平台與橋梁配置
  addStampMarkers() { // 建立可供玩家前往並收集的五個集章地點
    this.stamps = [ // 設定五個地點、數學題目、四個選項與正確答案索引
      { id: 1, name: '樹蔭步道', description: '沿著樹蔭步道散步，感受島上綠意與微風。', question: '8 + 7 = ?', options: ['13', '15', '16', '14'], correctOption: 1, islandIndex: 0, x: -6.8, z: -9.2, radius: 1.05, collected: false, answerFeedback: null }, // 在左側島嶼安排加法選擇題
      { id: 2, name: '彩葉花園', description: '欣賞綠、紫、粉與黃色彩葉交織的繽紛花園。', question: '6 × 4 = ?', options: ['20', '24', '28', '18'], correctOption: 1, islandIndex: 2, x: 3.2, z: 9, radius: 1.05, collected: false, answerFeedback: null }, // 在前方島嶼安排乘法選擇題
      { id: 3, name: '湖畔長椅', description: '坐在長椅旁，欣賞浮島與水面相映的景色。', question: '35 − 18 = ?', options: ['15', '16', '17', '18'], correctOption: 2, islandIndex: 1, x: 6.5, z: -9.2, radius: 1.05, collected: false, answerFeedback: null }, // 在右側島嶼安排減法選擇題
      { id: 4, name: '黃金橋口', description: '從黃色欄杆橋旁眺望連接三座島嶼的路線。', question: '48 ÷ 6 = ?', options: ['6', '7', '8', '9'], correctOption: 2, islandIndex: 1, x: 13.5, z: -3.2, radius: 1.05, collected: false, answerFeedback: null }, // 在右側島嶼安排除法選擇題
      { id: 5, name: '觀景平台', description: '站在觀景平台，眺望三座浮島的三角形景觀。', question: '9 + 6 × 2 = ?', options: ['30', '21', '24', '18'], correctOption: 1, islandIndex: 2, x: -3.2, z: 13.5, radius: 1.05, collected: false, answerFeedback: null } // 在前方島嶼安排四則運算順序選擇題
    ]; // 完成五個地點資料設定
    for (const stamp of this.stamps) { // 逐一為每個地點建立地面圓圈
      const circleMaterial = new THREE.MeshBasicMaterial({ color: 0xff8500, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }); // 建立醒目的半透明橘色圓面材質
      const circle = new THREE.Mesh(new THREE.CircleGeometry(stamp.radius, 40), circleMaterial); // 建立集章範圍的橘色地面圓圈
      circle.visible = false; // 答對之前隱藏圓面以保留空心橘色圓圈
      circle.rotation.x = -Math.PI / 2; // 將圓面轉為水平地面標記
      circle.position.set(stamp.x, 0.582, stamp.z); // 將橘色圓面放在島嶼草地表面
      circle.renderOrder = 2; // 讓橘色標記繪製在草地與步道上方
      this.scene.add(circle); // 將橘色地面圓圈加入場景
      const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0xf46b00, side: THREE.DoubleSide, depthWrite: false }); // 建立明亮橘色圓圈外框材質
      const outline = new THREE.Mesh(new THREE.RingGeometry(stamp.radius * 0.88, stamp.radius, 40), outlineMaterial); // 建立清楚可辨識的橘色圓圈外框
      outline.rotation.x = -Math.PI / 2; // 將圓圈外框轉為水平
      outline.position.set(stamp.x, 0.586, stamp.z); // 將外框貼合橘色圓面
      outline.renderOrder = 3; // 讓圓圈外框顯示在半透明圓面上方
      this.scene.add(outline); // 將橘色圓圈外框加入場景
      stamp.circle = circle; // 保存地面圓圈以便蓋章後更換顏色
      stamp.outline = outline; // 保存圓圈外框以便蓋章後更換顏色
    } // 結束五個地點圓圈建立
  } // 結束集章地點建立
  addTree(parent, x, z, palette) { // 用圓柱樹幹與五顆多面球體建立低多邊形樹
    const tree = new THREE.Group(); // 建立樹木群組
    tree.position.set(x, 0.57, z); // 將樹木放置於平台草地上
    parent.add(tree); // 將樹木加入所屬平台
    this.obstacles.push({ x: parent.position.x + x, z: parent.position.z + z, radius: 0.78 }); // 將樹木樹幹與樹冠加入行走碰撞範圍
    this.addCylinder(tree, 0.16, 0.24, 1.35, 0x936542, 0, 0.68, 0, 7); // 建立棕色低多邊形圓柱樹幹
    const clusters = [[0, 1.63, 0, 0.65], [-0.38, 1.92, 0.04, 0.48], [0.38, 1.94, -0.05, 0.52], [-0.15, 2.32, 0.02, 0.48], [0.19, 2.64, -0.03, 0.39]]; // 設定五顆樹冠球的座標與大小
    for (let index = 0; index < clusters.length; index += 1) { // 逐一建立五顆大小不同的樹冠球
      const cluster = clusters[index]; // 讀取目前樹冠球的位置和半徑
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(cluster[3], 0), this.material(palette[index % palette.length])); // 建立低多邊形多面樹冠
      leaf.position.set(cluster[0], cluster[1], cluster[2]); // 將樹冠球放至指定位置
      leaf.castShadow = true; // 讓樹冠球投射柔和陰影
      leaf.receiveShadow = true; // 讓樹冠球接收陰影
      tree.add(leaf); // 將樹冠球加入樹木
    } // 結束五顆樹冠球的建立
  } // 結束樹木建立函式
  addBench(parent, x, z) { // 用方塊與圓柱支架拼成一張長椅
    const bench = new THREE.Group(); // 建立長椅群組
    bench.position.set(x, 0.61, z); // 將長椅放在平台步道旁
    parent.add(bench); // 將長椅加入指定平台
    this.obstacles.push({ x: parent.position.x + x, z: parent.position.z + z, radius: 0.82 }); // 將長椅加入行走碰撞範圍
    this.addBox(bench, 1.55, 0.14, 0.48, 0xb87d48, 0, 0.45, 0, true); // 建立木製長椅座板
    this.addBox(bench, 1.55, 0.14, 0.14, 0xc78b50, 0, 0.91, -0.17, true); // 建立稍微傾斜的木製椅背
    for (const side of [-1, 1]) { // 在長椅兩端放置金屬支架
      this.addCylinder(bench, 0.055, 0.065, 0.48, 0x555d5c, side * 0.54, 0.2, 0, 8); // 建立圓柱形長椅腳架
      this.addCylinder(bench, 0.05, 0.05, 0.65, 0x555d5c, side * 0.54, 0.66, -0.17, 8); // 建立圓柱形椅背支架
    } // 結束長椅支架建立
  } // 結束長椅建立函式
  addLamp(parent, x, z) { // 用方塊與圓柱拼成造型簡潔的路燈
    const lamp = new THREE.Group(); // 建立路燈群組
    lamp.position.set(x, 0.58, z); // 將路燈放置於平台步道邊
    parent.add(lamp); // 將路燈加入指定平台
    this.obstacles.push({ x: parent.position.x + x, z: parent.position.z + z, radius: 0.34 }); // 將路燈燈柱加入行走碰撞範圍
    this.addCylinder(lamp, 0.045, 0.07, 2.65, 0x536263, 0, 1.32, 0, 8); // 建立纖細的灰色圓柱燈柱
    this.addBox(lamp, 0.52, 0.13, 0.4, 0x566463, 0.19, 2.61, 0, true); // 建立簡潔的燈具外殼
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.045, 0.29), new THREE.MeshStandardMaterial({ color: 0xffe6a1, emissive: 0xffd271, emissiveIntensity: 0.32 })); // 建立發出暖光的燈罩
    glow.position.set(0.2, 2.53, 0); // 將燈罩放在路燈外殼底部
    lamp.add(glow); // 將燈罩加入路燈
  } // 結束路燈建立函式
  addTreesAndFurniture() { // 在三座平台安排不同顏色的樹木與休憩設施
    const green = [0x176b36, 0x25843a, 0x34a63f, 0x55b83c, 0x26804b]; // 設定深淺分明的飽和綠色樹冠
    const blossom = [0x7541b6, 0xe54493, 0xffc928, 0x2d9c52, 0xf05a9c]; // 設定鮮明紫色、桃紅與亮黃色花樹
    this.addTree(this.platforms[0], -2.9, -1.8, green); // 在左側平台種植綠色低多邊形樹
    this.addTree(this.platforms[0], 3.1, 2.1, blossom); // 在左側平台種植繽紛花樹
    this.addTree(this.platforms[1], -3.2, 1.95, blossom); // 在中央平台種植繽紛花樹
    this.addTree(this.platforms[1], 3.05, -2.05, green); // 在中央平台種植綠色低多邊形樹
    this.addTree(this.platforms[2], -3.15, -1.95, green); // 在右側平台種植綠色低多邊形樹
    this.addTree(this.platforms[2], 3.1, 2.0, blossom); // 在右側平台種植繽紛花樹
    this.addBench(this.platforms[0], 1.35, 1.65); // 在左側平台設置木製長椅
    this.addBench(this.platforms[1], -1.7, -1.75); // 在中央平台設置木製長椅
    this.addBench(this.platforms[2], 1.6, 1.7); // 在右側平台設置木製長椅
    this.addLamp(this.platforms[0], -0.1, -3.0); // 在左側平台步道旁設置路燈
    this.addLamp(this.platforms[1], 1.1, 3.0); // 在中央平台步道旁設置路燈
    this.addLamp(this.platforms[2], -0.6, -3.0); // 在右側平台步道旁設置路燈
  } // 結束平台景觀配置
  addCapsule(parent, radius, straightLength, color, x, y, z) { // 使用圓柱與球端拼出膠囊形狀
    const capsule = new THREE.Group(); // 建立膠囊的組合群組
    capsule.position.set(x, y, z); // 設定膠囊在父群組中的位置
    const shaft = this.addCylinder(capsule, radius, radius, straightLength, color, 0, 0, 0, 8); // 建立膠囊中央的圓柱段
    shaft.castShadow = true; // 讓膠囊圓柱段投射陰影
    for (const end of [-1, 1]) { // 在膠囊的上下兩端各安裝球面
      const cap = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), this.material(color)); // 建立膠囊圓弧端點
      cap.position.y = end * straightLength / 2; // 將圓弧端點放在圓柱兩端
      cap.castShadow = true; // 讓膠囊圓弧端點投射陰影
      cap.receiveShadow = true; // 讓膠囊圓弧端點接收陰影
      capsule.add(cap); // 將圓弧端點加入膠囊
    } // 結束膠囊圓弧端點建立
    parent.add(capsule); // 將膠囊加入指定人物群組
    return capsule; // 回傳完整膠囊群組
  } // 結束膠囊形狀建立函式
  addLimb(person, x, y, z, color, length, radius) { // 建立可前後擺動的關節式膠囊手腳
    const pivot = new THREE.Group(); // 建立手腳根部的活動關節群組
    pivot.position.set(x, y, z); // 設定手腳關節與軀幹連接的位置
    person.add(pivot); // 將關節群組加入人物
    this.addCapsule(pivot, radius, length - radius * 2, color, 0, -length / 2, 0); // 將膠囊手腳懸掛在關節下方
    return pivot; // 回傳關節群組以供步行動畫控制
  } // 結束關節式手腳建立函式
  addHead(parent, options, centerY) { // 建立球形頭部並依設定加上頭髮、帽子與臉部
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), this.material(options.skinColor || 0xf0bd8e)); // 建立直徑零點四四單位的球形頭部
    head.position.set(0, centerY, 0); // 將球形頭部放在膠囊軀幹上方
    head.castShadow = true; // 讓球形頭部投射陰影
    head.receiveShadow = true; // 讓球形頭部接收陰影
    parent.add(head); // 將球形頭部加入人物
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.material(options.hairColor || 0x493326)); // 建立指定髮色的半球形髮頂
    hair.position.set(0, centerY, 0); // 將髮頂放置在球形頭部上半部
    hair.castShadow = true; // 讓髮頂投射陰影
    parent.add(hair); // 將髮頂加入人物
    for (const side of [-1, 1]) { // 在臉部左右兩側建立眼睛
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), this.material(0x29231f)); // 建立深色小球眼睛
      eye.position.set(side * 0.075, centerY - 0.015, 0.205); // 將眼睛放在頭部前側
      parent.add(eye); // 將眼睛加入人物
    } // 結束眼睛建立
    if (options.wearHat) { // 依人物設定決定是否配戴帽子
      const brim = this.addCylinder(parent, 0.28, 0.28, 0.055, options.hatColor || 0xffc400, 0, centerY + 0.22, 0, 10); // 建立醒目的帽沿
      brim.castShadow = true; // 讓帽沿投射陰影
      this.addCylinder(parent, 0.19, 0.23, 0.17, options.hatColor || 0xffc400, 0, centerY + 0.31, 0, 9); // 建立帽子頂部
    } // 結束帽子設定
  } // 結束球形頭部建立函式
  createPet(person, color) { // 建立與人物一起移動的小型膠囊身體寵物
    const pet = new THREE.Group(); // 建立寵物整體群組
    pet.position.set(0.62, 0.04, 0); // 將寵物放在人物身旁的地面
    person.add(pet); // 將寵物附加至人物以便同行
    this.addCapsule(pet, 0.11, 0.18, color, 0, 0.34, 0).rotation.z = Math.PI / 2; // 建立橫向膠囊形寵物身體
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.material(color)); // 建立寵物的球形頭部
    head.position.set(0.2, 0.42, 0.02); // 將寵物頭部放在身體前端
    head.castShadow = true; // 讓寵物頭部投射陰影
    pet.add(head); // 將寵物頭部加入群組
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), this.material(0x75472e)); // 建立寵物的深色耳朵
    ear.position.set(0.17, 0.53, -0.08); // 將耳朵放在寵物頭部上方
    pet.add(ear); // 將耳朵加入寵物
    const legs = []; // 儲存寵物可擺動的四條腿
    for (const side of [-1, 1]) { // 在寵物身體左右安裝腿部
      for (const end of [-1, 1]) { // 在寵物身體前後安裝腿部
        legs.push(this.addLimb(pet, end * 0.14, 0.2, side * 0.075, color, 0.2, 0.04)); // 建立一條膠囊形關節腿
      } // 結束寵物前後腿安裝
    } // 結束寵物左右腿安裝
    pet.userData.legs = legs; // 儲存寵物腿部以供步行動畫更新
    return pet; // 回傳寵物群組
  } // 結束寵物建立函式
  createPerson(options) { // 依照個人外觀設定建立低多邊形路人
    const person = new THREE.Group(); // 建立路人整體群組
    person.userData.appearance = Object.assign({}, options); // 保存上衣、髮色、帽子、背包與寵物外觀設定
    this.addCapsule(person, 0.22, 0.22, options.shirtColor, 0, 1.17, 0); // 建立總高度零點六六單位的膠囊形上衣軀幹
    this.addHead(person, options, 1.71); // 建立球形頭部並套用髮色與帽子設定
    if (options.carryBackpack) { // 依人物設定決定是否背著背包
      this.addBox(person, 0.32, 0.39, 0.16, options.backpackColor || 0x73432a, 0, 1.16, -0.27, true); // 在人物背後加上可自訂顏色的背包
    } // 結束背包設定
    const armLeft = this.addLimb(person, -0.27, 1.39, 0, options.shirtColor, 0.55, 0.07); // 建立可擺動的左膠囊手臂
    const armRight = this.addLimb(person, 0.27, 1.39, 0, options.shirtColor, 0.55, 0.07); // 建立可擺動的右膠囊手臂
    const legLeft = this.addLimb(person, -0.12, 0.83, 0, options.pantsColor || 0x354c68, 0.78, 0.085); // 建立可擺動的左膠囊腿
    const legRight = this.addLimb(person, 0.12, 0.83, 0, options.pantsColor || 0x354c68, 0.78, 0.085); // 建立可擺動的右膠囊腿
    person.userData.limbs = [armLeft, armRight, legLeft, legRight]; // 儲存手腳關節群組以供動畫更新
    if (options.hasPet) { // 依人物設定決定是否攜帶寵物同行
      person.userData.pet = this.createPet(person, options.petColor || 0xc48145); // 建立跟隨人物並可擺動腿部的寵物
    } // 結束寵物設定
    return person; // 回傳完整人物群組
  } // 結束人物建立函式
  addWalker(walkerIndex, options, reverse) { // 建立沿三角形橋樑路線環島步行的路人
    const walker = this.createPerson(options); // 依照外觀與配件設定建立步行者
    this.scene.add(walker); // 將步行者加入全域場景以便跨越不同平台
    this.animatedPeople.push({ group: walker, route: this.platformCenters, speed: 2.1 + walkerIndex * 0.12, offset: walkerIndex / 3, reverse: reverse }); // 設定三島環狀路線、角色間距與行走方向
  } // 結束平台步行者建立
  createNameLabel(name) { // 建立顯示玩家暱稱的面向攝影機標籤
    const canvas = document.createElement('canvas'); // 建立繪製暱稱文字的離螢幕畫布
    canvas.width = 256; // 設定暱稱畫布寬度
    canvas.height = 64; // 設定暱稱畫布高度
    const context = canvas.getContext('2d'); // 取得暱稱畫布的二維繪圖環境
    context.fillStyle = 'rgba(24, 52, 68, 0.88)'; // 設定深藍色暱稱底色
    context.fillRect(0, 0, canvas.width, canvas.height); // 繪製暱稱文字底板
    context.fillStyle = '#ffffff'; // 設定高對比白色暱稱文字
    context.font = 'bold 30px sans-serif'; // 設定清楚易讀的暱稱字型
    context.textAlign = 'center'; // 將暱稱文字水平置中
    context.textBaseline = 'middle'; // 將暱稱文字垂直置中
    context.fillText(name, canvas.width / 2, canvas.height / 2, canvas.width - 16); // 將暱稱繪製至畫布中央
    const texture = new THREE.CanvasTexture(canvas); // 將暱稱畫布轉成 Three.js 貼圖
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })); // 建立不受遮擋的文字精靈
    label.position.set(0, 2.57, 0); // 將暱稱標籤放在玩家頭頂上方
    label.scale.set(1.75, 0.44, 1); // 設定暱稱標籤的顯示大小
    label.renderOrder = 10; // 讓暱稱標籤優先繪製
    label.userData.canvas = canvas; // 保存畫布以便更新暱稱文字
    return label; // 回傳暱稱文字標籤
  } // 結束暱稱標籤建立
  setPlayerName(name) { // 更新玩家暱稱與頭頂文字標籤
    const normalizedName = name.trim().slice(0, 14) || '玩家'; // 移除空白並限制暱稱長度
    const label = this.player.nameLabel; // 取得玩家頭頂上的暱稱標籤
    const canvas = label.userData.canvas; // 取得暱稱文字繪製畫布
    const context = canvas.getContext('2d'); // 取得暱稱畫布的二維繪圖環境
    context.clearRect(0, 0, canvas.width, canvas.height); // 清除先前的暱稱文字
    context.fillStyle = 'rgba(24, 52, 68, 0.88)'; // 設定深藍色暱稱底色
    context.fillRect(0, 0, canvas.width, canvas.height); // 重繪暱稱文字底板
    context.fillStyle = '#ffffff'; // 設定高對比白色暱稱文字
    context.font = 'bold 30px sans-serif'; // 設定清楚易讀的暱稱字型
    context.textAlign = 'center'; // 將暱稱文字水平置中
    context.textBaseline = 'middle'; // 將暱稱文字垂直置中
    context.fillText(normalizedName, canvas.width / 2, canvas.height / 2, canvas.width - 16); // 將最新暱稱繪製至畫布中央
    label.material.map.needsUpdate = true; // 更新 Three.js 暱稱貼圖
    this.player.name = normalizedName; // 儲存玩家目前使用的暱稱
  } // 結束玩家暱稱更新
  createPlayer(options) { // 建立可以自訂外觀並由滑鼠控制的玩家角色
    const playerGroup = this.createPerson(options); // 依照外觀設定建立玩家模型
    playerGroup.userData.isPlayer = true; // 標記此人物為玩家角色
    playerGroup.position.set(this.platformCenters[0].x, 0.515, this.platformCenters[0].z); // 將玩家放在第一座島的中央
    const nameLabel = this.createNameLabel('小島玩家'); // 建立預設玩家暱稱標籤
    playerGroup.add(nameLabel); // 將暱稱標籤附加在玩家頭頂
    this.scene.add(playerGroup); // 將玩家角色加入三維場景
    this.player = { group: playerGroup, options: Object.assign({}, options), name: '小島玩家', nameLabel: nameLabel, currentIsland: 0, targetIsland: 0, path: [], pathIndex: 0, speed: 3.2, collisionRadius: 0.3, manualMoving: false }; // 儲存玩家外觀、位置與移動狀態
  } // 結束玩家角色建立
  configurePlayer(name, options) { // 套用玩家暱稱與完整外觀設定
    const previousGroup = this.player.group; // 暫存目前玩家模型
    const playerGroup = this.createPerson(options); // 依新外觀重新建立玩家模型
    playerGroup.userData.isPlayer = true; // 標記新模型為玩家角色
    playerGroup.position.copy(previousGroup.position); // 保留玩家目前所在位置
    playerGroup.rotation.copy(previousGroup.rotation); // 保留玩家目前面向
    this.scene.remove(previousGroup); // 從場景移除舊的玩家模型
    playerGroup.add(this.player.nameLabel); // 將暱稱標籤移至新玩家模型
    this.scene.add(playerGroup); // 將更新外觀的玩家模型加入場景
    this.player.group = playerGroup; // 更新玩家模型參照
    this.player.options = Object.assign({}, options); // 保存目前套用的玩家外觀
    this.setPlayerName(name); // 更新玩家暱稱文字
  } // 結束玩家設定套用
  movePlayerAt(clientX, clientY) { // 將螢幕點擊轉為島面或橋面的玩家移動目的地
    const bounds = this.renderer.domElement.getBoundingClientRect(); // 取得三維畫布在瀏覽器中的範圍
    this.pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1; // 將滑鼠水平位置轉成標準化座標
    this.pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1; // 將滑鼠垂直位置轉成標準化座標
    this.scene.updateMatrixWorld(true); // 更新場景世界座標供射線檢測使用
    this.raycaster.setFromCamera(this.pointer, this.camera); // 從攝影機向滑鼠點擊方向發射射線
    const intersections = this.raycaster.intersectObjects(this.walkableSurfaces, false); // 僅檢查島面與橋面等可行走區域
    if (intersections.length === 0) { // 確認點擊位置是否落在可走的島面或橋上
      return false; // 忽略水面或場景外的點擊
    } // 結束可行走區域檢查
    const hit = intersections[0]; // 取得距離攝影機最近的可行走表面交點
    const walkable = hit.object.userData.walkable; // 讀取點擊到的島嶼或橋梁資訊
    let destinationIsland = walkable.islandIndex; // 讀取島面所屬的平台索引
    if (walkable.type === 'bridge') { // 確認目的地是否位於兩島之間的橋面
      const start = this.platformCenters[walkable.startIndex]; // 取得橋樑起點島嶼位置
      const end = this.platformCenters[walkable.endIndex]; // 取得橋樑終點島嶼位置
      const startDistance = Math.hypot(hit.point.x - start.x, hit.point.z - start.z); // 計算點擊位置到橋樑起點島的距離
      const endDistance = Math.hypot(hit.point.x - end.x, hit.point.z - end.z); // 計算點擊位置到橋樑終點島的距離
      destinationIsland = startDistance <= endDistance ? walkable.startIndex : walkable.endIndex; // 將橋面目的地歸至最近的島嶼端點
    } // 結束橋面目的地判斷
    return this.setPlayerDestination({ x: hit.point.x, z: hit.point.z }, destinationIsland); // 使用共用路徑規劃前往點選的位置
  } // 結束玩家點擊移動規劃
  getWalkableHitAt(x, z) { // 以垂直射線檢查世界座標是否落在島面或橋面
    this.raycaster.set(new THREE.Vector3(x, 12, z), new THREE.Vector3(0, -1, 0)); // 從角色上方垂直向下投射射線
    const intersections = this.raycaster.intersectObjects(this.walkableSurfaces, false); // 僅檢查已標記的島面與橋面
    return intersections.length > 0 ? intersections[0] : null; // 回傳最近的可行走表面交點
  } // 結束地面射線檢查
  isPlayerPositionValid(x, z) { // 確認玩家腳下與身體周圍均位於可行走空間
    this.scene.updateMatrixWorld(true); // 更新場景座標供垂直射線檢測使用
    const radius = this.player.collisionRadius; // 取得玩家在地面上的碰撞半徑
    const footprint = [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]; // 設定角色中心與四周的地面取樣點
    for (const point of footprint) { // 逐一確認角色地面範圍是否完整落在島或橋面
      if (!this.getWalkableHitAt(x + point[0], z + point[1])) { // 確認取樣點是否離開平台或橋面
        return false; // 禁止角色踏入水面或場景外
      } // 結束行走表面檢查
    } // 結束地面範圍檢查
    return !this.obstacles.some((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < radius + obstacle.radius); // 阻止角色進入樹木或家具碰撞範圍
  } // 結束玩家位置有效性檢查
  updatePlayerIslandAt(x, z) { // 依玩家腳下表面更新目前所在島嶼
    const hit = this.getWalkableHitAt(x, z); // 取得玩家目前腳下的可行走表面
    if (!hit) { // 確認是否仍位於已標記的行走表面
      return; // 保留上一個有效島嶼資訊
    } // 結束表面交點檢查
    const walkable = hit.object.userData.walkable; // 取得目前表面的島嶼或橋梁資料
    if (walkable.type === 'island') { // 確認玩家目前位於島嶼平台
      this.player.currentIsland = walkable.islandIndex; // 更新玩家所在島嶼索引
    } else { // 玩家目前位於連接橋上
      const start = this.platformCenters[walkable.startIndex]; // 取得橋梁起點島嶼中心
      const end = this.platformCenters[walkable.endIndex]; // 取得橋梁終點島嶼中心
      const startDistance = Math.hypot(x - start.x, z - start.z); // 計算玩家到橋梁起點島嶼的距離
      const endDistance = Math.hypot(x - end.x, z - end.z); // 計算玩家到橋梁終點島嶼的距離
      this.player.currentIsland = startDistance <= endDistance ? walkable.startIndex : walkable.endIndex; // 以較近端點作為玩家目前島嶼
    } // 結束目前島嶼判定
    this.player.targetIsland = this.player.currentIsland; // 同步更新後續路徑規劃的起點島嶼
  } // 結束玩家島嶼狀態更新
  movePlayerByCameraAxes(horizontal, vertical, deltaSeconds) { // 將螢幕方向鍵轉換為斜視攝影機對應的地面移動
    if (horizontal === 0 && vertical === 0) { // 確認目前沒有按住方向鍵
      this.player.manualMoving = false; // 停止方向鍵步行動畫
      return false; // 無按鍵輸入時不移動角色
    } // 結束方向鍵輸入檢查
    const inputLength = Math.hypot(horizontal, vertical); // 計算按鍵輸入向量長度
    const rightX = Math.cos(this.orbitYaw); // 計算攝影機畫面右方的世界水平向量
    const rightZ = -Math.sin(this.orbitYaw); // 計算攝影機畫面右方的世界深度向量
    const forwardX = -Math.sin(this.orbitYaw); // 計算攝影機畫面上方的世界水平向量
    const forwardZ = -Math.cos(this.orbitYaw); // 計算攝影機畫面上方的世界深度向量
    const directionX = (rightX * horizontal + forwardX * vertical) / inputLength; // 將水平與垂直按鍵合成世界水平移動方向
    const directionZ = (rightZ * horizontal + forwardZ * vertical) / inputLength; // 將水平與垂直按鍵合成世界深度移動方向
    const distance = this.player.speed * Math.min(Math.max(deltaSeconds, 0), 0.05); // 依角色速度與影格時間計算安全移動距離
    return this.movePlayerBy(directionX * distance, directionZ * distance, false); // 透過碰撞與平台檢查移動玩家
  } // 結束攝影機方向移動換算
  movePlayerBy(deltaX, deltaZ, preservePath) { // 執行含平台邊界、障礙碰撞與邊緣滑動的地面移動
    const player = this.player; // 取得玩家目前移動狀態
    const group = player.group; // 取得玩家三維模型群組
    if (!preservePath) { // 確認移動來自方向鍵而非點擊路徑
      player.path = []; // 方向鍵接管時清除既有點擊路徑
      player.pathIndex = 0; // 重設點擊路徑索引
    } // 結束手動控制路徑處理
    let movementX = deltaX; // 暫存本次水平位移
    let movementZ = deltaZ; // 暫存本次深度位移
    if (!this.isPlayerPositionValid(group.position.x + movementX, group.position.z + movementZ)) { // 檢查完整移動是否會離開平台或撞到障礙
      const alternatives = [{ x: deltaX, z: 0 }, { x: 0, z: deltaZ }].filter((movement) => Math.hypot(movement.x, movement.z) > 0.000001); // 建立沿平台邊緣滑行的水平或縱向候選位移
      alternatives.sort((first, second) => Math.hypot(second.x, second.z) - Math.hypot(first.x, first.z)); // 優先嘗試保留較長的移動分量
      movementX = 0; // 清除完整移動失敗時的水平位移
      movementZ = 0; // 清除完整移動失敗時的深度位移
      for (const movement of alternatives) { // 逐一嘗試沿障礙邊緣滑動
        if (this.isPlayerPositionValid(group.position.x + movement.x, group.position.z + movement.z)) { // 確認單軸滑動不會穿出平台或障礙
          movementX = movement.x; // 套用可行的水平滑動距離
          movementZ = movement.z; // 套用可行的深度滑動距離
          break; // 使用第一個有效的邊緣滑動方向
        } // 結束單軸滑動檢查
      } // 結束邊緣滑動候選檢查
    } // 結束完整位移碰撞處理
    if (Math.hypot(movementX, movementZ) < 0.000001) { // 確認沒有安全可行的移動方向
      if (!preservePath) { // 確認角色由方向鍵控制
        player.manualMoving = false; // 碰撞停止時結束行走步態
      } // 結束方向鍵行走狀態處理
      return false; // 保持角色在平台內並停止本影格移動
    } // 結束移動距離檢查
    group.position.x += movementX; // 套用安全的世界水平位移
    group.position.z += movementZ; // 套用安全的世界深度位移
    group.rotation.y = Math.atan2(movementX, movementZ); // 讓角色面向實際移動方向
    this.cameraFollowEnabled = true; // 玩家開始移動時啟用平滑攝影機跟隨
    if (!preservePath) { // 確認此次移動來自方向鍵
      player.manualMoving = true; // 啟用方向鍵步行動畫
      this.updatePlayerIslandAt(group.position.x, group.position.z); // 更新方向鍵移動後的島嶼資訊
    } // 結束手動移動狀態更新
    return true; // 回報角色已安全移動
  } // 結束碰撞安全移動
  setPlayerDestination(destination, destinationIsland) { // 規劃玩家在島嶼間移動的路點
    const currentPosition = this.player.group.position; // 取得玩家目前所在位置
    const waypoints = [{ x: currentPosition.x, z: currentPosition.z }]; // 從玩家目前位置開始規劃路線
    if (this.player.currentIsland !== destinationIsland) { // 確認玩家需要前往另一座島
      const start = this.platformCenters[this.player.currentIsland]; // 取得玩家目前所在島嶼中央
      const end = this.platformCenters[destinationIsland]; // 取得目的島嶼中央
      waypoints.push({ x: start.x, z: start.z }); // 先將玩家導向目前島嶼中央
      waypoints.push({ x: end.x, z: end.z }); // 再沿連接橋前往目的島嶼中央
    } // 結束跨島路線規劃
    waypoints.push({ x: destination.x, z: destination.z }); // 將指定位置加入最後一個路點
    this.player.path = waypoints; // 儲存玩家接下來要行走的路點
    this.player.pathIndex = 1; // 從目前位置之後的第一個路點開始
    this.player.targetIsland = destinationIsland; // 記錄本次移動的目的島嶼
    this.player.manualMoving = false; // 停止方向鍵步行狀態並開始前往指定路點
    this.cameraFollowEnabled = true; // 點擊移動時啟用平滑攝影機跟隨
    return true; // 回報已成功設定玩家移動目的地
  } // 結束共用移動路徑規劃
  movePlayerToStamp(stampId) { // 讓玩家走向指定集章標籤的位置
    const stamp = this.stamps.find((point) => point.id === stampId); // 依編號取得指定集章地點
    if (!stamp) { // 確認集章編號有效
      return false; // 忽略不存在的集章地點
    } // 結束集章編號檢查
    this.selectedStampId = stamp.id; // 更新目前顯示地點說明的集章編號
    return this.setPlayerDestination(stamp, stamp.islandIndex); // 規劃前往集章圓圈的跨島路徑
  } // 結束集章地點移動處理
  getStampLabelPositions() { // 計算五個集章標籤在螢幕上的繪製座標
    this.camera.updateMatrixWorld(true); // 更新攝影機矩陣以取得正確投影
    const bounds = this.renderer.domElement.getBoundingClientRect(); // 取得三維畫布在瀏覽器中的範圍
    return this.stamps.map((stamp) => { // 將所有集章地點轉換為螢幕座標
      const point = new THREE.Vector3(stamp.x, 2.8, stamp.z).project(this.camera); // 將標籤錨點投影至攝影機畫面
      const x = bounds.left + (point.x + 1) * bounds.width / 2; // 計算標籤中心的螢幕水平座標
      const y = bounds.top + (1 - point.y) * bounds.height / 2; // 計算標籤中心的螢幕垂直座標
      const visible = point.z >= -1 && point.z <= 1 && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom; // 判斷標籤是否位於攝影機可視範圍
      return { id: stamp.id, name: stamp.name, collected: stamp.collected, x: x, y: y, visible: visible }; // 回傳 p5.js 繪製與點擊判斷所需資料
    }); // 完成所有標籤投影
  } // 結束標籤螢幕座標計算
  createCyclist(options, startOffset, speed, reverseDirection, frameColor) { // 拼出由多面球、方塊與圓環構成的騎士腳踏車
    const cyclist = new THREE.Group(); // 建立腳踏車與騎士的整體群組
    const bicycle = new THREE.Group(); // 建立可獨立旋轉車輪的腳踏車群組
    cyclist.add(bicycle); // 將腳踏車加入騎士群組
    const wheelMaterial = this.material(0x34434a, 0.72); // 設定深灰色的輪胎材質
    const wheels = []; // 儲存需要轉動的前後車輪
    for (const wheelX of [-0.56, 0.56]) { // 建立腳踏車前後兩個低多邊形車輪
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 7, 10), wheelMaterial); // 建立圓環形腳踏車輪胎
      wheel.position.set(wheelX, 0.43, 0); // 將車輪放置於車架兩端
      wheel.castShadow = true; // 讓車輪投射陰影
      bicycle.add(wheel); // 將車輪加入腳踏車
      wheels.push(wheel); // 儲存車輪以供滾動動畫使用
      for (let spokeIndex = 0; spokeIndex < 4; spokeIndex += 1) { // 在每個車輪內安裝四根可見輻條
        const angle = spokeIndex * Math.PI / 4; // 計算目前輻條的圓周角度
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 5), this.material(0xe2dfd4)); // 建立淺色圓柱車輪輻條
        spoke.position.set(wheelX, 0.43, 0.025); // 將輻條中心對齊車輪輪軸
        spoke.rotation.z = angle; // 旋轉輻條以分布於車輪內部
        bicycle.add(spoke); // 將輻條加入腳踏車車架
      } // 結束車輪輻條安裝
    } // 結束前後車輪建立
    const framePoints = [[-0.56, 0.43, 0], [-0.16, 0.91, 0], [0.56, 0.43, 0], [-0.56, 0.43, 0], [0.28, 0.91, 0], [0.56, 0.43, 0], [-0.16, 0.91, 0], [0.28, 0.91, 0]]; // 設定腳踏車三角車架各段端點
    for (let index = 0; index < framePoints.length; index += 2) { // 逐段連接車架的細長方塊支架
      const from = new THREE.Vector3(framePoints[index][0], framePoints[index][1], framePoints[index][2]); // 取得車架桿件起點
      const to = new THREE.Vector3(framePoints[index + 1][0], framePoints[index + 1][1], framePoints[index + 1][2]); // 取得車架桿件終點
      const direction = new THREE.Vector3().subVectors(to, from); // 計算車架桿件方向
      const bar = new THREE.Mesh(new THREE.BoxGeometry(direction.length(), 0.075, 0.07), this.material(frameColor || 0xe47a48)); // 建立橘色細長方塊車架
      bar.position.copy(from).add(to).multiplyScalar(0.5); // 將桿件放置在兩端點中央
      bar.rotation.z = Math.atan2(direction.y, direction.x); // 將方塊支架旋轉至指定車架端點
      bar.castShadow = true; // 讓方塊車架投射柔和陰影
      bicycle.add(bar); // 將車架桿件加入腳踏車
    } // 結束車架組裝
    this.addCylinder(bicycle, 0.035, 0.035, 0.34, 0x444e53, -0.16, 0.91, 0, 8).rotation.z = Math.PI / 2; // 安裝圓柱形車把
    const rider = new THREE.Group(); // 建立騎士上半身群組
    rider.position.set(-0.02, 0.7, 0); // 讓騎士坐在腳踏車座墊上
    rider.rotation.y = Math.PI / 2; // 讓騎士面向腳踏車的前進方向
    bicycle.add(rider); // 將騎士群組安裝在腳踏車上
    const riderOptions = Object.assign({ shirtColor: 0x1769d2, hairColor: 0x51331f, skinColor: 0xf0bd8e, pantsColor: 0x405267, wearHat: true, hatColor: 0xffc400, carryBackpack: true, backpackColor: 0xc65322 }, options || {}); // 套用每位騎士的上衣、髮色、安全帽與背包外觀
    rider.userData.appearance = Object.assign({}, riderOptions); // 保存騎士的服裝、髮色、安全帽與背包設定
    this.addCapsule(rider, 0.22, 0.22, riderOptions.shirtColor, 0, 0.32, 0); // 建立符合一比一點五頭身比例的膠囊上衣
    this.addCapsule(rider, 0.17, 0.1, riderOptions.pantsColor, 0, 0.02, 0); // 建立膠囊形騎士褲部
    this.addHead(rider, riderOptions, 0.86); // 建立球形騎士頭部並加上頭髮與安全帽
    if (riderOptions.carryBackpack) { // 依騎士外觀設定決定是否背著背包
      this.addBox(rider, 0.32, 0.38, 0.16, riderOptions.backpackColor, 0, 0.31, -0.27, true); // 在騎士背後加上橘色背包
    } // 結束騎士背包設定
    const riderLimbs = []; // 儲存騎士可擺動的手腳關節
    for (const side of [-1, 1]) { // 在騎士雙側安裝手臂與雙腿
      const arm = this.addLimb(rider, side * 0.26, 0.45, 0, riderOptions.shirtColor, 0.48, 0.065); // 建立伸向車把的膠囊形關節手臂
      arm.rotation.z = side * 0.7; // 讓手臂自然斜伸向前方
      const leg = this.addLimb(rider, side * 0.15, 0.08, 0, riderOptions.pantsColor, 0.52, 0.075); // 建立膠囊形關節腿
      leg.rotation.z = side * 0.82; // 讓雙腿呈現踩踏姿勢
      riderLimbs.push(arm, leg); // 儲存騎士的手臂與腿部關節
    } // 結束騎士四肢建立
    rider.userData.limbs = riderLimbs; // 將騎士的活動關節記錄在騎士群組
    this.scene.add(cyclist); // 將腳踏車與騎士加入場景
    this.animatedBikes.push({ group: cyclist, bicycle: bicycle, wheels: wheels, rider: rider, limbs: riderLimbs, route: this.platformCenters, speed: speed || 2.8, offset: startOffset || 0, reverse: reverseDirection || false }); // 設定騎士錯開沿三角形路線騎行並儲存關節
  } // 結束腳踏車與騎士建立
  addPeople() { // 在平台放置步行者並建立跨島騎士
    this.addWalker(0, { shirtColor: 0xe53935, hairColor: 0x4a2d20, wearHat: true, hatColor: 0xffc400, carryBackpack: true, backpackColor: 0x2864b4, hasPet: true, petColor: 0xc48145 }, false); // 建立戴黃帽、背藍包並帶狗的紅衣路人
    this.addWalker(1, { shirtColor: 0x7e35c1, hairColor: 0x33231e, wearHat: false, carryBackpack: true, backpackColor: 0xe58c22, hasPet: false }, true); // 建立露出髮色、背橘包的紫衣路人
    this.addWalker(2, { shirtColor: 0x008f75, hairColor: 0x51331f, wearHat: true, hatColor: 0xed4e72, carryBackpack: false, hasPet: true, petColor: 0x8e5734 }, false); // 建立戴粉帽並帶寵物同行的青綠衣路人
    this.createCyclist({ shirtColor: 0x1769d2, hairColor: 0x51331f, wearHat: true, hatColor: 0xffc400, carryBackpack: true, backpackColor: 0xc65322 }, 0, 2.8, false, 0xe47a48); // 保留原有藍衣騎士並以橘色方塊車架沿三島騎行
    this.createCyclist({ shirtColor: 0x008f75, hairColor: 0x3f3026, wearHat: false, carryBackpack: true, backpackColor: 0x285ab4 }, 14, 2.5, true, 0xf0b52f); // 新增青綠衣騎士並以黃色方塊車架反向騎行
    this.createCyclist({ shirtColor: 0xe83e8c, hairColor: 0x4a2d20, wearHat: true, hatColor: 0xffc400, carryBackpack: false }, 29, 2.9, false, 0x2a9d8f); // 新增粉衣騎士並以青綠色方塊車架沿路騎行
    this.createCyclist({ shirtColor: 0xf07f24, hairColor: 0x33231e, wearHat: true, hatColor: 0x43b9ed, carryBackpack: true, backpackColor: 0x6842a6 }, 44, 2.6, true, 0x9b59b6); // 新增橘衣騎士並以紫色方塊車架反向騎行
  } // 結束場景人物配置
  sampleRoute(route, distance, reverse) { // 依行走距離取得三角形路線上的位置與方向
    const segmentLengths = route.map((point, index) => { // 計算路線各邊的長度
      const next = route[(index + 1) % route.length]; // 取得目前路線邊的下一個頂點
      return Math.hypot(next.x - point.x, next.z - point.z); // 回傳目前路線邊的直線距離
    }); // 結束路線長度計算
    const totalLength = segmentLengths.reduce((total, length) => total + length, 0); // 計算整個三角形路線周長
    const forwardDistance = ((distance % totalLength) + totalLength) % totalLength; // 將移動距離限制在完整路線範圍內
    let remaining = reverse ? (totalLength - forwardDistance) % totalLength : forwardDistance; // 依照移動方向反轉路線位置
    for (let index = 0; index < route.length; index += 1) { // 尋找目前所在的三角形路線邊
      const start = route[index]; // 取得目前路線邊的起點
      const end = route[(index + 1) % route.length]; // 取得目前路線邊的終點
      const segmentLength = segmentLengths[index]; // 取得目前路線邊的長度
      if (remaining <= segmentLength || index === route.length - 1) { // 確認角色位於目前這條路線邊
        const progress = remaining / segmentLength; // 計算角色沿目前邊前進的比例
        const direction = reverse ? -1 : 1; // 設定角色沿路線前進或反向移動
        return { x: start.x + (end.x - start.x) * progress, z: start.z + (end.z - start.z) * progress, dx: (end.x - start.x) / segmentLength * direction, dz: (end.z - start.z) / segmentLength * direction }; // 回傳插值位置與移動方向
      } // 結束目前路線邊檢查
      remaining -= segmentLength; // 扣除已通過的路線距離
    } // 結束路線邊搜尋
    return { x: route[0].x, z: route[0].z, dx: 1, dz: 0 }; // 在極端邊界情況回傳第一座島的位置
  } // 結束路線位置取樣
  animatePerson(person, phase, walking) { // 依照移動狀態擺動人物與寵物的關節
    const stride = walking ? Math.sin(phase + Math.PI / 2) : 0; // 讓步行由左腿先向前跨出並持續交替
    const legSwing = stride * 0.52; // 設定明顯但自然的前後跨步幅度
    const armSwing = stride * 0.28; // 以較小幅度帶動手臂自然擺動
    person.userData.limbs[0].rotation.x = armSwing; // 讓左臂在左腿跨步時自然向後擺動
    person.userData.limbs[1].rotation.x = -armSwing; // 讓右臂在右腿後伸時自然向前擺動
    person.userData.limbs[2].rotation.x = -legSwing; // 讓左腿於步行起始時向前跨出
    person.userData.limbs[3].rotation.x = legSwing; // 讓右腿同時向後伸展形成交錯步幅
    person.position.y += walking ? Math.abs(Math.sin(phase * 2)) * 0.025 : 0; // 為步行姿勢加入輕微自然起伏
    if (person.userData.pet) { // 確認人物是否帶著寵物同行
      const pet = person.userData.pet; // 取得附加在人物身旁的寵物群組
      pet.position.y = 0.04 + (walking ? Math.abs(Math.sin(phase)) * 0.025 : 0); // 讓步行中的寵物輕輕起伏
      for (let index = 0; index < pet.userData.legs.length; index += 1) { // 逐一更新寵物的四條腿
        pet.userData.legs[index].rotation.z = walking ? Math.sin(phase + index * Math.PI / 2) * 0.32 : 0; // 讓寵物跟著人物步行
      } // 結束寵物腿部動畫
    } // 結束寵物動畫更新
  } // 結束人物動畫控制
  checkStampCollection() { // 檢查玩家是否走入尚未答題的集章地點
    for (const stamp of this.stamps) { // 逐一檢查五個集章地點
      if (stamp.collected) { // 確認目前地點是否已經答對
        continue; // 略過已完成的地點
      } // 結束已集章地點檢查
      const distance = Math.hypot(this.player.group.position.x - stamp.x, this.player.group.position.z - stamp.z); // 計算玩家與圓圈中心的地面距離
      if (distance <= stamp.radius * 0.72) { // 確認玩家已經走入圓圈內部
        this.activeQuestionId = stamp.id; // 開啟玩家目前所在集章點的數學題目
        this.selectedStampId = stamp.id; // 更新目前顯示題目的地點
        return; // 同一時間只顯示一個地點的題目
      } // 結束集章範圍判斷
    } // 結束五個地點檢查
  } // 結束集章狀態更新
  answerStampQuestion(optionIndex) { // 判定玩家選擇並更新集章答題狀態
    const stamp = this.stamps.find((point) => point.id === this.activeQuestionId); // 取得目前正在作答的集章題目
    if (!stamp || stamp.collected || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= stamp.options.length) { // 確認題目與選項索引有效
      return false; // 忽略無效或已完成的答題操作
    } // 結束答題資料檢查
    if (optionIndex !== stamp.correctOption) { // 判斷玩家是否選錯答案
      stamp.answerFeedback = 'wrong'; // 記錄答錯狀態供介面顯示叉號
      return false; // 保留題目供玩家重新作答
    } // 結束錯誤答案處理
    stamp.collected = true; // 記錄此地點的數學題已答對
    stamp.answerFeedback = 'correct'; // 記錄答對狀態供進度與說明介面顯示
    stamp.circle.visible = true; // 顯示答對後填滿的橘色地面圓圈
    stamp.circle.material.opacity = 0.78; // 設定實心圓圈的醒目橘色透明度
    stamp.circle.material.color.set(0xff8500); // 保持答對圓圈為橘色
    stamp.outline.material.color.set(0xf46b00); // 保持圓圈外框為橘色
    this.selectedStampId = stamp.id; // 顯示剛答對題目的地點說明
    this.activeQuestionId = null; // 關閉已答對的題目
    return true; // 回報答題正確並完成集章
  } // 結束數學題答題判定
  updatePlayer(deltaSeconds) { // 沿點擊路線移動玩家並更新人物動畫
    const player = this.player; // 取得玩家的移動與外觀狀態
    const group = player.group; // 取得玩家目前的三維人物模型
    group.position.y = 0.515; // 讓玩家膠囊雙腳保持貼合島面與橋面
    if (player.pathIndex < player.path.length) { // 確認玩家仍有尚未抵達的路點
      const target = player.path[player.pathIndex]; // 取得玩家目前要前往的路點
      const dx = target.x - group.position.x; // 計算路點相對於玩家的水平距離
      const dz = target.z - group.position.z; // 計算路點相對於玩家的前後距離
      const distance = Math.hypot(dx, dz); // 計算玩家到路點的直線距離
      const step = player.speed * Math.min(deltaSeconds, 0.05); // 限制單影格步長以避免穿越碰撞邊界
      const moveDistance = Math.min(step, distance); // 避免移動距離超過目前路點
      if (distance > 0.000001) { // 確認玩家與路點仍有有效距離
        this.movePlayerBy(dx / distance * moveDistance, dz / distance * moveDistance, true); // 沿安全路面移動並在障礙旁滑行
      } // 結束路點位移套用
      const remainingDistance = Math.hypot(target.x - group.position.x, target.z - group.position.z); // 計算碰撞處理後與路點的剩餘距離
      if (remainingDistance <= Math.max(step, 0.05) && this.isPlayerPositionValid(target.x, target.z)) { // 確認玩家已抵達可行走的路點
        group.position.set(target.x, 0.515, target.z); // 將玩家放在路點中心位置
        player.pathIndex += 1; // 開始前往下一個路點
      } // 結束路點抵達判斷
    } // 結束玩家路點檢查
    if (player.path.length > 0 && player.pathIndex >= player.path.length) { // 確認玩家已完成本次跨島移動
      player.currentIsland = player.targetIsland; // 更新玩家目前所在島嶼
      player.path = []; // 清除已完成的移動路線
      player.pathIndex = 0; // 重設下一條移動路線的索引
    } // 結束移動完成處理
    this.checkStampCollection(); // 在每個動畫影格檢查是否走入集章圓圈
    this.animatePerson(group, this.clock * 8, player.path.length > 0 || player.manualMoving); // 依玩家移動狀態擺動手腳與寵物
  } // 結束玩家移動更新
  update(deltaSeconds) { // 更新所有角色的位置與四肢動畫
    this.clock += Math.min(deltaSeconds, 0.05); // 累加經過時間並限制單影格最大間隔
    for (const person of this.animatedPeople) { // 逐一更新平台上的步行者
      const routeLength = person.route.reduce((total, point, index) => { // 計算行人所在三角形路線的周長
        const next = person.route[(index + 1) % person.route.length]; // 取得目前路線邊的下一個頂點
        return total + Math.hypot(next.x - point.x, next.z - point.z); // 累加目前邊的長度
      }, 0); // 完成路線總長度計算
      const sample = this.sampleRoute(person.route, this.clock * person.speed + person.offset * routeLength, person.reverse); // 取得行人在環狀路線上的位置與方向
      person.group.position.set(sample.x, 0.515, sample.z); // 讓膠囊雙腳底部恰好落在島面與橋面上
      person.group.rotation.y = Math.atan2(sample.dx, sample.dz); // 依照目前橋樑方向轉動行人朝向
      this.animatePerson(person.group, this.clock * 7 + person.offset, true); // 更新行人手腳與寵物的步行動作
    } // 結束步行者動畫更新
    this.updatePlayer(deltaSeconds); // 更新玩家角色的點擊移動與行走動畫
    this.updateCameraFollow(deltaSeconds); // 平滑更新攝影機跟隨玩家的位置
    for (const bike of this.animatedBikes) { // 逐一更新騎腳踏車的路人
      const sample = this.sampleRoute(bike.route, this.clock * bike.speed + bike.offset, bike.reverse); // 依各自速度、起點與方向取得騎士位置
      bike.group.position.set(sample.x, 0, sample.z); // 讓騎士依序穿越三座島與三座連接橋
      bike.group.position.y = 0.57 + Math.sin(this.clock * 12) * 0.025; // 加入細微的騎行起伏
      bike.group.rotation.y = Math.atan2(-sample.dz, sample.dx); // 讓腳踏車朝著三角路線前進方向轉彎
      for (let index = 0; index < bike.limbs.length; index += 1) { // 逐一擺動騎士的手腳關節
        const limb = bike.limbs[index]; // 取得目前騎士的膠囊手腳關節
        limb.rotation.z = index % 2 === 0 ? 0.65 + Math.sin(this.clock * 8) * 0.08 : (index < 2 ? 1 : -1) * (0.72 + Math.sin(this.clock * 8 + Math.PI) * 0.28); // 讓手臂維持握把姿勢並讓雙腿交替踩踏
      } // 結束騎士手腳動畫
      for (const wheel of bike.wheels) { // 逐一轉動腳踏車前後輪
        wheel.rotation.z += (bike.reverse ? 1 : -1) * deltaSeconds * 6.5; // 依照騎士行進方向轉動車輪
      } // 結束車輪動畫更新
    } // 結束騎士動畫更新
  } // 結束角色動畫更新
  updateCameraFollow(deltaSeconds) { // 使用指數插值平滑跟隨玩家角色
    if (!this.cameraFollowEnabled) { // 確認玩家是否已開始移動
      return; // 玩家尚未移動時保留原始場景全景
    } // 結束攝影機跟隨狀態檢查
    const target = this.player.group.position; // 取得玩家目前世界座標作為攝影機注視目標
    const smoothing = 1 - Math.exp(-Math.min(deltaSeconds, 0.05) * 5); // 依影格時間計算穩定平滑係數
    this.cameraFocus.x += (target.x - this.cameraFocus.x) * smoothing; // 平滑追蹤玩家的世界水平位置
    this.cameraFocus.z += (target.z - this.cameraFocus.z) * smoothing; // 平滑追蹤玩家的世界深度位置
    this.updateCamera(); // 依更新後的注視位置重設攝影機
  } // 結束攝影機平滑跟隨
  updateCamera() { // 以右上方斜俯角設定透視攝影機
    const distance = this.viewSize * 2.15; // 依照目前視野大小換算攝影機環繞距離
    const pitch = THREE.MathUtils.degToRad(this.pitchDegrees); // 將攝影機俯視角度轉為弧度
    const horizontalDistance = distance * Math.cos(pitch); // 計算攝影機在水平面的環繞距離
    this.camera.position.set(this.cameraFocus.x + Math.sin(this.orbitYaw) * horizontalDistance, this.cameraFocus.y + Math.sin(pitch) * distance, this.cameraFocus.z + Math.cos(this.orbitYaw) * horizontalDistance); // 依環繞角度與跟隨目標定位攝影機
    this.camera.lookAt(this.cameraFocus.x, this.cameraFocus.y, this.cameraFocus.z); // 讓攝影機持續朝向平滑跟隨目標
  } // 結束攝影機位置更新
  orbitCamera(deltaX, deltaY) { // 根據左鍵拖曳改變攝影機水平與俯視角度
    this.orbitYaw -= deltaX * 0.006; // 依照水平拖曳距離旋轉攝影機環繞方向
    this.pitchDegrees = THREE.MathUtils.clamp(this.pitchDegrees - deltaY * 0.22, 15, 50); // 依照垂直拖曳調整並限制俯視角度於十五至五十度
    this.updateCamera(); // 套用新的攝影機環繞與俯視角度
  } // 結束攝影機拖曳旋轉
  zoom(wheelDelta) { // 依照滾輪方向放大或縮小視野
    this.viewSize = THREE.MathUtils.clamp(this.viewSize + Math.sign(wheelDelta) * 1.35, 17, 43); // 限制攝影機縮放於合理範圍
    this.updateCamera(); // 套用新的攝影機距離
  } // 結束滾輪縮放函式
  resize(width, height) { // 依照新視窗尺寸更新攝影機與畫布
    this.camera.aspect = width / height; // 更新攝影機的畫面寬高比例
    this.camera.updateProjectionMatrix(); // 重新計算攝影機透視投影
    this.renderer.setSize(width, height); // 更新 Three.js 繪圖畫布尺寸
  } // 結束畫面尺寸更新
  render() { // 繪製目前的 Three.js 場景畫面
    this.renderer.render(this.scene, this.camera); // 依照攝影機視角渲染場景
  } // 結束場景繪製
} // 結束浮島公園場景類別
