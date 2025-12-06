// ====================================
// 鉄球ドッキリゲーム - メインスクリプト
// ====================================

// ゲーム状態
const GameState = {
    MENU: 'menu',
    PLAYING: 'playing',
    CHARGING: 'charging',
    BALL_FLYING: 'ball_flying',
    GAMEOVER: 'gameover'
};

// グローバル変数
let scene, camera, renderer;
let world; // Cannon.js物理世界
let gameState = GameState.MENU;
let score = 0;
let currentStage = 1;
let requiredHits = 1; // ステージクリアに必要なヒット数
let hitCount = 0; // 現在のヒット数
let glassShards = []; // ガラスの破片
let stageObjects = []; // ステージ固有のオブジェクト

// チャージシステム
let isCharging = false;
let chargeValue = 0;
let chargeDirection = 1; // 1: 増加, -1: 減少
let chargeSpeed = 0.02;

// 物理オブジェクト
let wreckingBall = null;
let wreckingBallMesh = null;
let sharkMesh = null; // ステージ3用サメ
let targets = [];
let ground = null;
let groundMesh = null;

// 鉄球の初期位置
let ballStartX = -10;
let ballStartY = 5;
let ballStartZ = 5;

// エフェクト
let particleSystems = [];

// サウンド（簡易実装）
let audioContext = null;

// 鉄球停止チェック用
let ballStoppedTime = 0;
const BALL_STOP_THRESHOLD = 0.5; // 停止と判定する速度
const BALL_STOP_DURATION = 2000; // 2秒間停止で判定

// 定数
const VBASE = 15;
const VMAX_ADD = 25;
const PERFECT_MIN = 0.95;
const GRAVITY = -30;

// ====================================
// 初期化
// ====================================
function init() {
    // サウンド初期化
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
        console.log('Web Audio API not supported');
    }
    
    // Three.jsセットアップ
    const canvas = document.getElementById('gameCanvas');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb); // 空色
    scene.fog = new THREE.Fog(0x87ceeb, 50, 200);
    
    // カメラ
    camera = new THREE.PerspectiveCamera(
        60,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    camera.position.set(0, 8, 25);
    camera.lookAt(0, 3, 0);
    
    // レンダラー
    renderer = new THREE.WebGLRenderer({ 
        canvas: canvas, 
        antialias: true 
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // ライト
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    directionalLight.castShadow = true;
    directionalLight.shadow.camera.left = -30;
    directionalLight.shadow.camera.right = 30;
    directionalLight.shadow.camera.top = 30;
    directionalLight.shadow.camera.bottom = -30;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);
    
    // Cannon.js物理世界
    world = new CANNON.World();
    world.gravity.set(0, GRAVITY, 0);
    world.broadphase = new CANNON.NaiveBroadphase();
    world.solver.iterations = 10;
    
    // 地面作成
    createGround();
    
    // ステージ環境構築
    if (currentStage === 1) {
        createStage1();
    } else if (currentStage === 2) {
        createStage2();
    } else if (currentStage === 3) {
        createStage3();
    } else if (currentStage === 4) {
        createStage4();
    } else if (currentStage === 5) {
        createStage5();
    }
    
    // イベントリスナー
    setupEventListeners();
    
    // アニメーションループ開始
    animate();
}

// ====================================
// 地面作成
// ====================================
function createGround() {
    // Three.js地面メッシュ
    const groundGeometry = new THREE.BoxGeometry(100, 1, 100);
    const groundMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x556b2f,
        roughness: 1.0,
        metalness: 0.0
    });
    groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
    groundMesh.position.y = -0.5;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);
    stageObjects.push(groundMesh); // ステージオブジェクトとして登録
    
    // Cannon.js地面ボディ
    const groundShape = new CANNON.Box(new CANNON.Vec3(50, 0.5, 50));
    ground = new CANNON.Body({ 
        mass: 0,
        shape: groundShape,
        material: new CANNON.Material()
    });
    ground.position.set(0, -0.5, 0);
    world.addBody(ground);
}

// ====================================
// ステージ1: 路上環境
// ====================================
function createStage1() {
    // 背景オブジェクト（ビル群）
    for (let i = 0; i < 10; i++) {
        const buildingGeometry = new THREE.BoxGeometry(
            Math.random() * 5 + 3,
            Math.random() * 15 + 10,
            Math.random() * 5 + 3
        );
        const buildingMaterial = new THREE.MeshStandardMaterial({ 
            color: Math.random() > 0.5 ? 0xcccccc : 0x999999 
        });
        const building = new THREE.Mesh(buildingGeometry, buildingMaterial);
        building.position.set(
            Math.random() * 60 - 30,
            buildingGeometry.parameters.height / 2,
            -20 - Math.random() * 30
        );
        building.castShadow = true;
        building.receiveShadow = true;
        scene.add(building);
        stageObjects.push(building); // ステージオブジェクトとして登録
    }
    
    // 道路
    const roadGeometry = new THREE.PlaneGeometry(20, 80);
    const roadMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x333333 
    });
    const road = new THREE.Mesh(roadGeometry, roadMaterial);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.01;
    road.receiveShadow = true;
    scene.add(road);
    stageObjects.push(road);
    
    // 白線
    for (let i = -30; i < 30; i += 5) {
        const lineGeometry = new THREE.PlaneGeometry(1, 2);
        const lineMaterial = new THREE.MeshBasicMaterial({ 
            color: 0xffffff 
        });
        const line = new THREE.Mesh(lineGeometry, lineMaterial);
        line.rotation.x = -Math.PI / 2;
        line.position.set(0, 0.02, i);
        scene.add(line);
        stageObjects.push(line);
    }
    
    // スマホゾンビターゲット作成
    createSmartphoneZombie(0, 0, 0);
    createSmartphoneZombie(3, 0, -5);
    createSmartphoneZombie(-4, 0, -8);
}

// ====================================
// スマホゾンビターゲット作成
// ====================================
function createSmartphoneZombie(x, y, z) {
    const target = {
        mesh: null,
        body: null,
        smartphone: null,
        smartphoneBody: null,
        isHit: false,
        ragdoll: null
    };
    
    // 体（箱型の簡易モデル）
    const bodyGeometry = new THREE.BoxGeometry(1, 2, 0.5);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x3498db 
    });
    target.mesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    target.mesh.position.set(x, y + 1, z);
    target.mesh.castShadow = true;
    target.mesh.receiveShadow = true;
    scene.add(target.mesh);
    
    // 頭
    const headGeometry = new THREE.SphereGeometry(0.4);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffdbac 
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 1.3, 0);
    head.castShadow = true;
    target.mesh.add(head);
    
    // スマホ
    const phoneGeometry = new THREE.BoxGeometry(0.15, 0.3, 0.02);
    const phoneMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x000000 
    });
    target.smartphone = new THREE.Mesh(phoneGeometry, phoneMaterial);
    target.smartphone.position.set(0, 0.5, 0.4);
    target.smartphone.castShadow = true;
    target.mesh.add(target.smartphone);
    
    // 物理ボディ
    const bodyShape = new CANNON.Box(new CANNON.Vec3(0.5, 1, 0.25));
    target.body = new CANNON.Body({ 
        mass: 70,
        shape: bodyShape,
        material: new CANNON.Material()
    });
    target.body.position.set(x, y + 1, z);
    target.body.linearDamping = 0.3;
    target.body.angularDamping = 0.3;
    world.addBody(target.body);
    
    targets.push(target);
}

