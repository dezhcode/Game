import Phaser from 'phaser';
import { createControls } from './controls';
import { createInterface } from './interface';
import './style.css';

const WIDTH = 1280;
const HEIGHT = 720;
const WORLD_WIDTH = 3240;
const GRAVITY = 1480;
const PLAYER_SPEED = 335;
const START_X = 230;
const START_FLOOR = 550;
const DEPTH = { far: -40, archive: -26, details: -12, surfaces: 2, companions: 4, player: 7, effects: 8, foreground: 12 };

const textures = [
  'far', 'archive', 'floor', 'books', 'debris', 'bell', 'ribs', 'lantern',
  'idle', 'run-a', 'run-b', 'jump', 'land', 'vera', 'morris',
] as const;
type Texture = typeof textures[number];
type Floor = readonly [x: number, y: number, width: number, height: number, tile: 'floor' | 'books'];
const floors: Floor[] = [
  [-18, START_FLOOR, 825, 146, 'floor'],
  [840, 504, 126, 45, 'books'],
  [1004, 555, 705, 137, 'floor'],
  [1535, 443, 166, 52, 'books'],
  [1720, 508, 441, 102, 'floor'],
  [2190, 438, 150, 50, 'books'],
  [2390, 511, 862, 155, 'floor'],
];

const interactions = [
  { x: 649, range: 87, y: START_FLOOR, label: 'با ورا صحبت کن' },
  { x: 1300, range: 105, y: 555, label: 'با موریس صحبت کن' },
  { x: 2593, range: 125, y: 511, label: 'ناقوس را به صدا درآور' },
  { x: 3080, range: 100, y: 511, label: 'کتیبه را بخوان' },
] as const;

const readControls = createControls();
const ui = createInterface();

class Threshold extends Phaser.Scene {
  private player!: Phaser.GameObjects.Image;
  private body!: Phaser.Physics.Arcade.Body;
  private visual!: Phaser.GameObjects.Image;
  private bell!: Phaser.GameObjects.Image;
  private inscription!: Phaser.GameObjects.Text;
  private motes!: Phaser.GameObjects.Graphics;
  private glow!: Phaser.GameObjects.Image;
  private jumpHeld = false;
  private interactHeld = false;
  private grounded = false;
  private jumpUntil = -1;
  private coyoteUntil = -1;
  private landUntil = -1;
  private hideMessageAt = -1;
  private runTime = 0;
  private bellTime = -Infinity;
  private facing = 1;

  preload() {
    this.load.on('loaderror', ui.error);
    for (const texture of textures) {
      this.load.image(texture, import.meta.env.BASE_URL + 'art/' + texture + '.webp');
    }
  }

