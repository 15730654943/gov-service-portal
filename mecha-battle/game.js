/* =====================================================================
 * 像素机甲对战 PIXEL MECHA BATTLE
 * 核心模块: 配置 / 像素绘制 / 机甲(状态机+物理+战斗) / AI / 粒子 / 游戏 / 背景
 * ===================================================================== */

(() => {
'use strict';

/* -------------------- 1. 配置常量 -------------------- */
const W = 800, H = 450;
const GROUND_Y = 380;          // 脚踩地面的 y 坐标
const GRAVITY = 0.62;
const MOVE_SPEED = 2.3;
const JUMP_V = -11.5;
const MAX_HP = 100;
const ATK_DAMAGE = 12;
const ATK_COOLDOWN = 420;      // ms
const ATK_DURATION = 320;      // ms 攻击动作总时长
const ATK_ACTIVE = [110, 230]; // ms 命中判定窗口
const DEFEND_REDUCE = 0.8;     // 防御减伤 80%
const KNOCKBACK = 6;
const BODY_W = 30, BODY_H = 66;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

/* -------------------- 2. 配色方案(基础素材由代码生成) -------------------- */
function palette(team){
  if(team==='red') return { main:'#ff4757', dark:'#b03a2e', light:'#ff8a8a', joint:'#2d2d44', glow:'#ffd23f', metal:'#95a5a6', dark2:'#7a1f1a' };
  return { main:'#3aa0ff', dark:'#1c5d99', light:'#8fd0ff', joint:'#2d2d44', glow:'#ffd23f', metal:'#95a5a6', dark2:'#103a66' };
}

/* -------------------- 3. 输入处理 -------------------- */
const keys = {};
const pressed = {}; // 单次触发
addEventListener('keydown', e=>{
  const k = e.key.toLowerCase();
  if(['a','d','w','j','k',' ','arrowleft','arrowright','arrowup'].includes(k)) e.preventDefault();
  if(!keys[k]) pressed[k]=true;
  keys[k]=true;
  if(k==='enter'){ game.toggleStart(); }
  if(k==='r'){ game.reset(); }
});
addEventListener('keyup', e=>{ keys[e.key.toLowerCase()]=false; });

function readHumanInput(){
  return {
    left:   !!(keys['a']||keys['arrowleft']),
    right:  !!(keys['d']||keys['arrowright']),
    jump:   !!(pressed['w']||pressed['arrowup']||pressed[' ']),
    attack: !!pressed['j'],
    defend: !!(keys['k'])
  };
}

/* -------------------- 4. 粒子系统 -------------------- */
const particles = [];
function spawnParticles(x, y, opts){
  const n = opts.n||8;
  for(let i=0;i<n;i++){
    const a = (opts.angle||0) + (Math.random()-0.5)*(opts.spread||Math.PI*2);
    const sp = (opts.speed||3)*(0.4+Math.random()*0.8);
    particles.push({
      x, y,
      vx: Math.cos(a)*sp + (opts.vx||0),
      vy: Math.sin(a)*sp + (opts.vy||0),
      life: opts.life||400, max: opts.life||400,
      size: opts.size||3,
      color: opts.color||'#ffd23f',
      gravity: opts.gravity==null?0.15:opts.gravity,
      kind: opts.kind||'spark'
    });
  }
}
function updateParticles(dt){
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];
    p.x+=p.vx; p.y+=p.vy; p.vy+=p.gravity; p.life-=dt;
    if(p.life<=0) particles.splice(i,1);
  }
}
function drawParticles(){
  for(const p of particles){
    const a = Math.max(0, p.life/p.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const s = p.size;
    ctx.fillRect(Math.round(p.x-s/2), Math.round(p.y-s/2), s, s);
  }
  ctx.globalAlpha=1;
}

/* -------------------- 5. 背景缓存(像素城市) -------------------- */
const bg = document.createElement('canvas'); bg.width=W; bg.height=H;
(function buildBackground(){
  const b = bg.getContext('2d');
  // 天空渐变
  const g = b.createLinearGradient(0,0,0,GROUND_Y);
  g.addColorStop(0,'#15102e'); g.addColorStop(0.5,'#2a1a4a'); g.addColorStop(1,'#3d2566');
  b.fillStyle=g; b.fillRect(0,0,W,GROUND_Y);
  // 星星
  b.fillStyle='#fff';
  for(let i=0;i<60;i++){ const x=Math.random()*W, y=Math.random()*GROUND_Y*0.7; b.globalAlpha=Math.random()*0.7+0.2; b.fillRect(x,y,2,2); }
  b.globalAlpha=1;
  // 月亮
  b.fillStyle='#f5e6c8'; b.beginPath(); b.arc(W-110,80,26,0,Math.PI*2); b.fill();
  b.fillStyle='#3d2566'; b.beginPath(); b.arc(W-100,72,22,0,Math.PI*2); b.fill();
  // 远景建筑
  const far=[ '#241638', '#2c1a44', '#1f1130'];
  let x=0;
  while(x<W){
    const bw=40+Math.random()*60, bh=60+Math.random()*120;
    b.fillStyle=far[(Math.random()*far.length)|0];
    b.fillRect(x, GROUND_Y-bh, bw, bh);
    // 窗户
    b.fillStyle='#ffd23f44';
    for(let wy=GROUND_Y-bh+8; wy<GROUND_Y-8; wy+=10)
      for(let wx=x+4; wx<x+bw-4; wx+=8) if(Math.random()<0.4) b.fillRect(wx,wy,3,4);
    x+=bw+4;
  }
  // 中景建筑
  x=0;
  while(x<W){
    const bw=60+Math.random()*50, bh=40+Math.random()*70;
    b.fillStyle='#160c28'; b.fillRect(x,GROUND_Y-bh,bw,bh);
    b.fillStyle='#00e5ff33';
    for(let wy=GROUND_Y-bh+6; wy<GROUND_Y-6; wy+=8)
      for(let wx=x+5; wx<x+bw-5; wx+=7) if(Math.random()<0.3) b.fillRect(wx,wy,2,3);
    x+=bw+2;
  }
  // 地面
  b.fillStyle='#120a22'; b.fillRect(0,GROUND_Y,W,H-GROUND_Y);
  // 地面顶边霓虹
  b.fillStyle='#00e5ff'; b.fillRect(0,GROUND_Y-2,W,2);
  b.fillStyle='#00e5ff44'; b.fillRect(0,GROUND_Y,W,2);
  // 透视网格线
  b.strokeStyle='#2a1a4a'; b.lineWidth=1;
  for(let i=1;i<=6;i++){ const y=GROUND_Y + (i*i*2.2); if(y>H)break; b.beginPath(); b.moveTo(0,y); b.lineTo(W,y); b.stroke(); }
  for(let i=-10;i<=10;i++){ b.beginPath(); b.moveTo(W/2,GROUND_Y); b.lineTo(W/2 + i*80, H); b.stroke(); }
})();

/* -------------------- 6. 机甲类 -------------------- */
class Mecha{
  constructor(team, x, facing, controller){
    this.team=team; this.colors=palette(team);
    this.x=x; this.y=GROUND_Y; this.vx=0; this.vy=0;
    this.facing=facing; this.controller=controller;
    this.hp=MAX_HP; this.state='idle'; this.stateTime=0;
    this.animTime=Math.random()*1000;
    this.onGround=true;
    this.attackCD=0; this.attackHasHit=false;
    this.flash=0; this.invuln=0;
    this.dead=false;
    this.walkDustT=0;
  }
  bodyHitbox(){
    return { x:this.x-BODY_W/2, y:this.y-BODY_H, w:BODY_W, h:BODY_H };
  }
  attackHitbox(){
    if(this.state!=='attack') return null;
    const t=this.stateTime;
    if(t<ATK_ACTIVE[0]||t>ATK_ACTIVE[1]) return null;
    const reach=44, h=36;
    const left = this.facing>0 ? this.x+12 : this.x-12-reach;
    return { x:left, y:this.y-56, w:reach, h:h };
  }
  changeState(s){ if(this.state!==s){ this.state=s; this.stateTime=0; } }
  canAct(){ return !this.dead && (this.state==='idle'||this.state==='walk'||this.state==='jump'); }
  startAttack(){
    if(!this.onGround) return;
    if(this.attackCD>0||this.state==='defend') return;
    if(this.state!=='idle'&&this.state!=='walk') return;
    this.changeState('attack'); this.attackHasHit=false; this.vx=0;
    this.attackCD=ATK_COOLDOWN;
    spawnParticles(this.x+this.facing*20, this.y-46, {n:5,color:this.colors.glow,angle:this.facing>0?0:Math.PI,spread:0.6,speed:1.5,life:200,size:2,gravity:0});
  }
  takeDamage(dmg, fromDir){
    if(this.dead) return;
    const facingAttacker = (this.facing === -fromDir);
    if(this.state==='defend' && facingAttacker){
      const real = Math.round(dmg*(1-DEFEND_REDUCE));
      this.hp=Math.max(0,this.hp-real);
      this.vx += fromDir*KNOCKBACK*0.4;
      spawnParticles(this.x+this.facing*16, this.y-40, {n:8,color:'#00e5ff',angle:this.facing>0?Math.PI:0,spread:1.4,speed:3,life:300,size:3,gravity:0.05});
      this.flash=80;
    } else {
      this.hp=Math.max(0,this.hp-Math.round(dmg));
      this.vx += fromDir*KNOCKBACK;
      this.vy = -4;
      this.onGround=false;
      this.changeState('hit');
      this.flash=160; this.invuln=200;
      spawnParticles(this.x, this.y-40, {n:12,color:'#ffd23f',spread:Math.PI*2,speed:4,life:380,size:3,gravity:0.2});
      spawnParticles(this.x, this.y-40, {n:6,color:this.colors.main,spread:Math.PI*2,speed:2.5,life:300,size:3,gravity:0.15});
      game.shake=7;
    }
  }
  update(dt, opp, input){
    if(this.dead){ this.animTime+=dt; this.vx*=0.8; return; }
    this.animTime+=dt;
    this.stateTime+=dt;
    if(this.flash>0) this.flash-=dt;
    if(this.invuln>0) this.invuln-=dt;
    if(this.attackCD>0) this.attackCD-=dt;

    // 防御(按住 K)优先级高,仅地面
    if(input.defend && this.onGround && (this.state==='idle'||this.state==='walk'||this.state==='defend')){
      this.changeState('defend'); this.vx=0;
    } else if(this.state==='defend' && !input.defend){
      this.changeState('idle');
    }

    // 行为控制
    if(this.state!=='defend' && this.state!=='attack' && this.state!=='hit'){
      // 朝向对手(非攻击/受击时)
      if(opp && !opp.dead) this.facing = opp.x>this.x?1:-1;
      // 移动
      let move=0;
      if(input.left) move-=1;
      if(input.right) move+=1;
      if(move!==0 && this.canAct()){
        this.vx = move*MOVE_SPEED;
        if(this.onGround) this.changeState('walk');
      } else if(this.onGround){
        this.vx*=0.6; if(Math.abs(this.vx)<0.1) this.vx=0;
        if(this.state==='walk') this.changeState('idle');
      }
      // 跳跃
      if(input.jump && this.onGround && this.canAct()){
        this.vy=JUMP_V; this.onGround=false; this.changeState('jump');
        spawnParticles(this.x, this.y, {n:6,color:'#6b6b8a',angle:-Math.PI/2,spread:1,speed:1,life:260,size:3,gravity:0.05});
      }
      // 攻击
      if(input.attack) this.startAttack();
      // 空中保持 jump 状态
      if(!this.onGround && this.state!=='jump') this.changeState('jump');
    } else {
      this.vx*=0.7; // 攻击/防御/受击时减速
    }

    // 物理
    this.vy += GRAVITY;
    this.x += this.vx;
    this.y += this.vy;
    if(this.y>=GROUND_Y){ this.y=GROUND_Y; if(!this.onGround){ this.onGround=true; if(this.state==='jump') this.changeState('idle'); spawnParticles(this.x, this.y, {n:8,color:'#6b6b8a',spread:Math.PI,angle:-Math.PI/2,speed:1.5,life:260,size:3,gravity:0.05}); } this.vy=0; }
    // 边界
    if(this.x<24){this.x=24; this.vx=0;}
    if(this.x>W-24){this.x=W-24; this.vx=0;}

    // 走动尘土
    if(this.state==='walk' && this.onGround){
      this.walkDustT-=dt;
      if(this.walkDustT<=0){ this.walkDustT=180; spawnParticles(this.x-this.facing*6, this.y, {n:2,color:'#6b6b8a',spread:0.5,angle:Math.PI/2,speed:0.6,life:300,size:2,gravity:0}); }
    }

    // 状态结束
    if(this.state==='attack' && this.stateTime>=ATK_DURATION){ this.changeState('idle'); }
    if(this.state==='hit' && this.stateTime>=280){ this.changeState('idle'); }

    // 死亡判定
    if(this.hp<=0 && !this.dead){ this.dead=true; this.changeState('ko'); this.vx=0;
      spawnParticles(this.x, this.y-30, {n:30,color:'#ff6b6b',spread:Math.PI*2,speed:5,life:700,size:4,gravity:0.1});
      spawnParticles(this.x, this.y-30, {n:20,color:'#2d2d44',spread:Math.PI*2,speed:2,life:1000,size:5,gravity:-0.05});
      game.shake=12;
    }
  }
}

/* -------------------- 7. 机甲像素绘制 -------------------- */
function r(x,y,w,h,c){ ctx.fillStyle=c; ctx.fillRect(x,y,w,h); }

function drawMecha(m){
  const c=m.colors, t=m.animTime;
  // 地面阴影
  ctx.fillStyle='rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(m.x, GROUND_Y+3, 22, 5, 0, 0, Math.PI*2); ctx.fill();

  ctx.save();
  ctx.translate(Math.round(m.x), Math.round(m.y));
  ctx.scale(m.facing,1);

  if(m.state==='ko'){ drawFallen(m, c, t); ctx.restore(); return; }

  // 计算姿态参数
  let bodyY=0, legSwing=0, armSwing=0, armExtend=0, crouch=0, tuckLegs=false;
  switch(m.state){
    case 'idle':  bodyY=Math.sin(t*0.004)*1.5; armSwing=Math.sin(t*0.004)*1; break;
    case 'walk':  { const p=Math.sin(t*0.022); legSwing=p; armSwing=p; bodyY=Math.abs(Math.sin(t*0.022))*1.5; } break;
    case 'jump':  tuckLegs=true; break;
    case 'attack':{
      const p=m.stateTime/ATK_DURATION;
      if(p<0.3) armExtend = -4*(p/0.3);
      else if(p<0.55) armExtend = -4 + 20*((p-0.3)/0.25);
      else armExtend = 16*(1-(p-0.55)/0.45);
      bodyY = p<0.3? 1 : 0;
      break;
    }
    case 'defend': crouch=3; break;
    case 'hit': bodyY=2; armSwing=-2; break;
  }

  // 腿
  const legBaseY = -24 - bodyY + crouch;
  if(tuckLegs){
    // 跳跃: 收腿
    r(-9, legBaseY, 6, 14, c.dark); r(3, legBaseY, 6, 14, c.dark);
    r(-9, legBaseY-2, 6, 4, c.main); r(3, legBaseY-2, 6, 4, c.main);
    r(-11, -2, 9, 3, c.joint); r(2, -2, 9, 3, c.joint); // 脚
  } else {
    // 后腿
    r(-8 + legSwing*3, legBaseY, 6, 24, c.dark);
    r(-8 + legSwing*3, legBaseY, 6, 6, c.dark2);
    r(-10 + legSwing*3, -3, 9, 3, c.joint);
    // 前腿
    r(2 - legSwing*3, legBaseY, 6, 24, c.main);
    r(2 - legSwing*3, legBaseY, 6, 6, c.dark);
    r(1 - legSwing*3, -3, 9, 3, c.joint);
  }

  // 躯干
  const ty = -50 - bodyY + crouch;
  r(-9, ty, 18, 26, c.main);          // 主体
  r(-9, ty, 18, 5, c.dark);           // 肩部暗带
  r(-9, ty+22, 18, 4, c.dark2);       // 腰带
  r(-9, ty+5, 18, 2, c.light);        // 高光
  // 胸口核心
  r(-3, ty+10, 6, 6, c.glow);
  r(-2, ty+11, 4, 4, '#fff8c4');
  // 背包(背面, 在镜像空间里是 -x 方向)
  r(-13, ty+4, 4, 16, c.dark);
  r(-13, ty+4, 4, 3, c.glow);
  // 肩甲
  r(-12, ty-2, 4, 8, c.metal);
  r(8, ty-2, 4, 8, c.metal);

  // 后臂
  r(-12, ty+5 + armSwing, 4, 18, c.dark);
  r(-12, ty+20 + armSwing, 4, 4, c.joint);

  // 头
  const hy = ty - 12;
  r(-5, hy, 10, 12, c.main);          // 头盔
  r(-5, hy, 10, 3, c.dark);           // 头顶
  r(-5, hy+9, 10, 3, c.dark2);        // 下颚
  // 面罩
  r(-4, hy+4, 8, 3, c.joint);
  r(-3, hy+4, 6, 1, c.glow);          // 发光眼缝
  // 天线
  r(0, hy-4, 2, 4, c.metal);
  r(-1, hy-6, 4, 2, c.glow);

  // 前臂 + 武器
  const armActive = (m.state==='attack') && armExtend>1;
  if(armActive){
    // 手臂前伸(水平)
    const len = 14 + armExtend;
    r(8, ty+6, len, 5, c.main);
    r(8, ty+6, 4, 5, c.metal);
    // 武器(能量刃)
    const wx = 8+len;
    r(wx, ty+5, 16, 3, c.glow);
    r(wx+2, ty+4, 12, 1, '#fff');
    r(wx, ty+8, 3, 6, c.joint); // 柄
    // 命中窗口的能量特效
    if(m.stateTime>=ATK_ACTIVE[0] && m.stateTime<=ATK_ACTIVE[1]){
      r(wx+14, ty-6, 4, 22, c.glow+'88');
      r(wx+18, ty-2, 3, 14, c.light+'88');
    }
  } else {
    // 手臂下垂
    r(8, ty+5 - armSwing, 4, 18, c.main);
    r(8, ty+20 - armSwing, 4, 4, c.joint);
    // 手持短刃
    r(8, ty+22 - armSwing, 3, 8, c.glow);
  }

  // 防御盾
  if(m.state==='defend'){
    r(11, ty-4, 9, 30, c.light);
    r(11, ty-4, 9, 4, c.metal);
    r(11, ty+22, 9, 4, c.metal);
    r(13, ty+8, 5, 8, c.glow);
    // 能量光晕
    r(20, ty-2, 2, 24, c.glow+'aa');
  }

  ctx.restore();

  // 受击闪白
  if(m.flash>0){
    ctx.globalAlpha = Math.min(0.6, m.flash/160*0.6);
    ctx.globalCompositeOperation='lighter';
    drawMechaSilhouette(m, '#fff');
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=1;
  }
}
// 受击闪白用的简易轮廓(只画躯干+头)
function drawMechaSilhouette(m,c){
  ctx.save();
  ctx.translate(Math.round(m.x), Math.round(m.y));
  ctx.scale(m.facing,1);
  r(-9,-50,18,26,c); r(-5,-62,10,12,c);
  ctx.restore();
}

// 倒地姿态
function drawFallen(m,c,t){
  // 横躺: 头朝 -x, 脚朝 +x (已在 m 平移+镜像坐标系内)
  ctx.save();
  ctx.translate(0,-8);
  // 腿
  r(-2,-10,26,8,c.dark); r(-2,-10,26,2,c.dark2);
  // 躯干
  r(-18,-14,22,16,c.main); r(-18,-14,22,4,c.dark);
  r(-10,-12,6,6,c.glow);
  // 头
  r(-26,-14,10,12,c.main); r(-26,-14,10,3,c.dark);
  r(-25,-10,6,2,c.joint); // 暗淡眼缝
  ctx.restore();
  // 冒烟(世界坐标)
  if(Math.random()<0.3) spawnParticles(m.x, m.y-30, {n:1,color:'#444',spread:0.4,angle:-Math.PI/2,speed:0.8,life:800,size:4,gravity:-0.04});
}

/* -------------------- 8. AI 控制器 -------------------- */
function makeAI(){
  return {
    timer:0, decision:{left:false,right:false,jump:false,attack:false,defend:false},
    plan(self, opp){
      this.timer-=16;
      const dx=opp.x-self.x, dist=Math.abs(dx);
      const facingOpp = (self.facing===(dx>0?1:-1));
      // 反应: 对手正在攻击且靠近 -> 概率防御
      if(opp.state==='attack' && dist<70 && facingOpp){
        if(Math.random()<0.5){ this.decision={left:false,right:false,jump:false,attack:false,defend:true}; return this.decision; }
      }
      if(this.timer<=0){
        this.timer = 250 + Math.random()*350;
        const wantAttack = dist<70 && self.attackCD<=0 && self.onGround;
        const roll = Math.random();
        if(dist>110){
          this.decision = {left:dx<0,right:dx>0,jump:false,attack:false,defend:false};
        } else if(dist>64){
          // 拉近,偶尔攻击
          this.decision = {left:dx<0,right:dx>0,jump:false,attack:wantAttack&&roll<0.4,defend:false};
          if(Math.random()<0.1){ this.decision.jump=true; }
        } else {
          // 近身
          if(wantAttack && roll<0.6){ this.decision={left:false,right:false,jump:false,attack:true,defend:false}; }
          else if(roll<0.8){ this.decision={left:false,right:false,jump:false,attack:false,defend:true}; }
          else { this.decision={left:dx>0,right:dx<0,jump:Math.random()<0.2,attack:false,defend:false}; } // 后撤
        }
      }
      // 持续移动指令补齐朝向
      return this.decision;
    }
  };
}

/* -------------------- 9. 游戏主控 -------------------- */
const game = {
  state:'menu', shake:0, winner:null, roundTime:0,
  p1:null, p2:null, ai:null,
  toggleStart(){
    if(this.state==='menu'){ this.start(); }
    else if(this.state==='over'){ this.reset(); this.start(); }
  },
  start(){
    this.p1 = new Mecha('red', 220, 1, 'human');
    this.p2 = new Mecha('blue', 580, -1, 'ai');
    this.ai = makeAI();
    this.state='playing'; this.winner=null; this.roundTime=0; particles.length=0;
    document.getElementById('overlay').classList.add('hidden');
  },
  reset(){
    this.start();
  },
  update(dt){
    if(this.state!=='playing') { updateParticles(dt); return; }
    this.roundTime+=dt;
    const in1 = readHumanInput();
    const in2 = this.ai.plan(this.p2, this.p1);
    this.p1.update(dt, this.p2, in1);
    this.p2.update(dt, this.p1, in2);
    this.resolveCombat(this.p1, this.p2);
    this.resolveCombat(this.p2, this.p1);
    updateParticles(dt);
    if(this.shake>0) this.shake=Math.max(0,this.shake-dt*0.04);
    this.updateHUD();
    // 胜负
    if(this.p1.dead || this.p2.dead){
      if(this.p1.dead && this.p2.dead) this.winner='平局';
      else if(this.p1.dead) this.winner='P2 BLUE 胜利';
      else this.winner='P1 RED 胜利';
      this.state='over';
      const ov=document.getElementById('overlay');
      document.getElementById('overlay-title').textContent=this.winner;
      document.getElementById('overlay-sub').textContent='按 ENTER 再来一局';
      ov.classList.remove('hidden');
    }
    // 清空单次触发
    for(const k in pressed) pressed[k]=false;
  },
  resolveCombat(att, def){
    if(att.state!=='attack'||att.attackHasHit||def.invuln>0) return;
    const hb = att.attackHitbox(); if(!hb) return;
    const db = def.bodyHitbox();
    if(hb.x<db.x+db.w && hb.x+hb.w>db.x && hb.y<db.y+db.h && hb.y+hb.h>db.y){
      def.takeDamage(ATK_DAMAGE, att.facing);
      att.attackHasHit=true;
    }
  },
  updateHUD(){
    const setBar=(id,hp)=>{
      const el=document.getElementById(id);
      const pct=Math.max(0,hp/MAX_HP*100);
      el.style.width=pct+'%';
      el.classList.remove('low','crit');
      if(pct<=25) el.classList.add('crit'); else if(pct<=50) el.classList.add('low');
    };
    setBar('hp1', this.p1.hp); setBar('hp2', this.p2.hp);
  },
  render(){
    ctx.clearRect(0,0,W,H);
    ctx.save();
    if(this.shake>0){ ctx.translate((Math.random()-0.5)*this.shake, (Math.random()-0.5)*this.shake); }
    ctx.drawImage(bg,0,0);
    // 机甲(后画的在上; 按 y 排序简单处理)
    if(this.p1&&this.p2){
      const order=[this.p1,this.p2].sort((a,b)=>a.y-b.y);
      for(const m of order){ drawMecha(m); }
    }
    drawParticles();
    ctx.restore();
    // 顶部提示
    if(this.state==='playing'){
      ctx.fillStyle='#f1c40f88'; ctx.font='12px Courier New';
      ctx.fillText('回合 '+Math.floor(this.roundTime/1000)+'s', 8, 14);
    }
  }
};

/* -------------------- 10. 主循环 -------------------- */
let last=performance.now();
function loop(now){
  let dt=now-last; last=now;
  if(dt>32) dt=32;
  game.update(dt);
  game.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

})();