// ====================================
// ステージ2: 美術館環境
// ====================================
function createStage2() {
    // 美術館の床（大理石風）
    const floorGeometry = new THREE.PlaneGeometry(50, 50);
    const floorMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xf5f5dc,
        roughness: 0.8,
        metalness: 0.0
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    floor.receiveShadow = true;
    scene.add(floor);
    stageObjects.push(floor);
    
    // 壁
    const wallMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xeeeeee 
    });
    
    // 後ろの壁
    const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(50, 10, 1),
        wallMaterial
    );
    backWall.position.set(0, 5, -20);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    scene.add(backWall);
    stageObjects.push(backWall);
    
    // 左の壁
    const leftWall = new THREE.Mesh(
        new THREE.BoxGeometry(1, 10, 50),
        wallMaterial
    );
    leftWall.position.set(-25, 5, 0);
    leftWall.receiveShadow = true;
    leftWall.castShadow = true;
    scene.add(leftWall);
    stageObjects.push(leftWall);
    
    // 右の壁
    const rightWall = new THREE.Mesh(
        new THREE.BoxGeometry(1, 10, 50),
        wallMaterial
    );
    rightWall.position.set(25, 5, 0);
    rightWall.receiveShadow = true;
    rightWall.castShadow = true;
    scene.add(rightWall);
    stageObjects.push(rightWall);
    
    // ガラスケース配置
    createGlassCase(-8, 0, -5);
    createGlassCase(0, 0, -8);
    createGlassCase(8, 0, -5);
    
    // 絵画
    for (let i = 0; i < 5; i++) {
        const paintingGeometry = new THREE.BoxGeometry(3, 4, 0.1);
        const paintingMaterial = new THREE.MeshStandardMaterial({ 
            color: Math.random() * 0xffffff 
        });
        const painting = new THREE.Mesh(paintingGeometry, paintingMaterial);
        painting.position.set(
            -20 + i * 10,
            3,
            -19.5
        );
        painting.castShadow = true;
        scene.add(painting);
        stageObjects.push(painting);
    }
    
    // 美術館スタッフ（ターゲット）
    createMuseumStaff(0, 0, 0);
    createMuseumStaff(-6, 0, -3);
    createMuseumStaff(6, 0, -3);
    
    // ステージ表示更新
    document.getElementById('stage-display').textContent = 'ステージ 2: 美術館';
}

// ====================================
// ガラスケース作成
// ====================================
function createGlassCase(x, y, z) {
    const glassCase = new THREE.Group();
    
    // ガラス部分
    const glassGeometry = new THREE.BoxGeometry(2, 3, 2);
    const glassMaterial = new THREE.MeshPhysicalMaterial({ 
        color: 0x88ccff,
        transparent: true,
        opacity: 0.3,
        roughness: 0.1,
        metalness: 0.1,
        transmission: 0.9
    });
    const glass = new THREE.Mesh(glassGeometry, glassMaterial);
    glass.position.set(x, y + 1.5, z);
    glass.userData.isGlass = true;
    glass.userData.position = { x, y: y + 1.5, z };
    glassCase.add(glass);
    
    // 台座
    const pedestalGeometry = new THREE.CylinderGeometry(0.8, 1, 0.5, 16);
    const pedestalMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x8b4513 
    });
    const pedestal = new THREE.Mesh(pedestalGeometry, pedestalMaterial);
    pedestal.position.set(x, y + 0.25, z);
    pedestal.castShadow = true;
    glassCase.add(pedestal);
    
    // 展示物（壺）
    const vaseGeometry = new THREE.SphereGeometry(0.3, 16, 16);
    const vaseMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xd4af37 
    });
    const vase = new THREE.Mesh(vaseGeometry, vaseMaterial);
    vase.position.set(x, y + 1.5, z);
    vase.castShadow = true;
    glassCase.add(vase);
    
    scene.add(glassCase);
    stageObjects.push(glassCase);
    
    // 物理ボディ（ガラス用）
    const glassShape = new CANNON.Box(new CANNON.Vec3(1, 1.5, 1));
    const glassBody = new CANNON.Body({ 
        mass: 0,
        shape: glassShape
    });
    glassBody.position.set(x, y + 1.5, z);
    glassBody.userData = { mesh: glass, isGlass: true };
    world.addBody(glassBody);
}

// ====================================
// 美術館スタッフ作成
// ====================================
function createMuseumStaff(x, y, z) {
    const target = {
        mesh: null,
        body: null,
        isHit: false,
        ragdoll: null
    };
    
    // 体（スーツ）
    const bodyGeometry = new THREE.BoxGeometry(1, 2, 0.5);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x000033 // 紺色のスーツ
    });
    target.mesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    target.mesh.position.set(x, y + 1, z);
    target.mesh.castShadow = true;
    target.mesh.receiveShadow = true;
    scene.add(target.mesh);
    
    // 頭
    const headGeometry = new THREE.SphereGeometry(0.4);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffdbac 
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 1.3, 0);
    head.castShadow = true;
    target.mesh.add(head);
    
    // 腕章（スタッフ証）
    const badgeGeometry = new THREE.BoxGeometry(0.3, 0.2, 0.05);
    const badgeMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xff0000 
    });
    const badge = new THREE.Mesh(badgeGeometry, badgeMaterial);
    badge.position.set(-0.4, 0.5, 0.3);
    target.mesh.add(badge);
    
    // 物理ボディ
    const bodyShape = new CANNON.Box(new CANNON.Vec3(0.5, 1, 0.25));
    target.body = new CANNON.Body({ 
        mass: 70,
        shape: bodyShape,
        material: new CANNON.Material()
    });
    target.body.position.set(x, y + 1, z);
    target.body.linearDamping = 0.3;
    target.body.angularDamping = 0.3;
    world.addBody(target.body);
    
    targets.push(target);
}

