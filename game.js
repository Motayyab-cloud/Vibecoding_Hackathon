/**
 * DINO RUN – CLASSIC
 * Complete standalone HTML5 Canvas 2D Endless Runner.
 * Minimalist retro monochrome aesthetic inspired by the classic Chrome Dino.
 */

(() => {
  'use strict';

  // ==========================================================================
  // CONFIGURATION & CONSTANTS
  // ==========================================================================
  const CONFIG = {
    canvas: {
      virtualWidth: 800,
      virtualHeight: 260,
      groundY: 215,
    },
    physics: {
      gravity: 1900,         // px/s^2
      jumpVelocity: -640,    // px/s
      jumpShortFactor: 0.45, // velocity multiplier on early jump release
      duckFallBoost: 1400,   // extra downward acceleration when ducking in midair
    },
    speed: {
      initial: 380,          // px/s
      max: 920,              // px/s
      acceleration: 4.8,     // speed increase per 100 points
    },
    score: {
      rate: 10,              // score points per second at initial speed
      milestoneInterval: 100,
    },
    dayNight: {
      cycleScore: 700,       // points per day/night half-cycle
      transitionDuration: 1.2, // seconds
    },
    storageKeys: {
      bestScore: 'dino_best_score',
      soundEnabled: 'dino_sound_enabled',
    },
  };

  // Game States
  const STATE = {
    READY: 'READY',
    RUNNING: 'RUNNING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER',
  };

  // ==========================================================================
  // RETRO SYNTHESIZER (WEB AUDIO API)
  // ==========================================================================
  class RetroAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.initFromStorage();
    }

    initFromStorage() {
      try {
        const saved = localStorage.getItem(CONFIG.storageKeys.soundEnabled);
        if (saved !== null) {
          this.enabled = saved === 'true';
        }
      } catch (e) {
        this.enabled = true;
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      try {
        localStorage.setItem(CONFIG.storageKeys.soundEnabled, String(this.enabled));
      } catch (e) {
        // localStorage may be disabled
      }
      return this.enabled;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.ctx = new AudioContextClass();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    playJump() {
      if (!this.enabled) return;
      this.ensureContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.09);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.1);
    }

    playScoreMilestone() {
      if (!this.enabled) return;
      this.ensureContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      
      // Two-tone arpeggio
      const playTone = (freq, start, duration) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.09, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.01);
      };

      playTone(880, now, 0.08);        // A5
      playTone(1174.66, now + 0.09, 0.14); // D6
    }

    playHit() {
      if (!this.enabled) return;
      this.ensureContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.22);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.23);
    }
  }

  // ==========================================================================
  // INPUT CONTROLLER
  // ==========================================================================
  class InputController {
    constructor(game) {
      this.game = game;
      this.keys = {
        jump: false,
        duck: false,
      };

      this.setupKeyboard();
      this.setupTouch();
      this.setupButtons();
      this.setupVisibility();
    }

    setupKeyboard() {
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;

        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          this.handleJumpPress();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          this.handleDuckPress(true);
        } else if (e.code === 'KeyP') {
          e.preventDefault();
          this.game.togglePause();
        } else if (e.code === 'KeyM') {
          e.preventDefault();
          this.game.toggleSound();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          this.handleJumpRelease();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          this.handleDuckPress(false);
        }
      });
    }

    setupTouch() {
      const canvasContainer = document.getElementById('canvasContainer');
      const mobileJumpBtn = document.getElementById('mobileJumpBtn');
      const mobileDuckBtn = document.getElementById('mobileDuckBtn');

      // Tapping the canvas acts as Jump / Start / Restart
      if (canvasContainer) {
        canvasContainer.addEventListener('pointerdown', (e) => {
          // If clicking an overlay button, let button handle it
          if (e.target.tagName === 'BUTTON') return;
          this.handleJumpPress();
        }, { passive: true });

        canvasContainer.addEventListener('pointerup', () => {
          this.handleJumpRelease();
        }, { passive: true });
      }

      // Mobile jump pad
      if (mobileJumpBtn) {
        mobileJumpBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          mobileJumpBtn.classList.add('active');
          this.handleJumpPress();
        });

        const releaseJump = (e) => {
          e.preventDefault();
          mobileJumpBtn.classList.remove('active');
          this.handleJumpRelease();
        };
        mobileJumpBtn.addEventListener('pointerup', releaseJump);
        mobileJumpBtn.addEventListener('pointercancel', releaseJump);
        mobileJumpBtn.addEventListener('pointerleave', releaseJump);
      }

      // Mobile duck pad
      if (mobileDuckBtn) {
        mobileDuckBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          mobileDuckBtn.classList.add('active');
          this.handleDuckPress(true);
        });

        const releaseDuck = (e) => {
          e.preventDefault();
          mobileDuckBtn.classList.remove('active');
          this.handleDuckPress(false);
        };
        mobileDuckBtn.addEventListener('pointerup', releaseDuck);
        mobileDuckBtn.addEventListener('pointercancel', releaseDuck);
        mobileDuckBtn.addEventListener('pointerleave', releaseDuck);
      }
    }

    setupButtons() {
      const startBtn = document.getElementById('startBtn');
      const resumeBtn = document.getElementById('resumeBtn');
      const restartBtn = document.getElementById('restartBtn');
      const soundBtn = document.getElementById('soundToggleBtn');
      const pauseBtn = document.getElementById('pauseToggleBtn');

      if (startBtn) {
        startBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.game.start();
        });
      }

      if (resumeBtn) {
        resumeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.game.togglePause();
        });
      }

      if (restartBtn) {
        restartBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.game.restart();
        });
      }

      if (soundBtn) {
        soundBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.game.toggleSound();
        });
      }

      if (pauseBtn) {
        pauseBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.game.togglePause();
        });
      }
    }

    setupVisibility() {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.game.state === STATE.RUNNING) {
          this.game.pause();
        }
      });
    }

    handleJumpPress() {
      if (this.game.state === STATE.READY) {
        this.game.start();
        return;
      }
      if (this.game.state === STATE.GAME_OVER) {
        this.game.restart();
        return;
      }
      if (this.game.state === STATE.PAUSED) {
        this.game.resume();
        return;
      }

      this.keys.jump = true;
      if (this.game.state === STATE.RUNNING) {
        this.game.dino.jump();
      }
    }

    handleJumpRelease() {
      this.keys.jump = false;
      if (this.game.state === STATE.RUNNING) {
        this.game.dino.endJumpEarly();
      }
    }

    handleDuckPress(isDucking) {
      this.keys.duck = isDucking;
      if (this.game.state === STATE.RUNNING) {
        this.game.dino.setDuck(isDucking);
      }
    }
  }

  // ==========================================================================
  // PIXEL ART SPRITES RENDERER
  // ==========================================================================
  const Sprites = {
    /**
     * Draw classic standing/running Dinosaur
     */
    drawDino(ctx, x, y, frame, isDucking, isCrashed, color) {
      ctx.fillStyle = color;

      if (isDucking) {
        // Ducking Dino (Width: ~58, Height: ~30)
        // Body / Tail
        ctx.fillRect(x + 0, y + 10, 36, 12);
        ctx.fillRect(x + 8, y + 6, 26, 6);
        ctx.fillRect(x + 2, y + 12, 10, 10);
        // Head / Snout
        ctx.fillRect(x + 34, y + 4, 22, 14);
        ctx.fillRect(x + 40, y + 0, 14, 6);
        ctx.fillRect(x + 50, y + 8, 8, 8);
        // Eye (empty cutout)
        ctx.clearRect(x + 42, y + 4, 3, 3);
        if (isCrashed) {
          // Crash pupil
          ctx.fillRect(x + 43, y + 5, 2, 2);
        }

        // Tiny ducking arm
        ctx.fillRect(x + 36, y + 18, 6, 3);

        // Legs
        if (isCrashed) {
          ctx.fillRect(x + 14, y + 22, 5, 8);
          ctx.fillRect(x + 28, y + 22, 5, 8);
        } else if (frame === 0) {
          ctx.fillRect(x + 14, y + 22, 5, 8);
          ctx.fillRect(x + 14, y + 27, 8, 3);
          ctx.fillRect(x + 28, y + 22, 5, 5);
        } else {
          ctx.fillRect(x + 14, y + 22, 5, 5);
          ctx.fillRect(x + 28, y + 22, 5, 8);
          ctx.fillRect(x + 28, y + 27, 8, 3);
        }
        return;
      }

      // Standing Dino (Width: 44, Height: 47)
      // Head
      ctx.fillRect(x + 22, y + 0, 20, 16);
      ctx.fillRect(x + 24, y + 0, 18, 4);
      ctx.fillRect(x + 34, y + 10, 10, 4); // snout tip
      ctx.fillRect(x + 22, y + 14, 14, 4);

      // Eye
      ctx.clearRect(x + 26, y + 3, 3, 4);
      if (isCrashed) {
        // Shock / dead eye
        ctx.fillRect(x + 27, y + 4, 2, 2);
      }

      // Body & Back
      ctx.fillRect(x + 12, y + 16, 20, 18);
      ctx.fillRect(x + 6, y + 18, 8, 14);
      ctx.fillRect(x + 0, y + 20, 8, 10);
      ctx.fillRect(x + 0, y + 24, 4, 4);

      // Little Arms
      ctx.fillRect(x + 30, y + 22, 6, 2);
      ctx.fillRect(x + 34, y + 24, 2, 4);

      // Legs / Feet
      if (isCrashed) {
        // Both legs frozen
        ctx.fillRect(x + 14, y + 34, 4, 11);
        ctx.fillRect(x + 14, y + 43, 7, 3);
        ctx.fillRect(x + 24, y + 34, 4, 11);
        ctx.fillRect(x + 24, y + 43, 7, 3);
      } else if (frame === 'jump') {
        // Jumping legs (one slightly back, one forward)
        ctx.fillRect(x + 12, y + 34, 4, 9);
        ctx.fillRect(x + 10, y + 41, 6, 3);
        ctx.fillRect(x + 24, y + 34, 4, 11);
        ctx.fillRect(x + 24, y + 43, 7, 3);
      } else if (frame === 0) {
        // Run frame 0: Left leg down, Right leg raised
        ctx.fillRect(x + 14, y + 34, 4, 11);
        ctx.fillRect(x + 14, y + 43, 7, 3);
        ctx.fillRect(x + 24, y + 34, 4, 6);
      } else {
        // Run frame 1: Left leg raised, Right leg down
        ctx.fillRect(x + 14, y + 34, 4, 6);
        ctx.fillRect(x + 24, y + 34, 4, 11);
        ctx.fillRect(x + 24, y + 43, 7, 3);
      }
    },

    /**
     * Draw Cactus (Small, Large, Clusters)
     */
    drawCactus(ctx, x, y, width, height, type, color) {
      ctx.fillStyle = color;

      if (type === 'small-single') {
        // Trunk
        ctx.fillRect(x + 5, y + 0, 6, height);
        // Left arm
        ctx.fillRect(x + 0, y + 8, 5, 4);
        ctx.fillRect(x + 0, y + 4, 3, 8);
        // Right arm
        ctx.fillRect(x + 11, y + 12, 5, 4);
        ctx.fillRect(x + 13, y + 8, 3, 8);
      } else if (type === 'small-double') {
        // Cactus 1
        ctx.fillRect(x + 4, y + 2, 5, height - 2);
        ctx.fillRect(x + 0, y + 10, 4, 3);
        ctx.fillRect(x + 0, y + 6, 3, 7);
        ctx.fillRect(x + 9, y + 12, 4, 3);
        ctx.fillRect(x + 11, y + 8, 3, 7);
        // Cactus 2
        ctx.fillRect(x + 20, y + 0, 5, height);
        ctx.fillRect(x + 16, y + 8, 4, 3);
        ctx.fillRect(x + 16, y + 4, 3, 7);
        ctx.fillRect(x + 25, y + 14, 4, 3);
        ctx.fillRect(x + 27, y + 10, 3, 7);
      } else if (type === 'small-triple') {
        // 3 mini cacti
        for (let i = 0; i < 3; i++) {
          const ox = x + i * 14;
          ctx.fillRect(ox + 4, y + (i === 1 ? 0 : 4), 4, height - (i === 1 ? 0 : 4));
          ctx.fillRect(ox + 1, y + 10, 3, 3);
          ctx.fillRect(ox + 1, y + 7, 2, 6);
          ctx.fillRect(ox + 8, y + 12, 3, 3);
          ctx.fillRect(ox + 9, y + 9, 2, 6);
        }
      } else if (type === 'large-single') {
        // Large cactus (width ~24, height ~48)
        ctx.fillRect(x + 8, y + 0, 8, height);
        // Left branch
        ctx.fillRect(x + 0, y + 12, 8, 6);
        ctx.fillRect(x + 0, y + 6, 5, 12);
        // Right branch
        ctx.fillRect(x + 16, y + 18, 8, 6);
        ctx.fillRect(x + 19, y + 10, 5, 14);
      } else if (type === 'large-double') {
        // Two large cacti
        // Cactus 1
        ctx.fillRect(x + 6, y + 2, 7, height - 2);
        ctx.fillRect(x + 0, y + 12, 6, 5);
        ctx.fillRect(x + 0, y + 6, 4, 11);
        ctx.fillRect(x + 13, y + 16, 6, 5);
        ctx.fillRect(x + 15, y + 11, 4, 10);
        // Cactus 2
        ctx.fillRect(x + 28, y + 0, 7, height);
        ctx.fillRect(x + 22, y + 10, 6, 5);
        ctx.fillRect(x + 22, y + 5, 4, 10);
        ctx.fillRect(x + 35, y + 18, 6, 5);
        ctx.fillRect(x + 37, y + 12, 4, 11);
      }
    },

    /**
     * Draw Flying Bird (Pterodactyl) with flapping wings
     */
    drawBird(ctx, x, y, wingFrame, color) {
      ctx.fillStyle = color;

      // Head & Beak
      ctx.fillRect(x + 0, y + 14, 12, 4);   // Beak
      ctx.fillRect(x + 8, y + 10, 10, 8);   // Head
      ctx.clearRect(x + 12, y + 12, 2, 2); // Eye

      // Body & Tail
      ctx.fillRect(x + 16, y + 12, 18, 6);  // Torso
      ctx.fillRect(x + 32, y + 14, 8, 3);   // Tail

      // Wings (Frame 0 = Wing Up, Frame 1 = Wing Down)
      if (wingFrame === 0) {
        // Wings pointed UP
        ctx.fillRect(x + 18, y + 2, 8, 12);
        ctx.fillRect(x + 22, y + 0, 6, 4);
        ctx.fillRect(x + 14, y + 6, 6, 8);
      } else {
        // Wings pointed DOWN
        ctx.fillRect(x + 18, y + 16, 8, 14);
        ctx.fillRect(x + 22, y + 24, 6, 8);
        ctx.fillRect(x + 14, y + 16, 6, 8);
      }
    },

    /**
     * Draw Cloud
     */
    drawCloud(ctx, x, y, color) {
      ctx.fillStyle = color;
      // Pixel cloud composition (Width: 46, Height: 14)
      ctx.fillRect(x + 12, y + 0, 18, 4);
      ctx.fillRect(x + 6, y + 4, 28, 4);
      ctx.fillRect(x + 0, y + 8, 42, 4);
      ctx.fillRect(x + 2, y + 12, 38, 2);
    },

    /**
     * Draw Moon and Stars for night mode
     */
    drawNightSky(ctx, alpha, color) {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.fillStyle = color;

      // Crescent Moon at top right (X: 720, Y: 40)
      const mx = 720;
      const my = 40;
      ctx.fillRect(mx + 6, my + 0, 12, 2);
      ctx.fillRect(mx + 4, my + 2, 16, 2);
      ctx.fillRect(mx + 2, my + 4, 18, 14);
      ctx.fillRect(mx + 4, my + 18, 16, 2);
      ctx.fillRect(mx + 6, my + 20, 12, 2);

      // Stars
      const stars = [
        [120, 45], [210, 65], [310, 35], [440, 50],
        [520, 30], [610, 60], [660, 42], [770, 70]
      ];
      for (const [sx, sy] of stars) {
        ctx.fillRect(sx, sy, 2, 2);
      }

      ctx.restore();
    }
  };

  // ==========================================================================
  // GAME ENTITIES
  // ==========================================================================

  /**
   * Dinosaur Player
   */
  class Dinosaur {
    constructor(game) {
      this.game = game;
      this.reset();
    }

    reset() {
      this.width = 44;
      this.height = 47;
      this.x = 52;
      this.groundY = CONFIG.canvas.groundY - this.height;
      this.y = this.groundY;
      this.vy = 0;
      this.isJumping = false;
      this.isDucking = false;
      this.isCrashed = false;

      // Animation
      this.animTimer = 0;
      this.animFrame = 0;
      this.animInterval = 0.09; // seconds per run frame
    }

    jump() {
      if (this.isCrashed) return;
      if (!this.isJumping && this.y >= this.groundY - 1) {
        this.vy = CONFIG.physics.jumpVelocity;
        this.isJumping = true;
        this.game.audio.playJump();
      }
    }

    endJumpEarly() {
      // Cut jump short if player released jump button early on the way up
      if (this.isJumping && this.vy < -150) {
        this.vy *= CONFIG.physics.jumpShortFactor;
      }
    }

    setDuck(ducking) {
      if (this.isCrashed) return;
      this.isDucking = ducking;

      if (this.isDucking) {
        this.width = 58;
        this.height = 30;
      } else {
        this.width = 44;
        this.height = 47;
      }

      // Fast fall if ducking in air
      if (ducking && this.isJumping) {
        this.vy += 300;
      }
    }

    update(dt) {
      if (this.isCrashed) return;

      // Gravity and fast-fall physics
      let currentGravity = CONFIG.physics.gravity;
      if (this.isDucking && this.isJumping) {
        currentGravity += CONFIG.physics.duckFallBoost;
      }

      if (this.isJumping || this.y < this.groundY) {
        this.vy += currentGravity * dt;
        this.y += this.vy * dt;

        // Ground collision
        const currentGroundY = CONFIG.canvas.groundY - this.height;
        if (this.y >= currentGroundY) {
          this.y = currentGroundY;
          this.vy = 0;
          this.isJumping = false;
        }
      } else {
        this.y = CONFIG.canvas.groundY - this.height;
      }

      // Leg step animation
      this.animTimer += dt;
      if (this.animTimer >= this.animInterval) {
        this.animTimer = 0;
        this.animFrame = (this.animFrame + 1) % 2;
      }
    }

    draw(ctx, color) {
      let frame = this.animFrame;
      if (this.isJumping) {
        frame = 'jump';
      }
      Sprites.drawDino(ctx, this.x, this.y, frame, this.isDucking, this.isCrashed, color);
    }

    getHitbox() {
      // Slightly inset hitbox for fair retro gameplay
      const padX = 4;
      const padY = 3;
      return {
        x: this.x + padX,
        y: this.y + padY,
        w: this.width - padX * 2,
        h: this.height - padY * 2,
      };
    }
  }

  /**
   * Obstacle Manager (Cactus & Birds)
   */
  class ObstacleManager {
    constructor(game) {
      this.game = game;
      this.obstacles = [];
      this.spawnTimer = 0;
      this.minSpawnDistance = 280;
    }

    reset() {
      this.obstacles = [];
      this.spawnTimer = 1.2; // initial grace period
    }

    update(dt, speed, score) {
      // Spawn timer countdown
      this.spawnTimer -= dt;

      // Check if distance to last obstacle is sufficient
      let canSpawn = false;
      if (this.obstacles.length === 0) {
        canSpawn = this.spawnTimer <= 0;
      } else {
        const last = this.obstacles[this.obstacles.length - 1];
        const distance = CONFIG.canvas.virtualWidth - (last.x + last.width);
        const dynamicMinDistance = Math.max(
          this.minSpawnDistance,
          speed * 0.44 + (Math.random() * 120)
        );
        canSpawn = this.spawnTimer <= 0 && distance >= dynamicMinDistance;
      }

      if (canSpawn) {
        this.spawnObstacle(speed, score);
        // Next spawn random delay based on speed
        this.spawnTimer = 0.5 + Math.random() * 0.8;
      }

      // Update existing obstacles
      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const obs = this.obstacles[i];
        obs.x -= speed * dt;

        // Bird wing flap animation
        if (obs.isBird) {
          obs.wingTimer += dt;
          if (obs.wingTimer >= 0.15) {
            obs.wingTimer = 0;
            obs.wingFrame = (obs.wingFrame + 1) % 2;
          }
        }

        // Remove offscreen
        if (obs.x + obs.width < -10) {
          this.obstacles.splice(i, 1);
        }
      }
    }

    spawnObstacle(speed, score) {
      // Allow birds only after score 140
      const allowBirds = score >= 140;
      const isBird = allowBirds && Math.random() < 0.32;

      if (isBird) {
        // Birds have 3 altitude levels:
        // 0: Low (Y ~ 172) - Dino must jump over
        // 1: Mid (Y ~ 140) - Dino must duck under (or jump if timed high)
        // 2: High (Y ~ 100) - Flies overhead safely
        const altitudes = [172, 140, 102];
        const altIndex = Math.floor(Math.random() * altitudes.length);
        const y = altitudes[altIndex];

        this.obstacles.push({
          x: CONFIG.canvas.virtualWidth + 10,
          y: y,
          width: 40,
          height: 30,
          isBird: true,
          wingFrame: 0,
          wingTimer: 0,
        });
      } else {
        // Cactus types
        const types = [
          { type: 'small-single', w: 16, h: 35 },
          { type: 'small-double', w: 32, h: 35 },
          { type: 'small-triple', w: 48, h: 35 },
          { type: 'large-single', w: 24, h: 48 },
          { type: 'large-double', w: 44, h: 48 },
        ];

        // Higher chance of clusters at higher scores
        let allowedTypes = types.slice(0, 2);
        if (score > 100) allowedTypes = types.slice(0, 4);
        if (score > 300) allowedTypes = types;

        const choice = allowedTypes[Math.floor(Math.random() * allowedTypes.length)];
        const y = CONFIG.canvas.groundY - choice.h;

        this.obstacles.push({
          x: CONFIG.canvas.virtualWidth + 10,
          y: y,
          width: choice.w,
          height: choice.h,
          isBird: false,
          cactusType: choice.type,
        });
      }
    }

    draw(ctx, color) {
      for (const obs of this.obstacles) {
        if (obs.isBird) {
          Sprites.drawBird(ctx, obs.x, obs.y, obs.wingFrame, color);
        } else {
          Sprites.drawCactus(ctx, obs.x, obs.y, obs.width, obs.height, obs.cactusType, color);
        }
      }
    }

    checkCollision(dinoHitbox) {
      for (const obs of this.obstacles) {
        let obsHitbox;
        if (obs.isBird) {
          obsHitbox = {
            x: obs.x + 4,
            y: obs.y + 4,
            w: obs.width - 8,
            h: obs.height - 8,
          };
        } else {
          obsHitbox = {
            x: obs.x + 3,
            y: obs.y + 2,
            w: obs.width - 6,
            h: obs.height - 2,
          };
        }

        // AABB check
        if (
          dinoHitbox.x < obsHitbox.x + obsHitbox.w &&
          dinoHitbox.x + dinoHitbox.w > obsHitbox.x &&
          dinoHitbox.y < obsHitbox.y + obsHitbox.h &&
          dinoHitbox.y + dinoHitbox.h > obsHitbox.y
        ) {
          return true;
        }
      }
      return false;
    }
  }

  /**
   * Environment Manager (Clouds & Ground)
   */
  class Environment {
    constructor() {
      this.groundX = 0;
      this.clouds = [];
      this.groundDetails = [];
      this.init();
    }

    init() {
      this.groundX = 0;
      this.clouds = [
        { x: 120, y: 55, speedMul: 0.18 },
        { x: 380, y: 35, speedMul: 0.15 },
        { x: 620, y: 65, speedMul: 0.20 },
      ];

      // Procedural terrain bumps and cracks along the ground line
      this.groundDetails = [];
      for (let x = 0; x < CONFIG.canvas.virtualWidth * 2; x += 18 + Math.floor(Math.random() * 24)) {
        this.groundDetails.push({
          x: x,
          width: 2 + Math.floor(Math.random() * 4),
          offsetY: Math.random() > 0.5 ? 2 : 4,
        });
      }
    }

    reset() {
      this.init();
    }

    update(dt, speed) {
      // Ground scroll
      this.groundX = (this.groundX - speed * dt) % CONFIG.canvas.virtualWidth;

      // Scroll terrain bumps
      for (const bump of this.groundDetails) {
        bump.x -= speed * dt;
        if (bump.x < -10) {
          bump.x += CONFIG.canvas.virtualWidth * 1.5 + Math.random() * 60;
        }
      }

      // Clouds move at a fraction of game speed (parallax)
      for (const cloud of this.clouds) {
        cloud.x -= Math.max(35, speed * cloud.speedMul) * dt;
        if (cloud.x < -60) {
          cloud.x = CONFIG.canvas.virtualWidth + 20 + Math.random() * 120;
          cloud.y = 30 + Math.random() * 50;
        }
      }
    }

    draw(ctx, color) {
      ctx.fillStyle = color;

      // Clouds
      for (const cloud of this.clouds) {
        Sprites.drawCloud(ctx, cloud.x, cloud.y, color);
      }

      // Continuous Ground Line (2px)
      const gy = CONFIG.canvas.groundY;
      ctx.fillRect(0, gy, CONFIG.canvas.virtualWidth, 2);

      // Ground bumps/dots
      for (const bump of this.groundDetails) {
        if (bump.x >= 0 && bump.x <= CONFIG.canvas.virtualWidth) {
          ctx.fillRect(bump.x, gy + bump.offsetY, bump.width, 1);
        }
      }
    }
  }

  // ==========================================================================
  // CORE GAME ENGINE
  // ==========================================================================
  class Game {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      
      this.state = STATE.READY;
      this.speed = CONFIG.speed.initial;
      this.score = 0;
      this.bestScore = 0;
      this.lastTimestamp = 0;
      this.scoreAccumulator = 0;

      // Milestone flashing
      this.isFlashingScore = false;
      this.flashTimer = 0;
      this.flashCount = 0;

      // Day / Night transition
      this.isNightMode = false;
      this.nightTransition = 0; // 0 to 1

      // Components
      this.audio = new RetroAudio();
      this.dino = new Dinosaur(this);
      this.obstacles = new ObstacleManager(this);
      this.environment = new Environment();
      this.input = new InputController(this);

      // DOM Elements Cache
      this.ui = {
        currentScore: document.getElementById('currentScoreValue'),
        bestScore: document.getElementById('bestScoreValue'),
        finalScore: document.getElementById('finalScoreValue'),
        finalBest: document.getElementById('finalBestValue'),
        readyOverlay: document.getElementById('readyOverlay'),
        pauseOverlay: document.getElementById('pauseOverlay'),
        gameOverOverlay: document.getElementById('gameOverOverlay'),
        soundBtn: document.getElementById('soundToggleBtn'),
        pauseBtn: document.getElementById('pauseToggleBtn'),
      };

      this.loadBestScore();
      this.updateSoundButtonUI();
      this.setupDprScaling();

      // Start the single unified render loop
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    loadBestScore() {
      try {
        const saved = localStorage.getItem(CONFIG.storageKeys.bestScore);
        if (saved) {
          this.bestScore = parseInt(saved, 10) || 0;
        }
      } catch (e) {
        this.bestScore = 0;
      }
      this.updateScoreUI();
    }

    saveBestScore() {
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
        try {
          localStorage.setItem(CONFIG.storageKeys.bestScore, String(this.bestScore));
        } catch (e) {
          // ignore storage error
        }
      }
    }

    setupDprScaling() {
      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.round(CONFIG.canvas.virtualWidth * dpr);
        this.canvas.height = Math.round(CONFIG.canvas.virtualHeight * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.ctx.imageSmoothingEnabled = false;
      };

      window.addEventListener('resize', resize);
      resize();
    }

    updateSoundButtonUI() {
      if (this.ui.soundBtn) {
        this.ui.soundBtn.textContent = `SOUND: ${this.audio.enabled ? 'ON' : 'OFF'}`;
        this.ui.soundBtn.setAttribute('aria-pressed', String(this.audio.enabled));
      }
    }

    toggleSound() {
      const isEnabled = this.audio.toggle();
      this.updateSoundButtonUI();
    }

    start() {
      if (this.state === STATE.READY || this.state === STATE.GAME_OVER) {
        this.resetGame();
        this.state = STATE.RUNNING;
        this.setOverlay(null);
        if (this.ui.pauseBtn) this.ui.pauseBtn.disabled = false;
      }
    }

    restart() {
      this.resetGame();
      this.state = STATE.RUNNING;
      this.setOverlay(null);
      if (this.ui.pauseBtn) this.ui.pauseBtn.disabled = false;
    }

    pause() {
      if (this.state === STATE.RUNNING) {
        this.state = STATE.PAUSED;
        this.setOverlay(this.ui.pauseOverlay);
        if (this.ui.pauseBtn) this.ui.pauseBtn.textContent = 'RESUME';
      }
    }

    resume() {
      if (this.state === STATE.PAUSED) {
        this.state = STATE.RUNNING;
        this.lastTimestamp = performance.now();
        this.setOverlay(null);
        if (this.ui.pauseBtn) this.ui.pauseBtn.textContent = 'PAUSE';
      }
    }

    togglePause() {
      if (this.state === STATE.RUNNING) {
        this.pause();
      } else if (this.state === STATE.PAUSED) {
        this.resume();
      }
    }

    gameOver() {
      this.state = STATE.GAME_OVER;
      this.dino.isCrashed = true;
      this.audio.playHit();
      this.saveBestScore();

      // Update game-over overlay scores
      if (this.ui.finalScore) {
        this.ui.finalScore.textContent = this.formatScore(this.score);
      }
      if (this.ui.finalBest) {
        this.ui.finalBest.textContent = this.formatScore(this.bestScore);
      }

      this.updateScoreUI();
      this.setOverlay(this.ui.gameOverOverlay);
      if (this.ui.pauseBtn) this.ui.pauseBtn.disabled = true;
    }

    resetGame() {
      this.score = 0;
      this.scoreAccumulator = 0;
      this.speed = CONFIG.speed.initial;
      this.isFlashingScore = false;
      this.flashTimer = 0;
      this.isNightMode = false;
      this.nightTransition = 0;
      document.body.classList.remove('night-mode');

      this.dino.reset();
      this.obstacles.reset();
      this.environment.reset();
      this.updateScoreUI();
    }

    setOverlay(activeOverlay) {
      const overlays = [this.ui.readyOverlay, this.ui.pauseOverlay, this.ui.gameOverOverlay];
      for (const ov of overlays) {
        if (!ov) continue;
        if (ov === activeOverlay) {
          ov.classList.add('visible');
          ov.removeAttribute('aria-hidden');
        } else {
          ov.classList.remove('visible');
          ov.setAttribute('aria-hidden', 'true');
        }
      }
    }

    formatScore(val) {
      return String(Math.floor(val)).padStart(5, '0');
    }

    updateScoreUI() {
      if (this.ui.currentScore) {
        // If flashing score milestone, optionally blink text
        if (this.isFlashingScore && Math.floor(this.flashTimer * 8) % 2 === 0) {
          this.ui.currentScore.style.opacity = '0.1';
        } else {
          this.ui.currentScore.style.opacity = '1';
        }
        this.ui.currentScore.textContent = this.formatScore(this.score);
      }
      if (this.ui.bestScore) {
        this.ui.bestScore.textContent = this.formatScore(this.bestScore);
      }
    }

    // ========================================================================
    // MAIN GAME LOOP (DELTA TIME)
    // ========================================================================
    loop(timestamp) {
      requestAnimationFrame(this.loop);

      if (!this.lastTimestamp) {
        this.lastTimestamp = timestamp;
      }
      // Calculate delta time in seconds, clamped to avoid huge step jumps
      const dt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.08);
      this.lastTimestamp = timestamp;

      // Update state when running
      if (this.state === STATE.RUNNING) {
        this.update(dt);
      }

      // Render every frame
      this.render();
    }

    update(dt) {
      // Score and Speed progression
      const prevScore = Math.floor(this.score);
      this.score += (this.speed / CONFIG.speed.initial) * CONFIG.score.rate * dt;
      const curScore = Math.floor(this.score);

      // Check 100-point milestone
      if (Math.floor(curScore / CONFIG.score.milestoneInterval) > Math.floor(prevScore / CONFIG.score.milestoneInterval)) {
        this.isFlashingScore = true;
        this.flashTimer = 0;
        this.audio.playScoreMilestone();
      }

      // Handle score flashing
      if (this.isFlashingScore) {
        this.flashTimer += dt;
        if (this.flashTimer >= 1.0) {
          this.isFlashingScore = false;
        }
      }

      // Speed acceleration (gradual up to max speed)
      this.speed = Math.min(
        CONFIG.speed.max,
        CONFIG.speed.initial + (this.score / 100) * CONFIG.speed.acceleration * 10
      );

      // Day / Night cycle
      const cycle = Math.floor(this.score / CONFIG.dayNight.cycleScore);
      const shouldBeNight = cycle % 2 === 1;
      if (shouldBeNight !== this.isNightMode) {
        this.isNightMode = shouldBeNight;
        document.body.classList.toggle('night-mode', this.isNightMode);
      }

      // Smooth night sky transition
      if (this.isNightMode && this.nightTransition < 1) {
        this.nightTransition = Math.min(1, this.nightTransition + dt * 1.5);
      } else if (!this.isNightMode && this.nightTransition > 0) {
        this.nightTransition = Math.max(0, this.nightTransition - dt * 1.5);
      }

      // Update Entities
      this.dino.update(dt);
      this.obstacles.update(dt, this.speed, this.score);
      this.environment.update(dt, this.speed);

      // Collision detection
      if (this.obstacles.checkCollision(this.dino.getHitbox())) {
        this.gameOver();
      }

      // Update HUD
      this.updateScoreUI();
    }

    render() {
      const width = CONFIG.canvas.virtualWidth;
      const height = CONFIG.canvas.virtualHeight;

      // Determine palette based on day/night mode
      const isNight = this.isNightMode;
      const bgColor = isNight ? '#141414' : '#ffffff';
      const fgColor = isNight ? '#f2f2f2' : '#141414';

      // Clear canvas with background
      this.ctx.fillStyle = bgColor;
      this.ctx.fillRect(0, 0, width, height);

      // Draw celestial elements if night
      if (this.nightTransition > 0) {
        Sprites.drawNightSky(this.ctx, this.nightTransition, fgColor);
      }

      // Draw Environment (Clouds and Ground)
      this.environment.draw(this.ctx, fgColor);

      // Draw Obstacles
      this.obstacles.draw(this.ctx, fgColor);

      // Draw Dinosaur
      this.dino.draw(this.ctx, fgColor);
    }
  }

  // Initialize Game
  const initGame = () => {
    window.__DinoGame = new Game();
  };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initGame);
  } else {
    initGame();
  }
})();