  create() {
    if (textures.some((texture) => !this.textures.exists(texture))) return;

    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, HEIGHT);
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, HEIGHT);
    this.physics.world.setBoundsCollision(true, true, true, false);
    this.createScenery();

    const ground = this.physics.add.staticGroup();
    for (const [x, y, width, height, tile] of floors) {
      this.picture(tile, x, y - 2, width, height, DEPTH.surfaces);
      const collision = this.add.zone(x + width / 2, y + 9, width - 6, 18);
      this.physics.add.existing(collision, true);
      ground.add(collision);
      if (tile === 'books') {
        const body = collision.body as Phaser.Physics.Arcade.StaticBody;
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }
    }

    this.player = this.add.image(START_X, START_FLOOR - 51, 'idle').setDisplaySize(38, 102).setVisible(false);
    this.physics.add.existing(this.player);
    this.body = this.player.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true).setMaxVelocity(PLAYER_SPEED, 950);
    this.physics.add.collider(this.player, ground);
    this.visual = this.add.image(START_X, START_FLOOR, 'idle').setDepth(DEPTH.player).setOrigin(.67, 1);

    camera.startFollow(this.player, true, .105, 1, -188, 0);
    for (const [x, y] of [[326, 516], [1056, 523], [2060, 474], [2845, 479]]) {
      this.add.image(x, y, 'lamplight').setDisplaySize(350, 270).setAlpha(.24).setDepth(DEPTH.details);
    }
    this.drawAtmosphere(0);
    ui.ready();
  }

  update(time: number, delta: number) {
    if (!this.body) return;
    const input = readControls();
    const direction = Number(input.right) - Number(input.left);
    this.body.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, direction * PLAYER_SPEED, Math.min(1, delta * .018)));
    if (direction) this.facing = direction;
    const grounded = this.body.blocked.down;
    if (grounded) {
      this.coyoteUntil = time + 95;
      if (!this.grounded) this.landUntil = time + 105;
    }
    if (input.jumpPressed || (input.jump && !this.jumpHeld)) this.jumpUntil = time + 115;
    const jumping = time <= this.jumpUntil && time <= this.coyoteUntil;
    if (jumping) {
      this.body.setVelocityY(-655);
      this.jumpUntil = this.coyoteUntil = -1;
    } else if (this.jumpHeld && !input.jump && this.body.velocity.y < -245) {
      this.body.setVelocityY(-245);
    }
    this.jumpHeld = input.jump || input.jumpPressed;
    this.grounded = grounded && !jumping;

    if (this.player.y > HEIGHT + 115) {
      const recovery = [...floors].reverse().find(([x]) => x + 55 < this.player.x - 100) ?? floors[0];
      const [x, y] = recovery;
      this.body.reset(Math.max(x + 110, START_X), y - 51);
      this.hideMessageAt = -1;
      ui.dismiss();
    }

    this.animatePlayer(time, delta);
    const target = interactions.findIndex((item) =>
      Math.abs(item.x - this.player.x) < item.range && Math.abs(item.y - this.body.bottom) < 67);
    ui.prompt(target < 0 ? '' : interactions[target].label);
    if ((input.interactPressed || (input.interact && !this.interactHeld)) && target >= 0) this.interact(target, time);
    this.interactHeld = input.interact;
    if (this.hideMessageAt >= 0 && time > this.hideMessageAt) {
      ui.dismiss();
      this.hideMessageAt = -1;
    }

    const sinceBell = time - this.bellTime;
    this.bell.rotation = sinceBell < 3700 ? Math.sin(sinceBell / 105) * .14 * Math.exp(-sinceBell / 870) : 0;
    this.glow.setAlpha(sinceBell < 1800 ? .48 * (1 - sinceBell / 1800) : 0);
    this.drawAtmosphere(time);
  }

  private picture(key: Texture, x: number, y: number, width: number, height: number, depth: number, scroll = 1) {
    return this.add.image(x, y, key).setOrigin(0).setDisplaySize(width, height)
      .setDepth(depth).setScrollFactor(scroll, 1);
  }

  private createScenery() {
    this.picture('far', 0, -33, 1790, 894, DEPTH.far, .19).setTint(0xb9c8d9);
    this.picture('archive', -105, 158, 1220, 407, DEPTH.archive, .52).setTint(0xabb8cb);
    this.picture('archive', 1100, 211, 1280, 426, DEPTH.archive, .52).setFlipX(true).setTint(0x9ca9bc);
    this.picture('archive', 2080, 79, 1432, 477, DEPTH.archive, .52).setTint(0xbac3cd);
    this.picture('debris', 40, 493, 170, 60, DEPTH.details);
    this.picture('debris', 716, 509, 115, 41, DEPTH.details).setFlipX(true);
    this.picture('debris', 1381, 490, 192, 67, DEPTH.details);
    this.picture('debris', 2832, 456, 154, 58, DEPTH.details).setFlipX(true);
    for (const [x, y] of [[326, 491], [1056, 498], [2060, 451], [2845, 453]]) {
      this.picture('lantern', x - 20, y, 40, 60, DEPTH.companions);
    }

    this.picture('vera', 592, 411, 115, 139, DEPTH.companions);
    this.picture('morris', 1208, 374, 165, 181, DEPTH.companions);
    this.bell = this.picture('bell', 2593, 238, 108, 201, DEPTH.companions).setOrigin(.5, .03);
    this.inscription = this.add.text(658, 340, 'سوگواری موقوف', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#bce0ff', stroke: '#233546', strokeThickness: 3,
    }).setOrigin(.5).setDepth(DEPTH.effects).setAlpha(0);

    this.makeLight();
    this.glow = this.add.image(2593, 419, 'lamplight').setDepth(DEPTH.effects)
      .setDisplaySize(370, 290).setAlpha(0);
    this.motes = this.add.graphics().setDepth(DEPTH.effects).setScrollFactor(0);
    for (const [x, y, width, height, mirror] of [
      [-150, 549, 350, 180, false],
      [684, 624, 307, 138, true],
      [2145, 606, 321, 148, false],
      [2910, 612, 332, 149, true],
      [3640, 531, 401, 206, true],
    ] as const) {
      this.picture('ribs', x, y, width, height, DEPTH.foreground, 1.21)
        .setFlipX(mirror).setTint(0x474754);
    }
  }

  private makeLight() {
    const texture = this.textures.createCanvas('lamplight', 128, 128)!;
    const ctx = texture.getContext();
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, '#ffe0a2a6');
    gradient.addColorStop(.35, '#c9874c66');
    gradient.addColorStop(1, '#c9874c00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    texture.refresh();
  }

  private animatePlayer(time: number, delta: number) {
    const running = this.grounded && Math.abs(this.body.velocity.x) > 40;
    this.runTime = running ? this.runTime + delta : 0;
    const pose = !this.grounded ? 'jump' : time < this.landUntil ? 'land'
      : running ? (Math.floor(this.runTime / 105) % 2 ? 'run-b' : 'run-a') : 'idle';
    const scale = { idle: 110, 'run-a': 103, 'run-b': 103, jump: 91, land: 87 }[pose];
    const origin = { idle: .67, 'run-a': .56, 'run-b': .55, jump: .62, land: .63 }[pose];
    if (this.visual.texture.key !== pose) this.visual.setTexture(pose);
    const width = this.visual.width * scale / this.visual.height;
    this.visual.setOrigin(this.facing < 0 ? 1 - origin : origin, 1)
      .setFlipX(this.facing < 0).setDisplaySize(width, scale)
      .setPosition(this.player.x, this.body.bottom + 1);
  }

  private drawAtmosphere(time: number) {
    const graphics = this.motes.clear();
    const scroll = this.cameras.main.scrollX;
    for (let index = 0; index < 55; index++) {
      const px = Phaser.Math.Wrap(index * 137.57 - scroll * .67 + time * .013, 0, WIDTH);
      const py = Phaser.Math.Wrap(index * 71.81 + time * (.012 + index % 4 * .013), 85, HEIGHT);
      const alpha = .10 + (Math.sin(index * 7.3 + time * .0017) + 1) * .11;
      graphics.lineStyle(index % 5 === 0 ? 1.5 : 1, index % 7 ? 0xbac9db : 0xe7b47f, alpha);
      graphics.lineBetween(px, py, px + 1.8, py + 5 + index % 6);
    }
  }

  private interact(target: number, time: number) {
    this.hideMessageAt = time + 6700;
    if (target === 0) {
      ui.say('ورا', 'صدای کسی را می‌دهی که هنوز اسم ندارد. صبر کن تا چراغ را بگیرم سمت سنگ. نوشتهٔ قبلی هنوز آن زیر زنده است.');
      this.tweens.killTweensOf(this.inscription);
      this.tweens.add({ targets: this.inscription, alpha: 1, duration: 650 });
    } else if (target === 1) {
      ui.say('موریس', 'هزار ناقوس ریخته‌ام. همه یک نُت کم دارند. گوشِ من خراب است، یا دنیا؟');
    } else if (target === 2) {
      this.bellTime = time;
      ui.ring();
      ui.say('ناقوس', 'زنگ در تالار پیچید و روی آخرین نُت مکث کرد.');
    } else {
      ui.say('کتیبهٔ آستانه', 'اینجا هر تنی که تمام شود، نامش می‌ماند. ادامهٔ راه پشت دروازهٔ بایگانی است.');
    }
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#161c26',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: GRAVITY } } },
  scene: Threshold,
});