// ====================================
// ガラス破壊処理
// ====================================
function breakGlass(glassBody) {
    const glassMesh = glassBody.userData.mesh;
    if (!glassMesh || glassMesh.userData.broken) return;
    
    glassMesh.userData.broken = true;
    const pos = glassBody.position;
    
    // ガラス破片を生成
    for (let i = 0; i < 20; i++) {
        const shardGeometry = new THREE.TetrahedronGeometry(Math.random() * 0.3 + 0.1);
        const shardMaterial = new THREE.MeshPhysicalMaterial({ 
            color: 0x88ccff,
            transparent: true,
            opacity: 0.6,
            roughness: 0.1
        });
        const shard = new THREE.Mesh(shardGeometry, shardMaterial);
        shard.position.set(
            pos.x + (Math.random() - 0.5) * 2,
            pos.y + (Math.random() - 0.5) * 2,
            pos.z + (Math.random() - 0.5) * 2
        );
        shard.castShadow = true;
        scene.add(shard);
        
        // 破片の物理ボディ
        const shardShape = new CANNON.Box(new CANNON.Vec3(0.1, 0.1, 0.1));
        const shardBody = new CANNON.Body({ 
            mass: 0.1,
            shape: shardShape 
        });
        shardBody.position.copy(shard.position);
        shardBody.velocity.set(
            (Math.random() - 0.5) * 10,
            Math.random() * 5,
            (Math.random() - 0.5) * 10
        );
        shardBody.angularVelocity.set(
            Math.random() * 10,
            Math.random() * 10,
            Math.random() * 10
        );
        world.addBody(shardBody);
        
        glassShards.push({ mesh: shard, body: shardBody });
    }
    
    // 元のガラスを非表示
    glassMesh.visible = false;
    world.removeBody(glassBody);
    
    // 警報音
    playAlarmSound();
    
    // 3秒後に破片を削除
    setTimeout(() => {
        glassShards.forEach(shard => {
            scene.remove(shard.mesh);
            world.removeBody(shard.body);
        });
        glassShards = [];
    }, 3000);
}

// ====================================
// 警報音
// ====================================
function playAlarmSound() {
    if (!audioContext) return;
    
    for (let i = 0; i < 3; i++) {
        setTimeout(() => {
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);
            
            oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(400, audioContext.currentTime + 0.2);
            
            gainNode.gain.setValueAtTime(0.15, audioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
            
            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 0.2);
        }, i * 300);
    }
}

// ====================================
// ステージ3: 水族館環境
// ====================================
function createStage3() {
    // 背景を海の色に変更
    scene.background = new THREE.Color(0x1e90ff);
    scene.fog = new THREE.Fog(0x1e90ff, 30, 100);
    
    // 水族館の床（濡れた感じ）
    const floorGeometry = new THREE.PlaneGeometry(60, 60);
    const floorMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x4682b4,
        roughness: 0.9,
        metalness: 0.0
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    floor.receiveShadow = true;
    scene.add(floor);
    stageObjects.push(floor);
    
    // 水槽（背景）
    for (let i = 0; i < 3; i++) {
        const tankGeometry = new THREE.BoxGeometry(8, 6, 2);
        const tankMaterial = new THREE.MeshPhysicalMaterial({ 
            color: 0x1e90ff,
            transparent: true,
            opacity: 0.3,
            transmission: 0.9
        });
        const tank = new THREE.Mesh(tankGeometry, tankMaterial);
        tank.position.set(-15 + i * 15, 3, -15);
        scene.add(tank);
        stageObjects.push(tank);
        
        // 水槽内の魚（装飾）
        for (let j = 0; j < 5; j++) {
            const fishGeometry = new THREE.ConeGeometry(0.2, 0.5, 8);
            const fishMaterial = new THREE.MeshStandardMaterial({ 
                color: Math.random() > 0.5 ? 0xff6347 : 0xffd700
            });
            const fish = new THREE.Mesh(fishGeometry, fishMaterial);
            fish.position.set(
                tank.position.x + (Math.random() - 0.5) * 6,
                tank.position.y + (Math.random() - 0.5) * 4,
                tank.position.z + (Math.random() - 0.5)
            );
            fish.rotation.z = Math.PI / 2;
            scene.add(fish);
            stageObjects.push(fish);
        }
    }
    
    // 観客（ターゲット）
    createTourist(-5, 0, 0);
    createTourist(0, 0, -3);
    createTourist(5, 0, 0);
    createTourist(-3, 0, 5);
    
    // ステージ表示更新
    document.getElementById('stage-display').textContent = 'ステージ 3: 水族館';
}

// ====================================
// 観光客作成（ステージ3）
// ====================================
function createTourist(x, y, z) {
    const target = {
        mesh: null,
        body: null,
        isHit: false,
        camera: null // カメラ
    };
    
    // 体
    const bodyGeometry = new THREE.BoxGeometry(1, 2, 0.5);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: Math.random() > 0.5 ? 0xff69b4 : 0x00ced1
    });
    target.mesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    target.mesh.position.set(x, y + 1, z);
    target.mesh.castShadow = true;
    target.mesh.receiveShadow = true;
    scene.add(target.mesh);
    
    // 頭
    const headGeometry = new THREE.SphereGeometry(0.4);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffdbac 
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 1.3, 0);
    head.castShadow = true;
    target.mesh.add(head);
    
    // カメラ（観光客の持ち物）
    const cameraGeometry = new THREE.BoxGeometry(0.3, 0.2, 0.2);
    const cameraMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x000000 
    });
    target.camera = new THREE.Mesh(cameraGeometry, cameraMaterial);
    target.camera.position.set(0, 0.5, 0.4);
    target.mesh.add(target.camera);
    
    // 物理ボディ
    const bodyShape = new CANNON.Box(new CANNON.Vec3(0.5, 1, 0.25));
    target.body = new CANNON.Body({ 
        mass: 70,
        shape: bodyShape
    });
    target.body.position.set(x, y + 1, z);
    target.body.linearDamping = 0.3;
    target.body.angularDamping = 0.3;
    world.addBody(target.body);
    
    targets.push(target);
}

// ====================================
// ステージ4: 山頂環境
// ====================================
function createStage4() {
    // 背景を山の色に変更
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0xffffff, 50, 150);
    
    // 岩場の地面
    const floorGeometry = new THREE.PlaneGeometry(80, 80);
    const floorMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x8b7355,
        roughness: 1.0,
        metalness: 0.0
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    floor.receiveShadow = true;
    scene.add(floor);
    stageObjects.push(floor);
    
    // 岩の配置
    for (let i = 0; i < 15; i++) {
        const rockSize = Math.random() * 2 + 1;
        const rockGeometry = new THREE.DodecahedronGeometry(rockSize);
        const rockMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x696969,
            roughness: 0.8
        });
        const rock = new THREE.Mesh(rockGeometry, rockMaterial);
        rock.position.set(
            (Math.random() - 0.5) * 60,
            rockSize / 2,
            (Math.random() - 0.5) * 60
        );
        rock.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI
        );
        rock.castShadow = true;
        rock.receiveShadow = true;
        scene.add(rock);
        stageObjects.push(rock);
    }
    
    // 遠くの山々（背景）
    for (let i = 0; i < 5; i++) {
        const mountainGeometry = new THREE.ConeGeometry(
            Math.random() * 15 + 10,
            Math.random() * 30 + 20,
            8
        );
        const mountainMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x4a4a4a
        });
        const mountain = new THREE.Mesh(mountainGeometry, mountainMaterial);
        mountain.position.set(
            (Math.random() - 0.5) * 100,
            0,
            -60 - Math.random() * 40
        );
        scene.add(mountain);
        stageObjects.push(mountain);
    }
    
    // 登山者（ターゲット）
    createHiker(-6, 0, 0);
    createHiker(0, 0, -5);
    createHiker(6, 0, 0);
    createHiker(0, 0, 5);
    
    // ステージ表示更新
    document.getElementById('stage-display').textContent = 'ステージ 4: 山頂';
}

