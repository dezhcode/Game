import Phaser from 'phaser';
import { createControls } from './controls';
import { createInterface } from './interface';
import './style.css';

const WIDTH = 1120;
const HEIGHT = 630;
const CAMERA_TOP = 62;
const WORLD_WIDTH = 3240;
const WORLD_HEIGHT = 720;
const GRAVITY = 1480;
const PLAYER_SPEED = 335;
const START_X = 230;
const START_FLOOR = 550;
const DEPTH = { far: -40, archive: -26, light: -14, details: -12, surfaces: 2, companions: 4, player: 7, effects: 8, foreground: 12 };

const backdrops = ['far', 'far-foundry', 'far-archive'] as const;
const textures = [
  ...backdrops, 'archive', 'gate', 'floor', 'books', 'debris', 'bell', 'ribs', 'lantern',
  'idle', 'run-a', 'run-b', 'jump', 'land', 'vera', 'morris',
] as const;
const thresholdDistrict = { start: 0, title: 'آستانهٔ غرق‌شده', surfaceTint: 0xa5b3c8 };
const districts = [
  { start: 2250, title: 'دروازهٔ بایگانی', surfaceTint: 0x9cbebd },
  { start: 980, title: 'تالار ناقوس‌ساز', surfaceTint: 0xbca899 },
  thresholdDistrict,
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
  private lightNearPlayer!: Phaser.GameObjects.Image;
  private scenery!: Phaser.GameObjects.Image[];
  private district = thresholdDistrict.title;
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
    camera.setBounds(0, CAMERA_TOP, WORLD_WIDTH, HEIGHT).setScroll(0, CAMERA_TOP);
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.physics.world.setBoundsCollision(true, true, true, false);
    this.createScenery();

    const ground = this.physics.add.staticGroup();
    for (const [x, y, width, height, tile] of floors) {
      const district = districts.find((item) => x >= item.start) ?? thresholdDistrict;
      this.picture(tile, x, y - 2, width, height, DEPTH.surfaces).setTint(district.surfaceTint);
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

    this.updateView(0);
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

    if (this.player.y > WORLD_HEIGHT + 115) {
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
    this.updateView(delta);
    this.drawAtmosphere(time);
  }

  private updateView(delta: number) {
    const camera = this.cameras.main;
    const lead = this.body.velocity.x * .22;
    const target = Phaser.Math.Clamp(this.player.x - WIDTH * .46 + lead, 0, WORLD_WIDTH - WIDTH);
    const scroll = Phaser.Math.Linear(camera.scrollX, target, 1 - Math.exp(-delta / 120));
    camera.setScroll(Math.abs(scroll - target) < .15 ? target : scroll, CAMERA_TOP);

    this.scenery[0].setX(-16 - scroll * .12);
    this.scenery[1].setX(-35 - scroll * .105).setAlpha(Phaser.Math.SmoothStep(scroll, 310, 690));
    this.scenery[2].setX(25 - scroll * .145).setAlpha(Phaser.Math.SmoothStep(scroll, 1260, 1600));
    this.lightNearPlayer.setPosition(this.player.x, this.body.bottom - 54);

    const district = districts.find((item) => this.player.x >= item.start) ?? thresholdDistrict;
    if (district.title !== this.district) {
      this.district = district.title;
      ui.region(district.title);
    }
  }

  private picture(key: Texture, x: number, y: number, width: number, height: number, depth: number, scroll = 1) {
    return this.add.image(x, y, key).setOrigin(0).setDisplaySize(width, height)
      .setDepth(depth).setScrollFactor(scroll, 1);
  }

  private createScenery() {
    this.scenery = backdrops.map((key, i) =>
      this.picture(key, -25, -65, 1460, 822, DEPTH.far + i, 0).setScrollFactor(0).setAlpha(i === 0 ? 1 : 0));
    this.picture('archive', -180, 191, 1130, 376, DEPTH.archive, .74).setTint(0x8d9cb8).setFlipX(true);
    this.picture('archive', 960, 252, 995, 327, DEPTH.archive, .74).setTint(0x8c7e82);
    this.picture('archive', 1990, 205, 1240, 355, DEPTH.archive, .74).setTint(0x829caa);
    this.picture('gate', 2910, 142, 280, 372, DEPTH.details).setTint(0x9cb1b7);
    this.picture('debris', 40, 493, 170, 60, DEPTH.details).setTint(0xadb3c9);
    this.picture('debris', 716, 509, 115, 41, DEPTH.details).setFlipX(true).setTint(0xa4adbd);
    this.picture('debris', 1381, 490, 192, 67, DEPTH.details).setTint(0xb2a4aa);
    this.picture('debris', 2832, 456, 154, 58, DEPTH.details).setFlipX(true).setTint(0x9aafb5);

    this.makeLight();
    this.lightNearPlayer = this.light(0, 0, 320, 268, 0x6784ca, .20);
    this.light(626, 434, 570, 446, 0x507cbb, .26);
    this.light(1306, 442, 600, 434, 0xa96b50, .24);
    this.light(2593, 390, 650, 590, 0x356e80, .29);
    for (const [x, y, tint] of [[326, 492, 0x9c8d79], [1056, 498, 0xb17847], [2060, 451, 0xa77b66], [2845, 453, 0x649b97]]) {
      this.picture('lantern', x - 19, y, 38, 59, DEPTH.companions).setTint(tint);
      this.light(x, y + 23, 180, 210, tint, .28);
    }

    this.picture('vera', 592, 411, 115, 139, DEPTH.companions).setTint(0xb9c5d8);
    this.picture('morris', 1208, 374, 165, 181, DEPTH.companions).setTint(0xb7a996);
    this.bell = this.picture('bell', 2593, 167, 167, 274, DEPTH.companions).setOrigin(.5, .03).setTint(0xa4b4b8);
    this.inscription = this.add.text(658, 340, 'سوگواری موقوف', {
      fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#bce0ff', stroke: '#233546', strokeThickness: 3,
    }).setOrigin(.5).setDepth(DEPTH.effects).setAlpha(0);

    this.glow = this.light(2593, 418, 374, 300, 0x558caa, 0);
    this.motes = this.add.graphics().setDepth(DEPTH.effects).setScrollFactor(0);
    for (const [x, y, width, height, mirror] of [
      [-154, 546, 360, 197, false],
      [765, 623, 391, 150, true],
      [2138, 598, 396, 185, false],
      [2912, 604, 364, 156, true],
      [3635, 536, 420, 206, true],
    ] as const) {
      this.picture('ribs', x, y, width, height, DEPTH.foreground, 1.21)
        .setFlipX(mirror).setTint(0x3c4256);
    }
    for (const [x, y, width, height] of [[-72, 12, 430, 225], [746, 15, 486, 196], [2340, 34, 490, 191], [3380, 4, 460, 236]]) {
      this.picture('ribs', x, y, width, height, DEPTH.foreground, 1.14)
        .setFlipY(true).setTint(0x424a60);
    }
  }

  private makeLight() {
    const texture = this.textures.createCanvas('lamplight', 128, 128)!;
    const ctx = texture.getContext();
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, '#ffffffee');
    gradient.addColorStop(.35, '#ffffff6d');
    gradient.addColorStop(.7, '#ffffff19');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    texture.refresh();
  }

  private light(x: number, y: number, width: number, height: number, tint: number, alpha: number) {
    return this.add.image(x, y, 'lamplight').setDisplaySize(width, height).setTint(tint)
      .setDepth(DEPTH.light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha);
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
    for (let index = 0; index < 33; index++) {
      const px = Phaser.Math.Wrap(index * 137.57 - scroll * .67 + time * .013, 0, WIDTH);
      const py = Phaser.Math.Wrap(index * 71.81 + time * (.012 + index % 4 * .013), 85, HEIGHT);
      const alpha = .035 + (Math.sin(index * 7.3 + time * .0017) + 1) * .075;
      graphics.lineStyle(index % 5 === 0 ? 1.25 : 1, index % 7 ? 0x8eaec9 : 0xb2a4a0, alpha);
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
  backgroundColor: '#080a12',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: GRAVITY } } },
  scene: Threshold,
});
