// =========================================================================
// 🎸 VICTOR: DIE LETZTE WAFFE — Spiel-Logik
// =========================================================================

(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const gameContainer = document.getElementById('game-container');

  // Mutable game-state collections, declared up-front so the resize logic
  // below (which runs immediately) can safely reference them.
  let player = null;
  let enemies = [];
  let projectiles = [];
  let particles = [];
  let rings = [];

  // The game world resolution adapts to the real device viewport (phone
  // portrait, phone landscape, tablet, desktop, …) instead of a fixed
  // landscape-only box, so the play area always fills the screen edge to
  // edge with correct 1:1 CSS-pixel mapping and crisp device-pixel-ratio
  // rendering. Bounds are clamped so extreme screens don't make the arena
  // absurdly tiny or absurdly huge.
  let W = 960;
  let H = 600;

  function applyCanvasSize() {
    const availW = gameContainer.clientWidth || window.innerWidth;
    const availH = gameContainer.clientHeight || window.innerHeight;
    const oldW = W, oldH = H;
    W = Math.round(Math.max(300, Math.min(1400, availW)));
    H = Math.round(Math.max(300, Math.min(900, availH)));

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Rescale everything already in play proportionally so a resize or
    // orientation change mid-game never strands entities out of bounds.
    if (oldW !== W || oldH !== H) {
      const sx = W / oldW, sy = H / oldH;
      if (player) { player.x *= sx; player.y *= sy; }
      enemies.forEach((e) => { e.x *= sx; e.y *= sy; });
      projectiles.forEach((p) => { p.x *= sx; p.y *= sy; });
    }
  }
  window.addEventListener('resize', applyCanvasSize);
  window.addEventListener('orientationchange', () => setTimeout(applyCanvasSize, 150));
  applyCanvasSize();

  const hud = document.getElementById('hud');
  const hpFill = document.getElementById('hp-fill');
  const energyFill = document.getElementById('energy-fill');
  const lifestealStatus = document.getElementById('lifesteal-status');
  const waveInfo = document.getElementById('wave-info');
  const scoreInfo = document.getElementById('score-info');
  const weaponInfo = document.getElementById('weapon-info');
  const chargeMeter = document.getElementById('charge-meter');
  const chargeFill = document.getElementById('charge-fill');
  const chargeLabel = document.getElementById('charge-label');
  const characterSelect = document.getElementById('character-select');
  const overlayMessage = document.getElementById('overlay-message');
  const overlayTitle = document.getElementById('overlay-title');
  const overlaySubtitle = document.getElementById('overlay-subtitle');
  const overlayBtn = document.getElementById('overlay-btn');

  // ---------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------
  const keys = Object.create(null);
  const mouse = { x: W / 2, y: H / 2, down: false, justPressed: false };

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * W;
    mouse.y = ((e.clientY - rect.top) / rect.height) * H;
  });
  canvas.addEventListener('mousedown', () => { mouse.down = true; mouse.justPressed = true; });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  // ---------------------------------------------------------------------
  // Touch controls (virtual dual-stick for mobile)
  // ---------------------------------------------------------------------
  const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const touchControls = document.getElementById('touch-controls');
  const moveStick = document.getElementById('joystick-move');
  const moveKnob = moveStick.querySelector('.joystick-knob');
  const aimStick = document.getElementById('joystick-aim');
  const aimKnob = aimStick.querySelector('.joystick-knob');
  const dashButton = document.getElementById('dash-button');
  const weaponSwitch = document.getElementById('weapon-switch');
  const weaponBtnGuitar = document.getElementById('weapon-btn-guitar');
  const weaponBtnRevolver = document.getElementById('weapon-btn-revolver');

  const virtualMove = { x: 0, y: 0, active: false };
  // How far (in on-screen aim-distance units) a full stick pull maps to.
  // Mirrors the desktop mouse-distance-based melee/ranged decision for Nani.
  // Scaled to the current world size so it feels the same on any screen.
  function aimMaxDistance() { return Math.min(W, H) * 0.5; }

  function setupJoystick(stickEl, knobEl, onMove, onEnd) {
    let touchId = null;
    let originX = 0, originY = 0, maxRadius = 0;

    function start(e) {
      e.preventDefault();
      const t = e.changedTouches ? e.changedTouches[0] : e;
      touchId = e.changedTouches ? t.identifier : 'mouse';
      const rect = stickEl.getBoundingClientRect();
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
      maxRadius = rect.width / 2;
      handleMove(t.clientX, t.clientY);
    }
    function handleMove(clientX, clientY) {
      let dx = clientX - originX;
      let dy = clientY - originY;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(d, maxRadius);
      const nx = d > 0 ? dx / d : 0;
      const ny = d > 0 ? dy / d : 0;
      knobEl.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
      onMove(nx, ny, clamped / maxRadius);
    }
    function move(e) {
      if (touchId === null) return;
      e.preventDefault();
      if (e.changedTouches) {
        for (const t of e.changedTouches) {
          if (t.identifier === touchId) handleMove(t.clientX, t.clientY);
        }
      } else {
        handleMove(e.clientX, e.clientY);
      }
    }
    function end(e) {
      if (touchId === null) return;
      if (e.changedTouches) {
        let found = false;
        for (const t of e.changedTouches) if (t.identifier === touchId) found = true;
        if (!found) return;
      }
      touchId = null;
      knobEl.style.transform = 'translate(0px, 0px)';
      onEnd();
    }

    stickEl.addEventListener('touchstart', start, { passive: false });
    stickEl.addEventListener('touchmove', move, { passive: false });
    stickEl.addEventListener('touchend', end, { passive: false });
    stickEl.addEventListener('touchcancel', end, { passive: false });
  }

  setupJoystick(moveStick, moveKnob, (nx, ny, pull) => {
    virtualMove.active = pull > 0.12;
    virtualMove.x = virtualMove.active ? nx : 0;
    virtualMove.y = virtualMove.active ? ny : 0;
  }, () => {
    virtualMove.active = false;
    virtualMove.x = 0; virtualMove.y = 0;
  });

  setupJoystick(aimStick, aimKnob, (nx, ny, pull) => {
    if (!player) return;
    mouse.x = player.x + nx * pull * aimMaxDistance();
    mouse.y = player.y + ny * pull * aimMaxDistance();
    if (!mouse.down) mouse.justPressed = true;
    mouse.down = true;
  }, () => {
    mouse.down = false;
  });

  function bindTapButton(el, onStart, onEnd) {
    el.addEventListener('touchstart', (e) => { e.preventDefault(); onStart(); }, { passive: false });
    if (onEnd) el.addEventListener('touchend', (e) => { e.preventDefault(); onEnd(); }, { passive: false });
    el.addEventListener('mousedown', (e) => { e.preventDefault(); onStart(); });
    if (onEnd) el.addEventListener('mouseup', (e) => { e.preventDefault(); onEnd(); });
  }

  bindTapButton(dashButton, () => { keys['Space'] = true; }, () => { keys['Space'] = false; });
  bindTapButton(weaponBtnGuitar, () => { if (player) player.activeWeapon = 'guitar'; });
  bindTapButton(weaponBtnRevolver, () => { if (player) player.activeWeapon = 'revolver'; });

  function updateTouchUi() {
    if (!player) return;
    if (player.id === 'luchi') {
      weaponSwitch.classList.remove('hidden');
      weaponBtnGuitar.classList.toggle('active-weapon', player.activeWeapon === 'guitar');
      weaponBtnRevolver.classList.toggle('active-weapon', player.activeWeapon === 'revolver');
    } else {
      weaponSwitch.classList.add('hidden');
    }
  }

  // ---------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const now = () => performance.now() / 1000;

  let screenShake = { time: 0, magnitude: 0 };
  function triggerShake(magnitude, duration) {
    screenShake.magnitude = Math.max(screenShake.magnitude, magnitude);
    screenShake.time = Math.max(screenShake.time, duration);
  }

  // ---------------------------------------------------------------------
  // Particles (hit sparks, soundwave rings, blood, etc.)
  // ---------------------------------------------------------------------
  class Particle {
    constructor(x, y, vx, vy, life, color, size) {
      this.x = x; this.y = y; this.vx = vx; this.vy = vy;
      this.life = life; this.maxLife = life;
      this.color = color; this.size = size;
    }
    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= 0.92;
      this.vy *= 0.92;
      this.life -= dt;
    }
    get dead() { return this.life <= 0; }
    draw(ctx) {
      const a = clamp(this.life / this.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function spawnBurst(x, y, color, count = 8, speed = 120) {
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(speed * 0.3, speed);
      particles.push(new Particle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, rand(0.25, 0.6), color, rand(2, 5)));
    }
  }

  class Ring {
    constructor(x, y, color, maxRadius, life) {
      this.x = x; this.y = y; this.color = color;
      this.maxRadius = maxRadius; this.life = life; this.maxLife = life;
    }
    update(dt) { this.life -= dt; }
    get dead() { return this.life <= 0; }
    draw(ctx) {
      const t = 1 - clamp(this.life / this.maxLife, 0, 1);
      const r = this.maxRadius * t;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------------
  // Character definitions
  // ---------------------------------------------------------------------
  const CHARACTERS = {
    victor: {
      name: 'Victor', icon: '🎸', color: '#ff2fd8',
      maxHp: 120, maxEnergy: 100, speed: 210,
      weapon: 'guitar-only',
    },
    nani: {
      name: 'Nani', icon: '🗡️', color: '#3fd6ff',
      maxHp: 100, maxEnergy: 110, speed: 260,
      weapon: 'sword',
    },
    luchi: {
      name: 'Luchi', icon: '🐺', color: '#ffd23f',
      maxHp: 110, maxEnergy: 100, speed: 235,
      weapon: 'dual',
    },
  };

  // ---------------------------------------------------------------------
  // Projectile
  // ---------------------------------------------------------------------
  class Projectile {
    constructor(opts) {
      Object.assign(this, {
        x: 0, y: 0, vx: 0, vy: 0, radius: 8, damage: 10, life: 1.2,
        color: '#fff', pierce: 1, knockback: 0, owner: 'player', trail: true,
      }, opts);
      this.hitEnemies = new Set();
    }
    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      if (this.trail && Math.random() < 0.6) {
        particles.push(new Particle(this.x, this.y, rand(-20, 20), rand(-20, 20), 0.2, this.color, this.radius * 0.4));
      }
    }
    get dead() {
      return this.life <= 0 || this.x < -40 || this.x > W + 40 || this.y < -40 || this.y > H + 40;
    }
    draw(ctx) {
      ctx.fillStyle = this.color;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  // ---------------------------------------------------------------------
  // Enemy
  // ---------------------------------------------------------------------
  const ENEMY_TYPES = {
    grunt: { hp: 30, speed: 90, damage: 8, radius: 16, color: '#8a3fff', score: 10 },
    brute: { hp: 70, speed: 60, damage: 16, radius: 24, color: '#ff5a3f', score: 25 },
    runner: { hp: 18, speed: 150, damage: 6, radius: 12, color: '#3fffb0', score: 15 },
  };

  class Enemy {
    constructor(type, x, y) {
      const def = ENEMY_TYPES[type];
      this.type = type;
      this.x = x; this.y = y;
      this.hp = def.hp; this.maxHp = def.hp;
      this.speed = def.speed; this.damage = def.damage;
      this.radius = def.radius; this.color = def.color; this.score = def.score;
      this.knockVx = 0; this.knockVy = 0;
      this.hitFlash = 0;
      this.contactCooldown = 0;
    }
    update(dt, target) {
      const dx = target.x - this.x, dy = target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const kx = this.knockVx, ky = this.knockVy;
      this.x += (dx / d) * this.speed * dt + kx * dt;
      this.y += (dy / d) * this.speed * dt + ky * dt;
      this.knockVx *= 0.88; this.knockVy *= 0.88;
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      this.contactCooldown = Math.max(0, this.contactCooldown - dt);
      this.x = clamp(this.x, this.radius, W - this.radius);
      this.y = clamp(this.y, this.radius, H - this.radius);
    }
    takeDamage(dmg, kx = 0, ky = 0) {
      this.hp -= dmg;
      this.hitFlash = 0.12;
      this.knockVx += kx; this.knockVy += ky;
      spawnBurst(this.x, this.y, this.color, 6, 90);
    }
    get dead() { return this.hp <= 0; }
    draw(ctx) {
      ctx.save();
      ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      // eyes
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(this.x - this.radius * 0.3, this.y - this.radius * 0.2, this.radius * 0.14, 0, Math.PI * 2);
      ctx.arc(this.x + this.radius * 0.3, this.y - this.radius * 0.2, this.radius * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // hp bar
      if (this.hp < this.maxHp) {
        const w = this.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(this.x - w / 2, this.y - this.radius - 10, w, 5);
        ctx.fillStyle = '#ff4f6d';
        ctx.fillRect(this.x - w / 2, this.y - this.radius - 10, w * clamp(this.hp / this.maxHp, 0, 1), 5);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------
  class Player {
    constructor(characterId) {
      const def = CHARACTERS[characterId];
      this.id = characterId;
      this.def = def;
      this.x = W / 2; this.y = H / 2;
      this.radius = 18;
      this.hp = def.maxHp; this.maxHp = def.maxHp;
      this.energy = def.maxEnergy; this.maxEnergy = def.maxEnergy;
      this.speed = def.speed;
      this.facingX = 1; this.facingY = 0;
      this.invuln = 0;
      this.dashCooldown = 0;
      this.dashTime = 0;
      this.attackCooldown = 0;

      // Victor charge state
      this.charge = 0; // 0..1 -> 0..2 tiers beyond
      this.charging = false;

      // Nani melee
      this.meleeSwing = 0;

      // Luchi
      this.activeWeapon = 'guitar'; // 'guitar' | 'revolver'
      this.lifestealActive = true;
      this.lifestealCooldown = 0;
      this.recentBigHit = false;

      this.hitstopTimer = 0;
    }

    get isDashing() { return this.dashTime > 0; }

    takeDamage(dmg) {
      if (this.invuln > 0) return;
      this.hp -= dmg;
      this.invuln = 0.5;
      triggerShake(4, 0.15);
      spawnBurst(this.x, this.y, '#ff4f6d', 10, 140);

      if (this.id === 'luchi') {
        // Big single hit disables lifesteal for a while
        if (dmg >= this.maxHp * 0.18) {
          this.lifestealActive = false;
          this.lifestealCooldown = 4.5;
        }
      }
    }

    heal(amount) {
      this.hp = clamp(this.hp + amount, 0, this.maxHp);
    }

    update(dt) {
      // Movement
      let mx = 0, my = 0;
      if (virtualMove.active) {
        mx = virtualMove.x; my = virtualMove.y;
      } else {
        if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) my += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
      }
      const mlen = Math.hypot(mx, my) || 1;
      mx /= mlen; my /= mlen;

      // Facing towards mouse
      const dx = mouse.x - this.x, dy = mouse.y - this.y;
      const flen = Math.hypot(dx, dy) || 1;
      this.facingX = dx / flen; this.facingY = dy / flen;

      // Dash / dodge
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      if (this.dashTime > 0) {
        this.dashTime -= dt;
        this.x += this.dashDirX * this.dashSpeed * dt;
        this.y += this.dashDirY * this.dashSpeed * dt;
        this.invuln = Math.max(this.invuln, 0.05);
      } else if (keys['Space'] && this.dashCooldown <= 0) {
        const dashDirLen = Math.hypot(mx, my);
        this.dashDirX = dashDirLen > 0.1 ? mx : this.facingX;
        this.dashDirY = dashDirLen > 0.1 ? my : this.facingY;
        this.dashSpeed = this.speed * (this.id === 'nani' ? 4.2 : 3.2);
        this.dashTime = this.id === 'nani' ? 0.22 : 0.16;
        this.dashCooldown = this.id === 'nani' ? 0.55 : 0.9;
        this.invuln = this.dashTime + (this.id === 'nani' ? 0.15 : 0.05);
      } else {
        this.x += mx * this.speed * dt;
        this.y += my * this.speed * dt;
      }
      this.x = clamp(this.x, this.radius, W - this.radius);
      this.y = clamp(this.y, this.radius, H - this.radius);

      this.invuln = Math.max(0, this.invuln - dt);
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      this.energy = clamp(this.energy + 12 * dt, 0, this.maxEnergy);

      // Luchi lifesteal cooldown
      if (this.id === 'luchi') {
        if (!this.lifestealActive) {
          this.lifestealCooldown -= dt;
          if (this.lifestealCooldown <= 0) this.lifestealActive = true;
        }
        if (keys['Digit1']) this.activeWeapon = 'guitar';
        if (keys['Digit2']) this.activeWeapon = 'revolver';
      }

      this.handleAttack(dt);
      this.meleeSwing = Math.max(0, this.meleeSwing - dt);
    }

    handleAttack(dt) {
      if (this.id === 'victor') {
        this.handleGuitarCharge(dt, 'victor');
      } else if (this.id === 'nani') {
        this.handleNani(dt);
      } else if (this.id === 'luchi') {
        if (this.activeWeapon === 'guitar') this.handleGuitarCharge(dt, 'luchi');
        else this.handleRevolver(dt);
      }
    }

    handleGuitarCharge(dt, characterId) {
      if (mouse.down) {
        this.charging = true;
        this.charge = clamp(this.charge + dt / 1.4, 0, 1);
      } else if (this.charging) {
        // release
        this.charging = false;
        this.fireGuitar(this.charge, characterId);
        this.charge = 0;
      }
    }

    fireGuitar(chargeLevel, characterId) {
      if (this.attackCooldown > 0) return;
      let tier = 0;
      if (chargeLevel > 0.85) tier = 2; // MEGA
      else if (chargeLevel > 0.4) tier = 1; // big
      else tier = 0; // small

      const baseDamage = characterId === 'victor' ? 22 : 16;
      const dmgMul = [1, 1.9, 3.4][tier];
      const radiusMul = [1, 1.5, 2.4][tier];
      const speed = 480;
      const pierce = [2, 4, 99][tier];
      const knock = [140, 260, 480][tier];

      this.attackCooldown = tier === 2 ? 0.5 : 0.28;

      projectiles.push(new Projectile({
        x: this.x + this.facingX * 26,
        y: this.y + this.facingY * 26,
        vx: this.facingX * speed,
        vy: this.facingY * speed,
        radius: 10 * radiusMul,
        damage: baseDamage * dmgMul,
        life: 1.0,
        color: tier === 2 ? '#ff2fd8' : tier === 1 ? '#ffd23f' : '#3fd6ff',
        pierce, knockback: knock, owner: 'player',
      }));

      rings.push(new Ring(this.x, this.y, tier === 2 ? '#ff2fd8' : '#3fd6ff', 40 + tier * 40, 0.3));
      spawnBurst(this.x + this.facingX * 20, this.y + this.facingY * 20, '#3fd6ff', 8 + tier * 6, 100 + tier * 60);

      if (tier === 2) {
        triggerShake(14, 0.35);
      } else if (tier === 1) {
        triggerShake(5, 0.15);
      }
    }

    handleNani(dt) {
      if (!mouse.justPressed) return;
      if (this.attackCooldown > 0) return;
      mouse.justPressed = false;

      const meleeRange = 60;
      const targetDist = dist(this.x, this.y, mouse.x, mouse.y);

      if (targetDist <= meleeRange + 30) {
        // Melee strike — higher damage
        this.attackCooldown = 0.28;
        this.meleeSwing = 0.18;
        spawnBurst(this.x + this.facingX * 30, this.y + this.facingY * 30, '#3fd6ff', 10, 140);
        for (const e of enemies) {
          if (dist(this.x, this.y, e.x, e.y) <= meleeRange + e.radius) {
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            e.takeDamage(28, Math.cos(ang) * 260, Math.sin(ang) * 260);
          }
        }
        triggerShake(3, 0.08);
      } else {
        // Ranged energy blade — weaker
        this.attackCooldown = 0.35;
        projectiles.push(new Projectile({
          x: this.x + this.facingX * 22,
          y: this.y + this.facingY * 22,
          vx: this.facingX * 560,
          vy: this.facingY * 560,
          radius: 7,
          damage: 12,
          life: 0.9,
          color: '#3fd6ff',
          pierce: 1,
          knockback: 90,
          owner: 'player',
        }));
      }
    }

    handleRevolver(dt) {
      if (!mouse.down) return;
      if (this.attackCooldown > 0) return;
      this.attackCooldown = 0.22;
      projectiles.push(new Projectile({
        x: this.x + this.facingX * 22,
        y: this.y + this.facingY * 22,
        vx: this.facingX * 720,
        vy: this.facingY * 720,
        radius: 5,
        damage: 14,
        life: 0.8,
        color: '#ffd23f',
        pierce: 1,
        knockback: 60,
        owner: 'player',
        trail: false,
      }));
      spawnBurst(this.x + this.facingX * 20, this.y + this.facingY * 20, '#ffd23f', 4, 60);
    }

    onHitEnemy(dmg) {
      if (this.id === 'luchi' && this.lifestealActive) {
        this.heal(dmg * 0.35);
        spawnBurst(this.x, this.y, '#ff2f5a', 4, 50);
      }
    }

    draw(ctx) {
      ctx.save();
      if (this.invuln > 0 && Math.floor(now() * 20) % 2 === 0) ctx.globalAlpha = 0.5;

      // Body
      ctx.fillStyle = this.def.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();

      // Icon
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.def.icon, this.x, this.y - 2);

      // Weapon direction indicator
      ctx.strokeStyle = this.def.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.x + this.facingX * this.radius, this.y + this.facingY * this.radius);
      ctx.lineTo(this.x + this.facingX * (this.radius + 22), this.y + this.facingY * (this.radius + 22));
      ctx.stroke();

      // Nani melee swing arc
      if (this.id === 'nani' && this.meleeSwing > 0) {
        ctx.strokeStyle = 'rgba(63, 214, 255, 0.7)';
        ctx.lineWidth = 6;
        const ang = Math.atan2(this.facingY, this.facingX);
        ctx.beginPath();
        ctx.arc(this.x, this.y, 62, ang - 0.9, ang + 0.9);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------------
  let state = 'select'; // select | playing | gameover | victory
  let wave = 1;
  let score = 0;
  let spawnTimer = 0;
  let waveEnemiesRemaining = 0;
  let lastTime = null;

  function waveEnemyCount(w) { return 4 + w * 2; }

  function spawnEnemy() {
    const types = ['grunt', 'grunt', 'runner'];
    if (wave >= 3) types.push('brute');
    const type = types[Math.floor(Math.random() * types.length)];
    // Spawn at edge
    const edge = Math.floor(Math.random() * 4);
    let x, y;
    if (edge === 0) { x = rand(0, W); y = -30; }
    else if (edge === 1) { x = rand(0, W); y = H + 30; }
    else if (edge === 2) { x = -30; y = rand(0, H); }
    else { x = W + 30; y = rand(0, H); }
    enemies.push(new Enemy(type, x, y));
  }

  function startGame(characterId) {
    player = new Player(characterId);
    enemies = [];
    projectiles = [];
    particles = [];
    rings = [];
    wave = 1;
    score = 0;
    waveEnemiesRemaining = waveEnemyCount(wave);
    spawnTimer = 0;
    state = 'playing';
    characterSelect.classList.add('hidden');
    overlayMessage.classList.add('hidden');
    hud.classList.remove('hidden');
    if (player.id === 'victor') {
      chargeMeter.classList.remove('hidden');
      chargeLabel.textContent = 'Schallwelle';
    } else if (player.id === 'luchi') {
      chargeMeter.classList.remove('hidden');
      chargeLabel.textContent = 'Schallwelle (Gitarre)';
    } else {
      chargeMeter.classList.add('hidden');
    }
    if (isTouchDevice) touchControls.classList.remove('hidden');
    updateTouchUi();
    lastTime = null;
  }

  function endGame(won) {
    state = won ? 'victory' : 'gameover';
    overlayMessage.classList.remove('hidden');
    overlayTitle.textContent = won ? '🏆 SIEG!' : '💀 GAME OVER';
    overlaySubtitle.textContent = won
      ? `Du hast alle Wellen überlebt! Punkte: ${score}`
      : `Punkte: ${score} — Welle ${wave}`;
    touchControls.classList.add('hidden');
  }

  overlayBtn.addEventListener('click', () => {
    overlayMessage.classList.add('hidden');
    hud.classList.add('hidden');
    chargeMeter.classList.add('hidden');
    touchControls.classList.add('hidden');
    characterSelect.classList.remove('hidden');
    state = 'select';
  });

  document.querySelectorAll('.character-card').forEach((card) => {
    const btn = card.querySelector('.select-btn');
    const pick = () => startGame(card.dataset.character);
    btn.addEventListener('click', pick);
    card.addEventListener('dblclick', pick);
  });

  // ---------------------------------------------------------------------
  // Update loop
  // ---------------------------------------------------------------------
  function updateGame(dt) {
    player.update(dt);

    // Guitar attack for Victor / Luchi happens via charge; contact damage from enemies:
    for (const e of enemies) {
      e.update(dt, player);
      if (e.contactCooldown <= 0 && dist(e.x, e.y, player.x, player.y) < e.radius + player.radius) {
        player.takeDamage(e.damage);
        e.contactCooldown = 0.6;
      }
    }

    // Projectiles vs enemies
    for (const p of projectiles) {
      p.update(dt);
      if (p.owner !== 'player') continue;
      for (const e of enemies) {
        if (p.hitEnemies.has(e)) continue;
        if (dist(p.x, p.y, e.x, e.y) < p.radius + e.radius) {
          const ang = Math.atan2(e.y - p.y, e.x - p.x);
          e.takeDamage(p.damage, Math.cos(ang) * p.knockback, Math.sin(ang) * p.knockback);
          player.onHitEnemy(p.damage);
          p.hitEnemies.add(e);
          p.pierce -= 1;
          if (p.pierce <= 0) p.life = 0;
        }
      }
    }
    projectiles = projectiles.filter((p) => !p.dead);

    // Remove dead enemies, award score
    const before = enemies.length;
    for (const e of enemies) {
      if (e.dead) {
        score += e.score;
        spawnBurst(e.x, e.y, e.color, 14, 160);
      }
    }
    enemies = enemies.filter((e) => !e.dead);
    const killed = before - enemies.length;
    if (killed > 0) waveEnemiesRemaining -= killed;

    // Spawning
    spawnTimer -= dt;
    const maxAlive = 3 + wave;
    if (spawnTimer <= 0 && enemies.length < maxAlive && waveEnemiesRemaining > enemies.length) {
      spawnEnemy();
      spawnTimer = Math.max(0.35, 1.1 - wave * 0.05);
    }

    // Wave complete?
    if (waveEnemiesRemaining <= 0 && enemies.length === 0) {
      wave += 1;
      if (wave > 8) {
        endGame(true);
        return;
      }
      waveEnemiesRemaining = waveEnemyCount(wave);
      player.heal(player.maxHp * 0.15);
      triggerShake(6, 0.2);
    }

    // Particles / rings
    particles.forEach((pt) => pt.update(dt));
    particles = particles.filter((pt) => !pt.dead);
    rings.forEach((r) => r.update(dt));
    rings = rings.filter((r) => !r.dead);

    if (player.hp <= 0) {
      endGame(false);
    }

    mouse.justPressed = false;
  }

  // ---------------------------------------------------------------------
  // Draw loop
  // ---------------------------------------------------------------------
  function drawGrid() {
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    const step = 40;
    for (let x = 0; x < W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  function drawGame() {
    ctx.save();
    if (screenShake.time > 0) {
      const m = screenShake.magnitude * (screenShake.time / 0.35 > 1 ? 1 : screenShake.time / 0.35);
      ctx.translate(rand(-m, m), rand(-m, m));
    }

    ctx.clearRect(-40, -40, W + 80, H + 80);
    ctx.fillStyle = '#151223';
    ctx.fillRect(-40, -40, W + 80, H + 80);
    drawGrid();

    rings.forEach((r) => r.draw(ctx));
    enemies.forEach((e) => e.draw(ctx));
    projectiles.forEach((p) => p.draw(ctx));
    particles.forEach((pt) => pt.draw(ctx));
    if (player) player.draw(ctx);

    ctx.restore();
  }

  function updateHud() {
    if (!player) return;
    hpFill.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;
    energyFill.style.width = `${clamp((player.energy / player.maxEnergy) * 100, 0, 100)}%`;
    waveInfo.textContent = `Welle ${wave}`;
    scoreInfo.textContent = `Punkte: ${score}`;

    if (player.id === 'victor') {
      weaponInfo.textContent = '🎸 Epische Gitarre';
    } else if (player.id === 'nani') {
      weaponInfo.textContent = '🗡️ Schwert';
    } else if (player.id === 'luchi') {
      weaponInfo.textContent = player.activeWeapon === 'guitar' ? '🎸 Gitarre (1/2 wechseln)' : '🔫 Revolver (1/2 wechseln)';
    }

    if (player.id === 'luchi') {
      lifestealStatus.classList.remove('hidden');
      if (player.lifestealActive) {
        lifestealStatus.textContent = '🩸 Lebensraub aktiv';
        lifestealStatus.style.opacity = '1';
      } else {
        lifestealStatus.textContent = '⚠️ Lebensraub deaktiviert!';
        lifestealStatus.style.opacity = '0.85';
        lifestealStatus.style.background = 'rgba(255,80,0,0.3)';
        lifestealStatus.style.borderColor = '#ff5000';
      }
    } else {
      lifestealStatus.classList.add('hidden');
    }

    if (player.id === 'victor' || (player.id === 'luchi' && player.activeWeapon === 'guitar')) {
      chargeMeter.classList.remove('hidden');
      chargeFill.style.width = `${player.charge * 100}%`;
      chargeLabel.textContent = player.charge > 0.85 ? 'MEGA-SCHALLWELLE!' : player.charge > 0.4 ? 'Große Schallwelle' : 'Schallwelle';
    } else {
      chargeMeter.classList.add('hidden');
    }

    updateTouchUi();
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (lastTime === null) lastTime = ts;
    let dt = (ts - lastTime) / 1000;
    lastTime = ts;
    dt = Math.min(dt, 0.05);

    if (screenShake.time > 0) screenShake.time = Math.max(0, screenShake.time - dt);
    else screenShake.magnitude = 0;

    if (state === 'playing') {
      updateGame(dt);
      updateHud();
    }
    drawGame();
  }

  requestAnimationFrame(loop);
})();