// ====================================
// ステージ5: 魔王城環境
// ====================================
function createStage5() {
    // 背景を暗い城の色に変更
    scene.background = new THREE.Color(0x1a0a2e);
    scene.fog = new THREE.Fog(0x1a0a2e, 40, 120);
    
    // 城の床（石畳）
    const floorGeometry = new THREE.PlaneGeometry(70, 70);
    const floorMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x2c2c2c,
        roughness: 0.9,
        metalness: 0.0
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    floor.receiveShadow = true;
    scene.add(floor);
    stageObjects.push(floor);
    
    // 城壁（後ろ）
    const wallMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x3d3d3d,
        roughness: 0.8
    });
    const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(70, 15, 3),
        wallMaterial
    );
    backWall.position.set(0, 7.5, -30);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    scene.add(backWall);
    stageObjects.push(backWall);
    
    // 城壁（左右）
    const leftWall = new THREE.Mesh(
        new THREE.BoxGeometry(3, 15, 70),
        wallMaterial
    );
    leftWall.position.set(-35, 7.5, 0);
    leftWall.receiveShadow = true;
    leftWall.castShadow = true;
    scene.add(leftWall);
    stageObjects.push(leftWall);
    
    const rightWall = new THREE.Mesh(
        new THREE.BoxGeometry(3, 15, 70),
        wallMaterial
    );
    rightWall.position.set(35, 7.5, 0);
    rightWall.receiveShadow = true;
    rightWall.castShadow = true;
    scene.add(rightWall);
    stageObjects.push(rightWall);
    
    // 魔王の玉座
    const throneGeometry = new THREE.BoxGeometry(3, 4, 2);
    const throneMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x8b0000,
        roughness: 0.6,
        metalness: 0.3
    });
    const throne = new THREE.Mesh(throneGeometry, throneMaterial);
    throne.position.set(0, 2, -20);
    throne.castShadow = true;
    scene.add(throne);
    stageObjects.push(throne);
    
    // 柱（装飾）
    for (let i = 0; i < 6; i++) {
        const pillarGeometry = new THREE.CylinderGeometry(1, 1.2, 12, 8);
        const pillarMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x4a4a4a
        });
        const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial);
        const side = i < 3 ? -1 : 1;
        pillar.position.set(
            side * 25,
            6,
            -25 + (i % 3) * 20
        );
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        scene.add(pillar);
        stageObjects.push(pillar);
    }
    
    // 松明（光源）
    for (let i = 0; i < 8; i++) {
        const torchGroup = new THREE.Group();
        
        // 松明の棒
        const torchStick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, 0.1, 2, 8),
            new THREE.MeshStandardMaterial({ color: 0x8b4513 })
        );
        torchStick.position.y = 1;
        torchGroup.add(torchStick);
        
        // 炎（ポイントライト）
        const fireLight = new THREE.PointLight(0xff6600, 0.8, 15);
        fireLight.position.y = 2.5;
        fireLight.castShadow = true;
        torchGroup.add(fireLight);
        
        // 炎のメッシュ
        const fireGeometry = new THREE.ConeGeometry(0.3, 0.8, 6);
        const fireMaterial = new THREE.MeshBasicMaterial({ 
            color: 0xff6600,
            transparent: true,
            opacity: 0.8
        });
        const fire = new THREE.Mesh(fireGeometry, fireMaterial);
        fire.position.y = 2.5;
        torchGroup.add(fire);
        
        const side = i < 4 ? -1 : 1;
        torchGroup.position.set(
            side * 28,
            3,
            -25 + (i % 4) * 15
        );
        scene.add(torchGroup);
        stageObjects.push(torchGroup);
    }
    
    // 魔法陣（装飾）
    const circleGeometry = new THREE.RingGeometry(3, 4, 32);
    const circleMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xff00ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6
    });
    const magicCircle = new THREE.Mesh(circleGeometry, circleMaterial);
    magicCircle.rotation.x = -Math.PI / 2;
    magicCircle.position.set(0, 0.02, -15);
    scene.add(magicCircle);
    stageObjects.push(magicCircle);
    
    // 魔王と魔物（ターゲット）
    createDemonKing(0, 0, -15); // 魔王
    createDemon(-5, 0, -10);     // 魔物1
    createDemon(5, 0, -10);      // 魔物2
    createDemon(-8, 0, -5);      // 魔物3
    createDemon(8, 0, -5);       // 魔物4
    
    // ステージ表示更新
    document.getElementById('stage-display').textContent = 'ステージ 5: 魔王城';
}

// ====================================
// 魔王作成（ステージ5）
// ====================================
function createDemonKing(x, y, z) {
    const target = {
        mesh: null,
        body: null,
        isHit: false
    };
    
    // 体（大きめ）
    const bodyGeometry = new THREE.BoxGeometry(2, 3, 1);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x8b0000, // 深紅
        emissive: 0x330000,
        emissiveIntensity: 0.3
    });
    target.mesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    target.mesh.position.set(x, y + 1.5, z);
    target.mesh.castShadow = true;
    target.mesh.receiveShadow = true;
    scene.add(target.mesh);
    
    // 頭（角付き）
    const headGeometry = new THREE.SphereGeometry(0.6);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xff0000,
        emissive: 0x660000,
        emissiveIntensity: 0.3
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 2, 0);
    head.castShadow = true;
    target.mesh.add(head);
    
    // 角（左）
    const hornGeometry = new THREE.ConeGeometry(0.2, 0.8, 8);
    const hornMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x000000
    });
    const hornLeft = new THREE.Mesh(hornGeometry, hornMaterial);
    hornLeft.position.set(-0.3, 2.6, 0);
    hornLeft.rotation.z = -0.3;
    target.mesh.add(hornLeft);
    
    // 角（右）
    const hornRight = new THREE.Mesh(hornGeometry, hornMaterial);
    hornRight.position.set(0.3, 2.6, 0);
    hornRight.rotation.z = 0.3;
    target.mesh.add(hornRight);
    
    // マント
    const capeGeometry = new THREE.BoxGeometry(2.5, 2, 0.1);
    const capeMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x1a0a2e
    });
    const cape = new THREE.Mesh(capeGeometry, capeMaterial);
    cape.position.set(0, 0.5, -0.6);
    target.mesh.add(cape);
    
    // 物理ボディ
    const bodyShape = new CANNON.Box(new CANNON.Vec3(1, 1.5, 0.5));
    target.body = new CANNON.Body({ 
        mass: 100,
        shape: bodyShape
    });
    target.body.position.set(x, y + 1.5, z);
    target.body.linearDamping = 0.3;
    target.body.angularDamping = 0.3;
    world.addBody(target.body);
    
    targets.push(target);
}

// ====================================
// 魔物作成（ステージ5）
// ====================================
function createDemon(x, y, z) {
    const target = {
        mesh: null,
        body: null,
        isHit: false
    };
    
    // 体
    const bodyGeometry = new THREE.BoxGeometry(1, 2, 0.5);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x4b0082, // インディゴ
        emissive: 0x1a001a,
        emissiveIntensity: 0.2
    });
    target.mesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    target.mesh.position.set(x, y + 1, z);
    target.mesh.castShadow = true;
    target.mesh.receiveShadow = true;
    scene.add(target.mesh);
    
    // 頭
    const headGeometry = new THREE.SphereGeometry(0.4);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x9400d3,
        emissive: 0x3a003a,
        emissiveIntensity: 0.2
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 1.3, 0);
    head.castShadow = true;
    target.mesh.add(head);
    
    // 小さい角
    const hornGeometry = new THREE.ConeGeometry(0.1, 0.4, 6);
    const hornMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x000000
    });
    const horn = new THREE.Mesh(hornGeometry, hornMaterial);
    horn.position.set(0, 1.6, 0);
    target.mesh.add(horn);
    
    // 翼（装飾）
    const wingGeometry = new THREE.BoxGeometry(0.1, 1, 1.5);
    const wingMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x2d0a4e,
        transparent: true,
        opacity: 0.7
    });
    const wingLeft = new THREE.Mesh(wingGeometry, wingMaterial);
    wingLeft.position.set(-0.6, 0.5, -0.3);
    wingLeft.rotation.y = -0.3;
    target.mesh.add(wingLeft);
    
    const wingRight = new THREE.Mesh(wingGeometry, wingMaterial);
    wingRight.position.set(0.6, 0.5, -0.3);
    wingRight.rotation.y = 0.3;
    target.mesh.add(wingRight);
    
    // 物理ボディ
    const bodyShape = new CANNON.Box(new CANNON.Vec3(0.5, 1, 0.25));
    target.body = new CANNON.Body({ 
        mass: 70,
        shape: bodyShape
    });
    target.body.position.set(x, y + 1, z);
    target.body.linearDamping = 0.3;
    target.body.angularDamping = 0.3;
    world.addBody(target.body);
    
    targets.push(target);
}

// ====================================
// 登山者作成（ステージ4）
// ====================================
function createHiker(x, y, z) {
    const target = {
        mesh: null,
        body: null,
        isHit: false
    };
    
    // 体（登山服）
    const bodyGeometry = new THREE.BoxGeometry(1.2, 2, 0.6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xff4500 // オレンジの登山服
    });
    target.mesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    target.mesh.position.set(x, y + 1, z);
    target.mesh.castShadow = true;
    target.mesh.receiveShadow = true;
    scene.add(target.mesh);
    
    // 頭
    const headGeometry = new THREE.SphereGeometry(0.4);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffdbac 
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 1.3, 0);
    head.castShadow = true;
    target.mesh.add(head);
    
    // リュックサック
    const backpackGeometry = new THREE.BoxGeometry(0.6, 0.8, 0.4);
    const backpackMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x2e8b57
    });
    const backpack = new THREE.Mesh(backpackGeometry, backpackMaterial);
    backpack.position.set(0, 0.5, -0.5);
    target.mesh.add(backpack);
    
    // 物理ボディ
    const bodyShape = new CANNON.Box(new CANNON.Vec3(0.6, 1, 0.3));
    target.body = new CANNON.Body({ 
        mass: 80,
        shape: bodyShape
    });
    target.body.position.set(x, y + 1, z);
    target.body.linearDamping = 0.3;
    target.body.angularDamping = 0.3;
    world.addBody(target.body);
    
    targets.push(target);
}

// ====================================
// 鉄球作成
// ====================================
function createWreckingBall() {
    // 既存の鉄球削除
    if (wreckingBallMesh) {
        scene.remove(wreckingBallMesh);
        world.removeBody(wreckingBall);
    }
    if (sharkMesh) {
        scene.remove(sharkMesh);
        sharkMesh = null;
    }
    
    // ステージ3の場合はサメを作成
    if (currentStage === 3) {
        createShark();
        return;
    }
    
    // Three.js鉄球メッシュ
    const ballGeometry = new THREE.SphereGeometry(1, 32, 32);
    const ballMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x444444,
        metalness: 0.8,
        roughness: 0.2
    });
    wreckingBallMesh = new THREE.Mesh(ballGeometry, ballMaterial);
    wreckingBallMesh.position.set(ballStartX, ballStartY, ballStartZ);
    wreckingBallMesh.castShadow = true;
    scene.add(wreckingBallMesh);
    
    // Cannon.js鉄球ボディ
    const ballShape = new CANNON.Sphere(1);
    wreckingBall = new CANNON.Body({
        mass: 500,
        shape: ballShape,
        material: new CANNON.Material()
    });
    wreckingBall.position.set(ballStartX, ballStartY, ballStartZ);
    wreckingBall.linearDamping = 0.1;
    wreckingBall.angularDamping = 0.1;
    world.addBody(wreckingBall);
}

// ====================================
// サメ作成（ステージ3用）
// ====================================
function createShark() {
    // サメの体
    const bodyGeometry = new THREE.ConeGeometry(0.8, 3, 8);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x708090
    });
    sharkMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    sharkMesh.rotation.z = -Math.PI / 2;
    sharkMesh.position.set(ballStartX, ballStartY, ballStartZ);
    sharkMesh.castShadow = true;
    scene.add(sharkMesh);
    
    // 背びれ
    const finGeometry = new THREE.ConeGeometry(0.3, 0.8, 3);
    const finMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x556b2f
    });
    const fin = new THREE.Mesh(finGeometry, finMaterial);
    fin.rotation.z = Math.PI;
    fin.position.set(0, 0.8, 0);
    sharkMesh.add(fin);
    
    // 尾びれ
    const tailGeometry = new THREE.ConeGeometry(0.4, 0.8, 3);
    const tail = new THREE.Mesh(tailGeometry, finMaterial);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-1.8, 0, 0);
    sharkMesh.add(tail);
    
    // 物理ボディ（鉄球と同じ）
    const sharkShape = new CANNON.Sphere(1);
    wreckingBall = new CANNON.Body({
        mass: 500,
        shape: sharkShape
    });
    wreckingBall.position.set(ballStartX, ballStartY, ballStartZ);
    wreckingBall.linearDamping = 0.1;
    wreckingBall.angularDamping = 0.1;
    world.addBody(wreckingBall);
    
    wreckingBallMesh = sharkMesh;
}

// ====================================
// 鉄球発射
// ====================================
function launchBall(power) {
    if (!wreckingBall) return;
    
    // ターゲットへの方向計算（最初のターゲットを狙う）
    let targetPos = new THREE.Vector3(0, 1, 0);
    if (targets.length > 0 && !targets[0].isHit) {
        targetPos.copy(targets[0].mesh.position);
    }
    
    const ballPos = new THREE.Vector3(
        wreckingBall.position.x,
        wreckingBall.position.y,
        wreckingBall.position.z
    );
    
    const direction = new THREE.Vector3()
        .subVectors(targetPos, ballPos)
        .normalize();
    
    // 速度計算: V = V_base + P × V_max_add
    const velocity = VBASE + power * VMAX_ADD;
    
    // 少し上向きに発射
    direction.y += 0.2;
    direction.normalize();
    
    // 物理ボディに速度適用
    wreckingBall.velocity.set(
        direction.x * velocity,
        direction.y * velocity,
        direction.z * velocity
    );
    
    // 発射サウンド
    playLaunchSound();
    
    // パーフェクト判定
    if (power >= PERFECT_MIN) {
        showPerfectText();
    }
    
    gameState = GameState.BALL_FLYING;
}

// ====================================
// 衝突検出
// ====================================
function checkCollisions() {
    if (!wreckingBall) return;
    
    const ballPos = new CANNON.Vec3(
        wreckingBall.position.x,
        wreckingBall.position.y,
        wreckingBall.position.z
    );
    
    // ターゲットとの衝突
    targets.forEach((target, index) => {
        if (target.isHit) return;
        
        const targetPos = target.body.position;
        const distance = ballPos.distanceTo(targetPos);
        
        if (distance < 2) { // 衝突判定距離
            hitTarget(target, index);
        }
    });
    
    // ステージ2: ガラスケースとの衝突
    if (currentStage === 2) {
        world.bodies.forEach(body => {
            if (body.userData && body.userData.isGlass) {
                const distance = ballPos.distanceTo(body.position);
                if (distance < 2) {
                    breakGlass(body);
                }
            }
        });
    }
    
    // 地面に落ちたらリセット
    if (wreckingBall.position.y < -5) {
        resetBall();
    }
}

// ====================================
// ターゲットヒット処理
// ====================================
function hitTarget(target, index) {
    target.isHit = true;
    hitCount++; // ヒット数をカウント
    
    // スコア加算
    const hitScore = 100;
    score += hitScore;
    updateScore();
    showScorePopup(hitScore, target.mesh.position);
    
    // コミカルな吹っ飛び（誇張係数 1.5）
    let impulseMultiplier = 1.5;
    let windBonus = 0;
    
    // ステージ4: 強風による追加効果
    if (currentStage === 4) {
        impulseMultiplier = 2.0; // さらに誇張
        windBonus = 15; // 強風で横に飛ばす
    }
    
    const impulse = new CANNON.Vec3(
        wreckingBall.velocity.x * impulseMultiplier + windBonus,
        Math.abs(wreckingBall.velocity.y) * impulseMultiplier + 10,
        wreckingBall.velocity.z * impulseMultiplier
    );
    target.body.applyImpulse(impulse, target.body.position);
    
    // スマホを分離
    if (target.smartphone) {
        separateSmartphone(target);
    }
    
    // 色変更（ヒットエフェクト）
    target.mesh.material.color.setHex(0xff6b6b);
    
    // パーティクルエフェクト
    createHitParticles(target.mesh.position);
    
    // 衝撃サウンド
    playHitSound();
    
    // スローモーション演出
    setTimeout(() => {
        // 通常速度に戻す
    }, 500);
}

// ====================================
// スマホ分離
// ====================================
function separateSmartphone(target) {
    // スマホの世界座標取得
    const worldPos = new THREE.Vector3();
    target.smartphone.getWorldPosition(worldPos);
    
    // 親から削除
    target.mesh.remove(target.smartphone);
    scene.add(target.smartphone);
    target.smartphone.position.copy(worldPos);
    
    // スマホの物理ボディ作成
    const phoneShape = new CANNON.Box(new CANNON.Vec3(0.075, 0.15, 0.01));
    target.smartphoneBody = new CANNON.Body({
        mass: 0.2,
        shape: phoneShape
    });
    target.smartphoneBody.position.set(worldPos.x, worldPos.y, worldPos.z);
    
    // ランダムな方向に飛ばす
    const randomVel = new CANNON.Vec3(
        (Math.random() - 0.5) * 10,
        Math.random() * 15,
        (Math.random() - 0.5) * 10
    );
    target.smartphoneBody.velocity.copy(randomVel);
    target.smartphoneBody.angularVelocity.set(
        Math.random() * 10,
        Math.random() * 10,
        Math.random() * 10
    );
    
    world.addBody(target.smartphoneBody);
}

// ====================================
// 鉄球リセット
// ====================================
function resetBall() {
    ballStoppedTime = 0; // 停止タイマーをリセット
    
    if (hitCount >= requiredHits) {
        gameState = GameState.GAMEOVER;
        showGameOver();
    } else {
        gameState = GameState.PLAYING;
        createWreckingBall();
    }
}

// ====================================
// 全ターゲットヒット確認（レガシー）
// ====================================
function checkAllTargetsHit() {
    return hitCount >= requiredHits;
}

// ====================================
// チャージシステム更新
// ====================================
function updateCharge() {
    if (!isCharging) return;
    
    // ゲージの往復運動
    chargeValue += chargeSpeed * chargeDirection;
    
    if (chargeValue >= 1) {
        chargeValue = 1;
        chargeDirection = -1;
    } else if (chargeValue <= 0) {
        chargeValue = 0;
        chargeDirection = 1;
    }
    
    // UI更新
    const chargeFill = document.getElementById('charge-fill');
    chargeFill.style.width = (chargeValue * 100) + '%';
}

// ====================================
// UI更新
// ====================================
function updateScore() {
    document.querySelector('.score-value').textContent = score;
}

function showPerfectText() {
    const perfectText = document.getElementById('perfect-text');
    perfectText.style.display = 'block';
    setTimeout(() => {
        perfectText.style.display = 'none';
    }, 1000);
}

function showScorePopup(points, position) {
    const popup = document.createElement('div');
    popup.className = 'score-popup';
    popup.textContent = '+' + points;
    
    // 3D座標を2D画面座標に変換
    const vector = new THREE.Vector3(position.x, position.y + 2, position.z);
    vector.project(camera);
    
    const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-vector.y * 0.5 + 0.5) * window.innerHeight;
    
    popup.style.left = x + 'px';
    popup.style.top = y + 'px';
    
    document.getElementById('ui-overlay').appendChild(popup);
    
    setTimeout(() => {
        popup.remove();
    }, 1500);
}

function showGameOver() {
    document.getElementById('final-score-value').textContent = score;
    
    // クリア成功か失敗かで表示を分ける
    const gameoverTitle = document.querySelector('#gameover-screen h2');
    const nextStageButton = document.getElementById('next-stage-button');
    const restartButton = document.getElementById('restart-button');
    
    if (hitCount >= requiredHits) {
        // クリア成功
        gameoverTitle.textContent = 'ステージクリア！';
        if (currentStage < 5) {
            nextStageButton.style.display = 'inline-block';
            restartButton.textContent = '最初から';
        } else {
            nextStageButton.style.display = 'none';
            restartButton.textContent = '最初から';
            gameoverTitle.textContent = '全ステージクリア！';
        }
    } else {
        // クリア失敗
        gameoverTitle.textContent = 'ミス！もう一度！';
        nextStageButton.style.display = 'none';
        restartButton.textContent = 'リトライ';
    }
    
    document.getElementById('gameover-screen').style.display = 'block';
}

// ====================================
// ステージのクリア
// ====================================
function clearStage() {
    // ステージオブジェクトを全て削除
    stageObjects.forEach(obj => {
        scene.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (Array.isArray(obj.material)) {
                obj.material.forEach(mat => mat.dispose());
            } else {
                obj.material.dispose();
            }
        }
    });
    stageObjects = [];
    
    // ターゲットを削除
    targets.forEach(target => {
        if (target.mesh) scene.remove(target.mesh);
        if (target.body) world.removeBody(target.body);
        if (target.smartphone) scene.remove(target.smartphone);
        if (target.smartphoneBody) world.removeBody(target.smartphoneBody);
        if (target.camera) scene.remove(target.camera);
    });
    targets = [];
    
    // ガラス破片を削除
    glassShards.forEach(shard => {
        scene.remove(shard.mesh);
        world.removeBody(shard.body);
    });
    glassShards = [];
    
    // パーティクルシステムを削除
    particleSystems.forEach(system => {
        scene.remove(system);
    });
    particleSystems = [];
}

function nextStage() {
    currentStage++;
    hitCount = 0;
    score = 0;
    // ステージ1-2は1人、3-4は2人、5は3人
    if (currentStage <= 2) {
        requiredHits = 1;
    } else if (currentStage <= 4) {
        requiredHits = 2;
    } else {
        requiredHits = 3;
    }
    
    // 既存のステージをクリア
    clearStage();
    
    // 背景とfogをリセット
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 50, 200);
    
    // カメラを初期位置に戻す
    camera.position.set(0, 8, 25);
    camera.lookAt(0, 3, 0);
    
    // 鉄球の位置を初期位置に戻す
    ballStartX = -10;
    ballStartY = 5;
    ballStartZ = 5;
    
    // 地面を再作成
    createGround();
    
    // ステージ構築
    if (currentStage === 2) {
        createStage2();
    } else if (currentStage === 3) {
        createStage3();
    } else if (currentStage === 4) {
        createStage4();
    } else if (currentStage === 5) {
        createStage5();
    }
    
    updateScore();
    createWreckingBall();
    gameState = GameState.PLAYING;
}

// ====================================
// パーティクルエフェクト
// ====================================
function createHitParticles(position) {
    const particleCount = 30;
    const particles = new THREE.Group();
    
    for (let i = 0; i < particleCount; i++) {
        const geometry = new THREE.SphereGeometry(0.1, 8, 8);
        const material = new THREE.MeshBasicMaterial({ 
            color: Math.random() > 0.5 ? 0xff6b6b : 0xffd700 
        });
        const particle = new THREE.Mesh(geometry, material);
        
        particle.position.copy(position);
        particle.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            Math.random() * 10,
            (Math.random() - 0.5) * 10
        );
        particle.life = 1.0;
        
        particles.add(particle);
    }
    
    scene.add(particles);
    particleSystems.push(particles);
    
    // 2秒後に削除
    setTimeout(() => {
        scene.remove(particles);
        const index = particleSystems.indexOf(particles);
        if (index > -1) particleSystems.splice(index, 1);
    }, 2000);
}

function updateParticles() {
    particleSystems.forEach(system => {
        system.children.forEach(particle => {
            if (particle.velocity) {
                particle.position.add(particle.velocity.clone().multiplyScalar(0.016));
                particle.velocity.y -= 0.5; // 重力
                particle.life -= 0.01;
                particle.material.opacity = Math.max(0, particle.life);
                particle.material.transparent = true;
            }
        });
    });
}

// ====================================
// サウンドエフェクト
// ====================================
function playHitSound() {
    if (!audioContext) return;
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    // 衝撃音（低い音から高い音へ）
    oscillator.frequency.setValueAtTime(200, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(50, audioContext.currentTime + 0.1);
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.1);
}

function playLaunchSound() {
    if (!audioContext) return;
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.setValueAtTime(100, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(300, audioContext.currentTime + 0.2);
    
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.2);
}

// ====================================
// イベントリスナー
// ====================================
function setupEventListeners() {
    // スタートボタン
    document.getElementById('start-button').addEventListener('click', () => {
        document.getElementById('start-screen').style.display = 'none';
        startGame();
    });
    
    // リスタートボタン
    document.getElementById('restart-button').addEventListener('click', () => {
        const buttonText = document.getElementById('restart-button').textContent;
        
        if (buttonText === 'リトライ') {
            // 同じステージをやり直す
            retryStage();
        } else {
            // 最初から
            resetGame();
        }
    });
    
    // 次のステージボタン
    document.getElementById('next-stage-button').addEventListener('click', () => {
        document.getElementById('gameover-screen').style.display = 'none';
        if (currentStage < 5) {
            nextStage();
        } else {
            // 全ステージクリア
            alert('全ステージクリア！おめでとうございます！');
            location.reload();
        }
    });
    
    // リセットボタン（ゲーム中）
    document.getElementById('reset-button').addEventListener('click', () => {
        resetGame();
    });
    
    // 鉄球位置調整スライダー
    const ballXSlider = document.getElementById('ball-x');
    const ballYSlider = document.getElementById('ball-y');
    const ballZSlider = document.getElementById('ball-z');
    const ballXValue = document.getElementById('ball-x-value');
    const ballYValue = document.getElementById('ball-y-value');
    const ballZValue = document.getElementById('ball-z-value');
    
    ballXSlider.addEventListener('input', (e) => {
        ballStartX = parseFloat(e.target.value);
        ballXValue.textContent = ballStartX;
        if (gameState === GameState.PLAYING && wreckingBall && wreckingBallMesh) {
            wreckingBall.position.x = ballStartX;
            wreckingBallMesh.position.x = ballStartX;
            wreckingBall.velocity.set(0, 0, 0);
        }
    });
    
    ballYSlider.addEventListener('input', (e) => {
        ballStartY = parseFloat(e.target.value);
        ballYValue.textContent = ballStartY;
        if (gameState === GameState.PLAYING && wreckingBall && wreckingBallMesh) {
            wreckingBall.position.y = ballStartY;
            wreckingBallMesh.position.y = ballStartY;
            wreckingBall.velocity.set(0, 0, 0);
        }
    });
    
    ballZSlider.addEventListener('input', (e) => {
        ballStartZ = parseFloat(e.target.value);
        ballZValue.textContent = ballStartZ;
        if (gameState === GameState.PLAYING && wreckingBall && wreckingBallMesh) {
            wreckingBall.position.z = ballStartZ;
            wreckingBallMesh.position.z = ballStartZ;
            wreckingBall.velocity.set(0, 0, 0);
        }
    });
    
    // マウス/タッチイベント
    const canvas = document.getElementById('gameCanvas');
    
    canvas.addEventListener('mousedown', onChargeStart);
    canvas.addEventListener('mouseup', onChargeEnd);
    canvas.addEventListener('touchstart', onChargeStart);
    canvas.addEventListener('touchend', onChargeEnd);
    
    // リサイズ
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function onChargeStart(e) {
    if (gameState !== GameState.PLAYING) return;
    
    e.preventDefault();
    isCharging = true;
    chargeValue = 0;
    chargeDirection = 1;
    gameState = GameState.CHARGING;
    
    document.getElementById('charge-container').style.display = 'block';
}

function onChargeEnd(e) {
    if (gameState !== GameState.CHARGING) return;
    
    e.preventDefault();
    isCharging = false;
    
    document.getElementById('charge-container').style.display = 'none';
    
    // 鉄球発射
    launchBall(chargeValue);
}

// ====================================
// ゲーム開始
// ====================================
function startGame() {
    gameState = GameState.PLAYING;
    score = 0;
    hitCount = 0;
    requiredHits = 1; // ステージ1は1人倒せばクリア
    updateScore();
    createWreckingBall();
}

// ====================================
// ゲームリセット
// ====================================
function resetGame() {
    // ゲームオーバー画面を非表示
    document.getElementById('gameover-screen').style.display = 'none';
    
    // 現在のステージをクリア
    clearStage();
    
    // ステージを最初に戻す
    currentStage = 1;
    score = 0;
    hitCount = 0;
    requiredHits = 1;
    
    // 背景とfogをリセット
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 50, 200);
    
    // カメラを初期位置に戻す
    camera.position.set(0, 8, 25);
    camera.lookAt(0, 3, 0);
    
    // 鉄球の位置を初期位置に戻す
    ballStartX = -10;
    ballStartY = 5;
    ballStartZ = 5;
    
    // スライダーの値もリセット
    document.getElementById('ball-x').value = -10;
    document.getElementById('ball-y').value = 5;
    document.getElementById('ball-z').value = 5;
    document.getElementById('ball-x-value').textContent = -10;
    document.getElementById('ball-y-value').textContent = 5;
    document.getElementById('ball-z-value').textContent = 5;
    
    // 地面を再作成
    createGround();
    
    // ステージ1を構築
    createStage1();
    
    // ステージ表示更新
    document.getElementById('stage-display').textContent = 'ステージ 1: 路上';
    
    updateScore();
    createWreckingBall();
    gameState = GameState.PLAYING;
}

// ====================================
// ステージリトライ
// ====================================
function retryStage() {
    // ゲームオーバー画面を非表示
    document.getElementById('gameover-screen').style.display = 'none';
    
    // 現在のステージをクリア
    clearStage();
    
    // スコアとヒット数だけリセット（ステージはそのまま）
    hitCount = 0;
    
    // カメラを初期位置に戻す
    camera.position.set(0, 8, 25);
    camera.lookAt(0, 3, 0);
    
    // 鉄球の位置を初期位置に戻す
    ballStartX = -10;
    ballStartY = 5;
    ballStartZ = 5;
    
    // スライダーの値もリセット
    document.getElementById('ball-x').value = -10;
    document.getElementById('ball-y').value = 5;
    document.getElementById('ball-z').value = 5;
    document.getElementById('ball-x-value').textContent = -10;
    document.getElementById('ball-y-value').textContent = 5;
    document.getElementById('ball-z-value').textContent = 5;
    
    // 地面を再作成
    createGround();
    
    // 同じステージを再構築
    if (currentStage === 1) {
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0x87ceeb, 50, 200);
        createStage1();
    } else if (currentStage === 2) {
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0x87ceeb, 50, 200);
        createStage2();
    } else if (currentStage === 3) {
        scene.background = new THREE.Color(0x1e90ff);
        scene.fog = new THREE.Fog(0x1e90ff, 30, 100);
        createStage3();
    } else if (currentStage === 4) {
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0xffffff, 50, 150);
        createStage4();
    } else if (currentStage === 5) {
        scene.background = new THREE.Color(0x1a0a2e);
        scene.fog = new THREE.Fog(0x1a0a2e, 40, 120);
        createStage5();
    }
    
    createWreckingBall();
    gameState = GameState.PLAYING;
}

// ====================================
// アニメーションループ
// ====================================
function animate() {
    requestAnimationFrame(animate);
    
    // 物理シミュレーション更新
    world.step(1 / 60);
    
    // チャージ更新
    if (isCharging) {
        updateCharge();
    }
    
    // 物理ボディからメッシュへ位置同期
    if (wreckingBall && wreckingBallMesh) {
        wreckingBallMesh.position.copy(wreckingBall.position);
        
        // ステージ3: サメの場合は速度方向を向く
        if (currentStage === 3 && sharkMesh) {
            const velocity = wreckingBall.velocity;
            if (velocity.length() > 0.1) {
                const direction = new THREE.Vector3(velocity.x, velocity.y, velocity.z).normalize();
                const targetRotation = Math.atan2(direction.x, direction.z);
                sharkMesh.rotation.y = targetRotation;
            }
        } else {
            wreckingBallMesh.quaternion.copy(wreckingBall.quaternion);
        }
    }
    
    targets.forEach(target => {
        if (target.body && target.mesh) {
            target.mesh.position.copy(target.body.position);
            target.mesh.quaternion.copy(target.body.quaternion);
            
            // ステージ4: 吹っ飛び中のターゲットに強風を適用
            if (currentStage === 4 && target.isHit && target.body.position.y > 0.5) {
                target.body.applyForce(
                    new CANNON.Vec3(200, 0, 0), // 右方向への強い風
                    target.body.position
                );
            }
        }
        
        // スマホの物理同期
        if (target.smartphoneBody && target.smartphone) {
            target.smartphone.position.copy(target.smartphoneBody.position);
            target.smartphone.quaternion.copy(target.smartphoneBody.quaternion);
        }
    });
    
    // ガラス破片の物理同期
    glassShards.forEach(shard => {
        if (shard.body && shard.mesh) {
            shard.mesh.position.copy(shard.body.position);
            shard.mesh.quaternion.copy(shard.body.quaternion);
        }
    });
    
    // 衝突検出
    if (gameState === GameState.BALL_FLYING) {
        checkCollisions();
        
        // 鉄球の停止チェック
        if (wreckingBall) {
            const velocity = wreckingBall.velocity;
            const speed = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y + velocity.z * velocity.z);
            
            if (speed < BALL_STOP_THRESHOLD && wreckingBall.position.y < 10) {
                // 鉄球がほぼ停止している
                if (ballStoppedTime === 0) {
                    ballStoppedTime = Date.now();
                } else if (Date.now() - ballStoppedTime > BALL_STOP_DURATION) {
                    // 2秒間停止したので結果表示
                    ballStoppedTime = 0;
                    gameState = GameState.GAMEOVER;
                    showGameOver();
                }
            } else {
                // まだ動いている
                ballStoppedTime = 0;
            }
        }
    }
    
    // パーティクル更新
    updateParticles();
    
    // カメラを鉄球追跡（飛行中のみ）
    if (gameState === GameState.BALL_FLYING && wreckingBallMesh) {
        const targetCamPos = new THREE.Vector3(
            wreckingBallMesh.position.x - 10,
            wreckingBallMesh.position.y + 8,
            wreckingBallMesh.position.z + 15
        );
        camera.position.lerp(targetCamPos, 0.05);
        camera.lookAt(wreckingBallMesh.position);
    }
    
    // レンダリング
    renderer.render(scene, camera);
}

// ====================================
// ゲーム初期化実行
// ====================================
window.addEventListener('DOMContentLoaded', init);
