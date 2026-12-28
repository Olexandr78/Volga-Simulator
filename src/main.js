import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const speedEl = $('speed'), gearEl = $('gear'), gearNameEl = $('gearName');
const rpmEl = $('rpm'), rpmBar = $('rpmBar'), speedBar = $('speedBar');
const speedNeedle = $('speedNeedle'), rpmNeedle = $('rpmNeedle');
function buildDialTicks(groupId, divisions, maxValue, labelEvery, redFrom = Infinity) {
  const group = $(groupId);
  if (!group) return;
  const ns = 'http://www.w3.org/2000/svg';
  const point = (radius, angle) => {
    const a = (-135 + angle) * Math.PI / 180;
    return [110 + Math.sin(a) * radius, 110 - Math.cos(a) * radius];
  };
  for (let i = 0; i <= divisions; i++) {
    const angle = i / divisions * 270;
    const major = i % labelEvery === 0;
    const [x1,y1] = point(major ? 78 : 84, angle);
    const [x2,y2] = point(major ? 91 : 89, angle);
    const line = document.createElementNS(ns,'line');
    line.setAttribute('x1',x1); line.setAttribute('y1',y1);
    line.setAttribute('x2',x2); line.setAttribute('y2',y2);
    line.setAttribute('class','dial-tick' + (i / divisions * maxValue >= redFrom ? ' redline' : '') + (!major ? ' minor' : ''));
    group.appendChild(line);
    if (major) {
      const [tx,ty] = point(65,angle);
      const label = document.createElementNS(ns,'text');
      label.setAttribute('x',tx); label.setAttribute('y',ty);
      label.setAttribute('class','dial-label' + (i / divisions * maxValue >= redFrom ? ' redline' : ''));
      label.textContent = String(Math.round(i / divisions * maxValue));
      group.appendChild(label);
    }
  }
}
function setNeedle(needle, value, max) {
  if (!needle) return;
  const angle = -135 + THREE.MathUtils.clamp(value / max, 0, 1) * 270;
  needle.style.transform = 'rotate(' + angle + 'deg)';
}
buildDialTicks('speedTicks',36,180,4);
buildDialTicks('rpmTicks',30,6,5,5);
const loading = $('loading'), toast = $('toast');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9eabb0);
scene.fog = new THREE.Fog(0x9eabb0, 65, 230);

const isSoftwareGl = (() => {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

const camera = new THREE.PerspectiveCamera(57, innerWidth / innerHeight, 0.1, 500);
const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !isSoftwareGl;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy?.() || 1, 8);
app.prepend(renderer.domElement);

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (typeof notify === 'function') notify('WEBGL КОНТЕКСТ ПОТЕРЯН · ВОССТАНОВЛЕНИЕ…');
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  if (typeof notify === 'function') notify('WEBGL ВОССТАНОВЛЕН');
});

// Procedural studio reflections so chrome, glass, and metallic ivory paint read realistically.
try {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
  scene.environmentIntensity = 0.85;
  roomEnv.dispose();
  pmremGenerator.dispose();
} catch (error) {
  console.warn('Не удалось создать карту отражений WebGL:', error);
}

const hemiLight=new THREE.HemisphereLight(0xe8f1f2, 0x55584c, 1.75);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(0xffedcf, 3.1);
sun.position.set(-34, 55, 22);
sun.castShadow = !isSoftwareGl;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 220;
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
scene.add(sun.target);

const mat = (color, metalness = 0, roughness = 0.55, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const ivory = mat(0xe8dfc8, 0.48, 0.27);
const ivoryDark = mat(0xc9bea5, 0.35, 0.34);
const chrome = mat(0xd9dfe0, 0.94, 0.18);
const darkChrome = mat(0x555e60, 0.82, 0.28);
const black = mat(0x171a1b, 0.08, 0.72);
const rubber = mat(0x17191a, 0.02, 0.9);
const glass = mat(0x263c43, 0.34, 0.12, { transparent: true, opacity: 0.63, side: THREE.DoubleSide });
const glassLight = mat(0xc5d4d4, 0.18, 0.12, { transparent: true, opacity: 0.24, side: THREE.DoubleSide });
const red = mat(0x9b211d, 0.12, 0.24, { emissive: 0x260300 });
const amber = mat(0xd28a25, 0.08, 0.25, { emissive: 0x281000 });
const headlightMat = mat(0xfff0c9, 0.18, 0.12, { emissive: 0x77613b });
const interior = mat(0x34302a, 0.05, 0.8);
const seatMat = mat(0x554b3d, 0.02, 0.88);
const tireSide = mat(0x242526, 0.02, 0.88);
const rimMat = mat(0xb8bfc0, 0.88, 0.25);

function mesh(geometry, material, parent, position = [0,0,0], rotation = [0,0,0], cast = true) {
  const o = new THREE.Mesh(geometry, material);
  o.position.set(...position); o.rotation.set(...rotation);
  o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
function box(parent, size, pos, material, radius = 0, segments = 3) {
  const g = radius ? new RoundedBoxGeometry(...size, segments, radius) : new THREE.BoxGeometry(...size);
  return mesh(g, material, parent, pos);
}
function tube(parent, points, radius, material, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  return mesh(new THREE.TubeGeometry(curve, Math.max(24, points.length * 8), radius, 8, closed), material, parent);
}
function sphere(parent, pos, scale, material) {
  const o = mesh(new THREE.SphereGeometry(1, 20, 14), material, parent, pos);
  o.scale.set(...scale); return o;
}
function quad(parent, points, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setIndex([0,1,2,0,2,3]); g.computeVertexNormals();
  return mesh(g, material, parent, [0,0,0], [0,0,0]);
}

// Горький / советский городской район по визуальному референсу из загруженного проекта.
const ground = mesh(new THREE.PlaneGeometry(800,800),mat(0x405238,0,0.98),scene,[0,-.13,0],[-Math.PI/2,0,0],false);
const asphalt = mat(0x292c30,0,0.94), sidewalk = mat(0x96999a,0,0.9), curb = mat(0x656a6b,0,0.9);
const laneWhite = mat(0xd9dcda,0,0.85,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}), grass = mat(0x405a35,0,0.98);
const windowDark = mat(0x344b5c,.12,.25), windowLit = mat(0xb99a63,.08,.3,{emissive:0x32230e});
const concrete = mat(0x92999d,0,0.9), brick = mat(0x914c3e,0,0.9);
const roadMain = mesh(new THREE.PlaneGeometry(16,640),asphalt,scene,[0,-.058,0],[-Math.PI/2,0,0],false);
for(const z of [-160,0,160]) mesh(new THREE.PlaneGeometry(540,14),asphalt,scene,[0,-.065,z],[-Math.PI/2,0,0],false);
for(const x of [-9.8,9.8]) mesh(new THREE.BoxGeometry(3.6,.22,640),sidewalk,scene,[x,.11,0],[0,0,0],false);
for(const z of [-160,0,160]){
  for(const x of [-.15,.15]) mesh(new THREE.PlaneGeometry(.18,640),laneWhite,scene,[x,-.045,0],[-Math.PI/2,0,0],false);
  for(const offset of [-11,11]) for(let x=-7.2;x<=7.2;x+=1.4)
    mesh(new THREE.PlaneGeometry(.6,5.2),laneWhite,scene,[x,-.035,z+offset],[-Math.PI/2,0,0],false);
}
for(let z=-300;z<300;z+=9){
  if([-160,0,160].some(v=>Math.abs(z-v)<12)) continue;
  for(const x of [-3.8,3.8]) mesh(new THREE.PlaneGeometry(.16,3.8),laneWhite,scene,[x,-.04,z],[-Math.PI/2,0,0],false);
}
// Боковые улицы, дворы и кварталы.
for(const x of [-45,45]) mesh(new THREE.PlaneGeometry(12,640),asphalt,scene,[x,-.075,0],[-Math.PI/2,0,0],false);
for(const z of [-80,-240,80,240]) mesh(new THREE.PlaneGeometry(260,12),asphalt,scene,[0,-.075,z],[-Math.PI/2,0,0],false);
const panelCanvas=document.createElement('canvas');
panelCanvas.width=512;panelCanvas.height=512;
const panelCtx=panelCanvas.getContext('2d');
panelCtx.fillStyle='#9ba2a8';panelCtx.fillRect(0,0,512,512);
for(let y=18;y<512;y+=96)for(let x=18;x<512;x+=96){
  panelCtx.fillStyle='#e2e4e3';panelCtx.fillRect(x,y,58,66);
  panelCtx.fillStyle='#304555';panelCtx.fillRect(x+4,y+4,50,58);
  if((x+y)%5===0){panelCtx.fillStyle='#d2b77d';panelCtx.fillRect(x+6,y+6,20,48);}
  panelCtx.fillStyle='#d8dadd';panelCtx.fillRect(x+28,y+4,3,58);
  panelCtx.fillRect(x+2,y+30,54,3);
}
const panelTexture=new THREE.CanvasTexture(panelCanvas);
panelTexture.colorSpace=THREE.SRGBColorSpace;
panelTexture.anisotropy=maxAnisotropy;
const enterableBuildings=[];
const colliders=[];
const reservedZones=[
  // Reserve main boulevard, player home, grocery store, and gas station before generating grid blocks.
  {minX:-16,maxX:16,minZ:-330,maxZ:330},
  {minX:49,maxX:67,minZ:9,maxZ:27},   // playerHome (58, 18)
  {minX:-68,maxX:-48,minZ:9,maxZ:27}, // grocery (-58, 18)
  {minX:-65,maxX:-23,minZ:-5,maxZ:45} // gas station (-44, 20)
];
function addCollider(minX,maxX,minZ,maxZ){colliders.push({minX,maxX,minZ,maxZ});}
function reserveZone(x,z,w,d,pad=4){reservedZones.push({minX:x-w/2-pad,maxX:x+w/2+pad,minZ:z-d/2-pad,maxZ:z+d/2+pad});}
function overlapsReserved(x,z,w,d){
  const minX=x-w/2,maxX=x+w/2,minZ=z-d/2,maxZ=z+d/2;
  return reservedZones.some(r=>minX<r.maxX&&maxX>r.minX&&minZ<r.maxZ&&maxZ>r.minZ);
}
function resolveCircleCollisions(pos,radius,onHit){
  for(const c of colliders){
    const closestX=THREE.MathUtils.clamp(pos.x,c.minX,c.maxX);
    const closestZ=THREE.MathUtils.clamp(pos.z,c.minZ,c.maxZ);
    const dx=pos.x-closestX,dz=pos.z-closestZ;
    const distSq=dx*dx+dz*dz;
    if(distSq>=radius*radius)continue;
    let nx=0,nz=0,push=0;
    if(distSq>1e-6){
      const dist=Math.sqrt(distSq);
      nx=dx/dist;nz=dz/dist;push=radius-dist;
    }else{
      const dl=Math.abs(pos.x-c.minX),dr=Math.abs(c.maxX-pos.x);
      const dt=Math.abs(pos.z-c.minZ),db=Math.abs(c.maxZ-pos.z);
      const m=Math.min(dl,dr,dt,db);
      if(m===dl){nx=-1;push=dl+radius;}
      else if(m===dr){nx=1;push=dr+radius;}
      else if(m===dt){nz=-1;push=dt+radius;}
      else{nz=1;push=db+radius;}
    }
    pos.x+=nx*push;pos.z+=nz*push;
    if(onHit)onHit(nx,nz);
  }
}
function createRoomInterior(w,d){
  const room=new THREE.Group();
  const iw=Math.max(7,w-1.8), id=Math.max(7,d-1.8);
  const wall=mat(0xb8b09e,0,0.92), floor=mat(0x77736a,0,0.96);
  box(room,[iw,.16,id],[0,.08,0],floor);
  box(room,[(iw-1.2)/2,2.9,.16],[-(iw+1.2)/4,1.53,-id/2],wall);
  box(room,[(iw-1.2)/2,2.9,.16],[(iw+1.2)/4,1.53,-id/2],wall);
  box(room,[1.2,.75,.16],[0,2.62,-id/2],wall);
  box(room,[iw,2.9,.16],[0,1.53,id/2],wall);
  box(room,[.16,2.9,id],[-iw/2,1.53,0],wall);
  box(room,[.16,2.9,id],[iw/2,1.53,0],wall);
  box(room,[iw,.16,id],[0,3.02,0],mat(0xaaa493,0,.95));
  box(room,[Math.min(3.8,iw*.55),.95,.55],[0,.62,-id*.28],mat(0x765b43,0,.8),.04,2);
  box(room,[Math.min(3.5,iw*.5),.08,.62],[0,1.12,-id*.28],mat(0x9a8060,0,.72),.025,2);
  box(room,[1.35,.78,.55],[-iw*.28,.48,id*.22],mat(0x5d5142,0,.9),.05,3);
  box(room,[1.35,.78,.55],[iw*.28,.48,id*.22],mat(0x5d5142,0,.9),.05,3);
  box(room,[1.7,.35,.12],[0,.65,id/2-.22],mat(0x9a9b91,0,.8));
  for(const x of [-.9,.9])sphere(room,[x,2.82,0],[.16,.07,.16],mat(0xffe5b4,.05,.3,{emissive:0x594522}));
  return room;
}
function registerEnterable(exterior,x,z,w,d,name){
  const doorMat=mat(0x594331,0,0.82), frameMat=mat(0xaaa18e,0,0.8);
  box(exterior,[1.18,2.18,.14],[0,1.09,-d/2-.095],doorMat,.025,2);
  box(exterior,[1.34,.12,.2],[0,2.2,-d/2-.095],frameMat,.02,2);
  for(const side of [-1,1])box(exterior,[.1,2.2,.2],[side*.64,1.1,-d/2-.095],frameMat,.02,2);
  box(exterior,[1.5,.18,.85],[0,.09,-d/2-.42],concrete,.025,2);
  const interior=createRoomInterior(w,d);
  interior.position.set(x,0,z);scene.add(interior);interior.visible=false;
  enterableBuildings.push({exterior,interior,x,z,w,d,name,doorX:x,doorZ:z-d/2-.9});
}
function cityBuilding(x,z,w,h,d,material,style=0){
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  box(g,[w,h,d],[0,h/2,0],material,.08,3);
  box(g,[w+.25,.35,d+.25],[0,h+.16,0],mat(style===1?0x4a4c4d:0x65696a,0,.9),.04,2);
  const facadeMat=new THREE.MeshStandardMaterial({map:panelTexture,roughness:.82});
  const front=mesh(new THREE.PlaneGeometry(w-.8,h-.8),facadeMat,g,[0,h/2,-d/2-.045]);
  const side=mesh(new THREE.PlaneGeometry(d-.8,h-.8),facadeMat,g,[w/2+.045,h/2,0],[0,Math.PI/2,0]);
  if(style===1){
    for(const dz of [-d/3,0,d/3]){
      box(g,[2.0,.15,1.8],[w/2+.85,2.8,dz],concrete,.03,2);
      box(g,[.12,2.4,1.5],[w/2+.06,1.2,dz],mat(0x49372c),.02,1);
    }
  }
  addCollider(x-w/2,x+w/2,z-d/2,z+d/2);
  reserveZone(x,z,w,d,4);
  registerEnterable(g,x,z,w,d,style===1?'ЖИЛОЙ ПОДЪЕЗД':'ОБЩЕСТВЕННОЕ ЗДАНИЕ');
  return g;
}
// Пятиэтажные хрущёвки и девятиэтажные панельные дома.
for(const p of [{x:-32,z:-80},{x:-32,z:-220},{x:32,z:-80},{x:32,z:-220},{x:34,z:80},{x:34,z:220}]){
  cityBuilding(p.x,p.z,34,16,14,concrete,1);
  for(const dz of [-4,0,4]){
    const side=p.x<0?1:-1;
    box(scene,[2.0,.15,1.8],[p.x+side*17.85,2.8,p.z+dz],concrete,.03,2);
    box(scene,[.12,2.4,1.6],[p.x+side*17.06,1.2,p.z+dz],mat(0x49372c),.02,1);
  }
}
for(const p of [{x:-68,z:-80},{x:-68,z:-220},{x:70,z:-80},{x:70,z:-220},{x:70,z:80},{x:-70,z:220}])
  cityBuilding(p.x,p.z,22,28,20,mat(0x9ba2a8),1);
// Универмаг и кинотеатр «Родина».
cityBuilding(-30,80,28,8,18,mat(0xaaa89d),0);
box(scene,[18,2.2,.15],[-15.8,6.2,80],mat(0xa51c1c),.04,2);
cityBuilding(-34,-134,32,12,22,brick,0);
box(scene,[20,2.2,.15],[-17.8,8.5,-134],mat(0x234e80),.04,2);
// Советская АЗС №42 с навесом, колонками и кассой.
const stationX=-44, stationZ=20;
box(scene,[36,.12,44],[stationX,.06,stationZ],concrete,.03,2);
box(scene,[28,.65,22],[stationX,5.2,stationZ],mat(0x273a49,.35,.4),.08,3);
box(scene,[17,1.7,.12],[stationX,5.2,stationZ+11.1],mat(0xa51c1c),.03,2);
for(const x of [-53,-35]) for(const z of [14,26]){
  mesh(new THREE.CylinderGeometry(.35,.35,5.2,12),mat(0x33414a,.5,.4),scene,[x,2.6,z]);
  addCollider(x-.38,x+.38,z-.38,z+.38);
}
for(const z of [16.5,23.5]){
  box(scene,[.85,1.7,1.0],[stationX,1.0,z],mat(0xb52626),.08,3);
  box(scene,[.58,.55,.07],[stationX,.99,z-.53],mat(0xd9d6c7),.02,2);
  tube(scene,[[stationX+.4,1.6,z],[stationX+.9,1.8,z+.4],[stationX+1.1,.35,z+.7]],.035,black);
  addCollider(stationX-.45,stationX+.45,z-.55,z+.55);
}
cityBuilding(stationX-14,stationZ,8,3.6,6,mat(0x283c4b),0);
const fuelSign=new THREE.Group();scene.add(fuelSign);fuelSign.position.set(stationX-12,0,stationZ-8);
mesh(new THREE.CylinderGeometry(.16,.2,7,10),darkChrome,fuelSign,[0,3.5,0]);
box(fuelSign,[3.8,1.65,.28],[0,6.6,0],mat(0xa52a22),.12,4);
box(fuelSign,[3.35,1.2,.08],[0,6.62,-.17],mat(0xf0e4c5),.06,3);
mesh(new THREE.PlaneGeometry(3.1,.78),mat(0x9b2924,0,.4,{emissive:0x35100a}),fuelSign,[0,6.65,-.225]);
sphere(fuelSign,[0,7.65,0],[.22,.22,.22],mat(0xffd36a,.1,.2,{emissive:0x8b5a12}));
box(scene,[6,.8,.08],[stationX-14,2.5,stationZ-3.05],mat(0x9c2525),.02,2);
// Фонари, берёзы, автобусная остановка и таксофон.
for(let z=-280;z<=280;z+=55){
  if([-160,0,160].some(v=>Math.abs(z-v)<15)) continue;
  for(const side of [-1,1]){
    const x=side*11.2;
    mesh(new THREE.CylinderGeometry(.12,.16,8.5,10),mat(0x70777b,.55,.4),scene,[x,4.25,z]);
    tube(scene,[[x,8.1,z],[x-side*.8,8.35,z],[x-side*1.8,8.1,z]],.055,chrome);
    sphere(scene,[x-side*1.8,8.05,z],[.2,.12,.25],mat(0xffdba0,.1,.25,{emissive:0x6c4c20}));
  }
}
for(let z=-260;z<=260;z+=35){
  if([-160,0,160].some(v=>Math.abs(z-v)<20)) continue;
  for(const side of [-1,1]){
    const x=side*14.5;
    mesh(new THREE.CylinderGeometry(.22,.28,4.2,10),mat(0xe7e9e7),scene,[x,2.1,z]);
    mesh(new THREE.ConeGeometry(2.4,6.2,10),mat(0x486b32),scene,[x,5.8,z]);
  }
}
box(scene,[6.4,2.8,2.6],[11.8,1.5,-45],mat(0x315d82),.06,3);
box(scene,[5.8,2.2,.05],[11.8,1.5,-43.68],glass,.02,2);
box(scene,[.9,2.2,.9],[-11.5,1.2,35],mat(0xb62222),.04,3);
// Светофоры на трёх перекрёстках.
for(const z of [-160,0,160]) for(const x of [-9.5,9.5]){
  mesh(new THREE.CylinderGeometry(.1,.12,5.2,8),mat(0x555b60),scene,[x,2.6,z+(x<0?-9:9)]);
  box(scene,[.44,1.35,.44],[x,4.4,z+(x<0?-9:9)],mat(0x202326),.05,2);
  for(let i=0;i<3;i++) sphere(scene,[x,4.78-i*.38,z+(x<0?-8.75:8.75)],[.13,.13,.08],mat([0xb51f1f,0xb58a22,0x1e8b4b][i],0,.3,{emissive:[0x310000,0x302000,0x003010][i]}));
}
//

// Volga GAZ-24-10: dimensions are a stylised near-scale approximation.
const car = new THREE.Group(); scene.add(car);
const body = new THREE.Group(); car.add(body);

// Lower body with softened Soviet-era slab-sided contours.
box(body,[1.91,.57,4.72],[0,.91,0],ivory,.12,5);
box(body,[1.96,.28,1.23],[0,1.17,-1.66],ivory,.07,4);
box(body,[1.94,.25,1.15],[0,1.15,1.72],ivory,.07,4);
box(body,[1.91,.16,4.22],[0,1.23,0],ivory,.05,3);
box(body,[1.88,.12,4.15],[0,.62,0],ivoryDark,.035,3);

// Hinged bonnet and boot lid. Both pivots sit at the rear edge of each lid.
const hoodHinge = new THREE.Group(); hoodHinge.position.set(0,1.245,-1.02); body.add(hoodHinge);
box(hoodHinge,[1.78,.075,1.22],[0,0,-.59],ivory,.045,3);
box(hoodHinge,[1.58,.035,1.02],[0,-.045,-.59],ivoryDark,.025,2);
const trunkHinge = new THREE.Group(); trunkHinge.position.set(0,1.235,1.02); body.add(trunkHinge);
box(trunkHinge,[1.78,.075,1.22],[0,0,.59],ivory,.045,3);
box(trunkHinge,[1.58,.035,1.02],[0,-.045,.59],ivoryDark,.025,2);
let hoodOpen=false, trunkOpen=false;

// Wheel arches: dark inner wells and rolled ivory lips.
for(const side of [-1,1]) for(const z of [-1.48,1.48]){
  const arch = new THREE.Mesh(new THREE.TorusGeometry(.57,.055,10,40,Math.PI),ivory);
  arch.rotation.set(0,0,Math.PI); arch.position.set(side*.965,.61,z); arch.castShadow=true; body.add(arch);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(.52,.045,8,36,Math.PI),black);
  inner.rotation.set(0,0,Math.PI); inner.position.set(side*.91,.61,z); body.add(inner);
}

// Cabin shell: sloping windscreen pillars, roof, rear pillars.
const cabin = new THREE.Group(); body.add(cabin);
box(cabin,[1.66,.12,1.74],[0,2.035,.05],ivory,.055,4);
for(const s of [-1,1]){
  // A/B/C pillars are narrow body-coloured metal strips.
  tube(cabin,[[s*.83,1.32,-1.03],[s*.79,1.72,-.72],[s*.77,2.0,-.64]],.045,ivory);
  tube(cabin,[[s*.83,1.32,1.12],[s*.78,1.72,.78],[s*.77,2.0,.68]],.045,ivory);
  tube(cabin,[[s*.84,1.3,.12],[s*.78,1.65,.12],[s*.77,2.0,.12]],.035,ivoryDark);
}
// Glass panels on both sides, split into front/rear panes.
for(const s of [-1,1]){
  quad(cabin,[[s*.842,1.42,-.96],[s*.79,1.91,-.59],[s*.79,1.91,.02],[s*.842,1.42,-.05]],glass);
  quad(cabin,[[s*.842,1.42,.23],[s*.79,1.91,.23],[s*.79,1.91,.62],[s*.842,1.42,1.02]],glass);
  tube(cabin,[[s*.852,1.4,-.98],[s*.852,1.4,1.05]],.012,chrome);
}
// Front and rear windscreens.
quad(cabin,[[-.77,1.42,-1.075],[.77,1.42,-1.075],[.75,1.96,-.66],[-.75,1.96,-.66]],glass);
quad(cabin,[[-.75,1.96,.76],[.75,1.96,.76],[.77,1.42,1.16],[-.77,1.42,1.16]],glass);
box(cabin,[1.58,.035,.045],[0,1.39,-1.09],chrome);
box(cabin,[1.58,.035,.045],[0,1.39,1.17],chrome);

// Interior: floor, bench seats, rear bench, dashboard, steering wheel and instruments.
box(body,[1.62,.16,2.8],[0,.91,.05],interior,.04);
box(body,[1.48,.35,.58],[0,1.17,-.48],seatMat,.12,4);
box(body,[1.48,.48,.2],[0,1.48,-.72],seatMat,.08,4);
box(body,[1.48,.34,.56],[0,1.17,.72],seatMat,.12,4);
box(body,[1.48,.46,.2],[0,1.46,.96],seatMat,.08,4);
box(body,[1.68,.18,.18],[0,1.32,-1.02],interior,.035);
box(body,[1.65,.12,.18],[0,1.45,-.97],black,.025);
for(const s of [-1,1]){
  box(body,[.055,.25,.8],[s*.78,1.2,.06],interior,.02);
  box(body,[.08,.16,.22],[s*.79,1.42,.2],chrome,.02);
}
// steering column and wheel; visible from the windscreen.
const steeringWheel = new THREE.Group(); steeringWheel.position.set(-.48,1.47,-.78); body.add(steeringWheel);
const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(.19,.018,8,32),black);
steeringWheel.add(wheelRim);
box(steeringWheel,[.025,.025,.025],[0,0,0],chrome,.01);
for(let a=0;a<3;a++){
  const angle=a*Math.PI*2/3;
  const spoke=box(steeringWheel,[.014,.19,.014],[Math.sin(angle)*.09,Math.cos(angle)*.09,0],chrome,.006);
  spoke.rotation.z=-angle;
}
box(body,[1.63,.27,.16],[0,1.53,-.91],interior,.045);
box(body,[.72,.09,.04],[-.43,1.61,-.82],darkChrome,.02);
for(let i=0;i<5;i++) sphere(body,[-.68+i*.17,1.62,-.79],[.045,.045,.025],chrome);
const gearStickPivot=new THREE.Group(); gearStickPivot.position.set(.18,1.12,-.05); body.add(gearStickPivot);
const gearStick=mesh(new THREE.CylinderGeometry(.018,.025,.34,10),chrome,gearStickPivot,[0,.15,0],[.18,0,0]);
sphere(gearStickPivot,[0,.33,-.03],[.055,.055,.055],black);

// Exterior door skins, panel seams, handles, mirrors, window trim.
for(const s of [-1,1]){
  for(const z of [-.58,.53]){
    const seamPoints=[[s*.966,1.28,z-.45],[s*.972,.88,z-.45],[s*.972,.78,z],[s*.972,.88,z+.45],[s*.966,1.28,z+.45]];
    tube(body,seamPoints,.008,ivoryDark);
    box(body,[.025,.035,.16],[s*.98,1.31,z+.25],chrome,.012);
  }
  tube(body,[[s*.975,1.29,-1.12],[s*.975,1.29,1.12]],.012,chrome);
  tube(body,[[s*.975,.75,-1.9],[s*.975,.75,1.92]],.012,chrome);
  // Mirror stem and housing.
  tube(body,[[s*.9,1.52,-.9],[s*1.05,1.61,-.92],[s*1.13,1.66,-.92]],.025,darkChrome);
  sphere(body,[s*1.16,1.67,-.92],[.12,.075,.16],chrome);
  sphere(body,[s*1.175,1.675,-.92],[.012,.052,.12],glassLight);
  // Front and rear mudflaps.
  box(body,[.035,.28,.24],[s*.91,.46,1.78],black,.025);
}

// A compact procedural town around the driving area: connected streets, sidewalks,
// varied apartment blocks, shops, windows, street lamps and small courtyards.
const cityRoad = mat(0x343a3b,0,0.98);
const sidewalkMat = mat(0xaaa99c,0,0.95);
const curbMat = mat(0x777a75,0,0.92);
const facadeMats = [0xb9aa91,0x9daba9,0xb7b4a8,0x9c8d7e,0xc0b49b,0x879a9b].map(c=>mat(c,0,0.88));
const windowMat = mat(0x40545b,0.18,0.22,{emissive:0x101b20});
const litWindowMat = mat(0xc6ad78,0.08,0.3,{emissive:0x33240e});
const roofMat = mat(0x555b59,0,0.9);
const city = new THREE.Group(); scene.add(city);
// Streets run in both directions, forming a navigable grid.
for(let x=-105;x<=105;x+=30){
  mesh(new THREE.PlaneGeometry(13,330),cityRoad,city,[x,-.068,-15],[-Math.PI/2,0,0],false);
  for(const side of [-1,1]){
    mesh(new THREE.PlaneGeometry(2.2,330),sidewalkMat,city,[x+side*7.6,-.045,-15],[-Math.PI/2,0,0],false);
    mesh(new THREE.BoxGeometry(.16,.18,330),curbMat,city,[x+side*6.45,.035,-15], [0,0,0],false);
  }
}
for(let z=-165;z<=135;z+=30){
  mesh(new THREE.PlaneGeometry(240,13),cityRoad,city,[0,-.067,z],[-Math.PI/2,0,0],false);
  for(const side of [-1,1]){
    mesh(new THREE.PlaneGeometry(240,2.2),sidewalkMat,city,[0,-.044,z+side*7.6],[-Math.PI/2,0,0],false);
    mesh(new THREE.BoxGeometry(240,.18,.16),curbMat,city,[0,.035,z+side*6.45],[0,0,0],false);
  }
}
// Buildings occupy the blocks between streets; each gets a distinct height and facade.
let buildingIndex=0;
for(let x=-90;x<105;x+=30){
  for(let z=-150;z<135;z+=30){
    if(Math.abs(x+15)<16 && Math.abs(z+15)<17) continue;
    const w=12+(buildingIndex%3)*2.1;
    const d=12+((buildingIndex*2)%3)*1.8;
    const floors=2+(buildingIndex*7%5);
    const h=floors*3.05;
    const bx=x+15, bz=z+15;
    if(overlapsReserved(bx,bz,w+2,d+2)){buildingIndex++;continue;}
    const b=new THREE.Group(); b.position.set(bx,0,bz); city.add(b);
    const facade=facadeMats[buildingIndex%facadeMats.length];
    box(b,[w,h,d],[0,h/2,0],facade,.12,3);
    box(b,[w+.35,.28,d+.35],[0,h+.12,0],roofMat,.06,2);
    // Recessed-looking front windows and a shopfront at street level.
    for(let floor=0;floor<floors;floor++){
      const y=1.05+floor*3.05;
      const count=Math.max(2,Math.floor(w/3.1));
      for(let n=0;n<count;n++){
        const wx=-w/2+1.55+n*(w-3.1)/(count-1||1);
        box(b,[1.12,1.35,.055],[wx,y,-d/2-.035],(floor===0&&buildingIndex%4===0)?litWindowMat:windowMat,.035,2);
        box(b,[1.2,.055,.075],[wx,y-.72,-d/2-.035],chrome,.012,2);
      }
    }
    if(buildingIndex%4===0){
      box(b,[w*.72,1.75,.09],[0,1.0,-d/2-.08],mat(0x52666a,0.15,.25),.035,2);
      box(b,[w*.76,.16,.12],[0,1.95,-d/2-.08],mat(0xe0d1ad,0,0.6),.025,2);
    }
    // Side windows make the blocks readable when driving along cross streets.
    for(let floor=0;floor<floors;floor++){
      const y=1.05+floor*3.05;
      for(const side of [-1,1]){
        box(b,[.055,1.25,1.05],[side*(w/2+.035),y,0],windowMat,.025,2);
      }
    }
    addCollider(bx-w/2,bx+w/2,bz-d/2,bz+d/2);
    registerEnterable(b,bx,bz,w,d,'ДОМ №'+(buildingIndex+1));
    buildingIndex++;
  }
}
// Street lamps at intersections and occasional planted trees in courtyards.
const lampMetal=mat(0x353d3d,.72,.32), lampGlow=mat(0xffe2a4,.05,.25,{emissive:0x8a6328});
for(let x=-105;x<=105;x+=30) for(let z=-165;z<=135;z+=30){
  if((x/30+z/30)%2!==0) continue;
  const lx=x+8, lz=z+8;
  mesh(new THREE.CylinderGeometry(.055,.085,4.8,8),lampMetal,city,[lx,2.4,lz]);
  tube(city,[[lx,4.65,lz],[lx,5.0,lz-.35],[lx,5.05,lz-.85]],.045,lampMetal);
  sphere(city,[lx,5.0,lz-.86],[.16,.1,.2],lampGlow);
}
for(let i=0;i<32;i++){
  const x=-100+(i*37%200), z=-155+(i*53%280);
  const roadX=Math.min(...Array.from({length:8},(_,n)=>Math.abs(x-(-105+n*30))));
  const roadZ=Math.min(...Array.from({length:11},(_,n)=>Math.abs(z-(-165+n*30))));
  if(roadX<10.5||roadZ<10.5||Math.abs(x)<9||[-160,0,160].some(v=>Math.abs(z-v)<10))continue;
  mesh(new THREE.CylinderGeometry(.12,.2,2.3,7),mat(0x554738),city,[x,1.15,z]);
  mesh(new THREE.SphereGeometry(1,10,8),mat(0x536b4e),city,[x,2.9,z]).scale.set(1.15,1.35,1.15);
}


// Player home and a working grocery store in the residential quarter.
const playerHome=cityBuilding(58,18,13,5.2,11,mat(0xc1b69f),0);
const homeData=enterableBuildings[enterableBuildings.length-1];homeData.name='ДОМ ИГРОКА';homeData.kind='home';
box(playerHome,[3.8,.5,.16],[0,3.2,-5.62],mat(0x8c2923),.03,2);
const grocery=cityBuilding(-58,18,14,4.4,11,mat(0xb9a78c),0);
const shopData=enterableBuildings[enterableBuildings.length-1];shopData.name='ПРОДУКТОВЫЙ МАГАЗИН';shopData.kind='shop';
box(grocery,[5.2,.55,.16],[0,2.75,-5.62],mat(0x2c694c),.03,2);
// Grocery shelves and a checkout counter are visible when the player enters.
for(const x of [-4.2,-1.5,1.5,4.2]){
 box(shopData.interior,[.32,1.65,5.2],[x,.85,-.1],mat(0x765b3e),.04,2);
 for(let row=0;row<3;row++)for(let n=0;n<4;n++)box(shopData.interior,[.22,.25,.28],[x+(n%2?-.08:.08),.35+row*.43,-1.7+n*1.05],mat([0xb84b37,0x6f8b4d,0xc6a24f,0x526d8c][(row+n)%4]),.025,2);
}
box(shopData.interior,[2.4,1.05,.65],[0,.53,3.0],mat(0x765b3e),.04,2);
// Советская квартира: паркет, ковёр, цветные обои, сервант, телевизор и кровать.
const flat=homeData.interior;
const parquet=mat(0x765038,0,0.78),woodDark=mat(0x493323,0,0.82),fabric=mat(0x8c3030,0,0.96),creamFabric=mat(0xd8c9a8,0,0.98);
for(let x=-5.1;x<=5.1;x+=.72)box(flat,[.66,.025,8.5],[x,.18,0],parquet,.008,1);
for(let z=-4.1;z<=4.1;z+=.72)box(flat,[10.2,.018,.025],[0,.195,z],woodDark,0,1);
const wallpaperCanvas=document.createElement('canvas');wallpaperCanvas.width=256;wallpaperCanvas.height=256;
const wp=wallpaperCanvas.getContext('2d');wp.fillStyle='#d5c9a6';wp.fillRect(0,0,256,256);
for(let y=12;y<256;y+=32)for(let x=12;x<256;x+=32){wp.fillStyle='#9b6d59';wp.beginPath();wp.arc(x,y,5,0,Math.PI*2);wp.fill();wp.fillStyle='#71805a';wp.fillRect(x-1,y-12,2,8);wp.fillRect(x+5,y-2,7,2);}
const wallpaper=new THREE.CanvasTexture(wallpaperCanvas);wallpaper.colorSpace=THREE.SRGBColorSpace;wallpaper.anisotropy=maxAnisotropy;
const wallpaperMat=new THREE.MeshStandardMaterial({map:wallpaper,roughness:1,side:THREE.DoubleSide});
mesh(new THREE.PlaneGeometry(10.7,2.45),wallpaperMat,flat,[0,1.55,-4.48]);
mesh(new THREE.PlaneGeometry(8.7,2.45),wallpaperMat,flat,[5.48,1.55,0],[0,-Math.PI/2,0]);
mesh(new THREE.PlaneGeometry(8.7,2.45),wallpaperMat,flat,[-5.48,1.55,0],[0,Math.PI/2,0]);
box(flat,[2.9,.38,2.15],[0,.39,-1.6],woodDark,.07,3);
box(flat,[2.78,.18,1.75],[0,.66,-1.68],fabric,.05,3);
box(flat,[.82,.13,.55],[0,.81,-2.25],creamFabric,.05,3);
box(flat,[2.95,.85,.12],[0,.83,-2.72],mat(0x68452e),.035,2);
box(flat,[.72,.72,.62],[-2.15,.38,-1.4],woodDark,.04,2);
box(flat,[.78,.07,.68],[-2.15,.78,-1.4],mat(0x9b7951),.02,2);
box(flat,[2.0,2.15,.62],[-3.75,1.25,2.0],woodDark,.05,3);
box(flat,[1.82,.08,.08],[-3.75,1.65,1.66],mat(0xc8b98f,.35,.25),.01,1);
box(flat,[1.82,.08,.08],[-3.75,.95,1.66],mat(0xc8b98f,.35,.25),.01,1);
box(flat,[.86,1.65,.035],[-4.18,1.3,1.66],mat(0x8eafaa,.25,.2,{transparent:true,opacity:.48}),.01,1);
box(flat,[.86,1.65,.035],[-3.32,1.3,1.66],mat(0x8eafaa,.25,.2,{transparent:true,opacity:.48}),.01,1);
for(let i=0;i<4;i++)mesh(new THREE.CylinderGeometry(.13,.15,.22,12),mat(0xe5dfca,.15,.3),flat,[-4.25+i*.32,1.85,1.52]);
box(flat,[2.35,.62,.65],[2.8,.48,-3.45],woodDark,.04,2);
box(flat,[1.55,1.08,.9],[2.8,1.28,-3.45],black,.12,4);
box(flat,[1.28,.78,.055],[2.8,1.32,-2.985],mat(0x344b4d,.08,.3,{emissive:0x172426}),.04,3);
box(flat,[2.0,.12,1.2],[2.3,.85,1.5],mat(0x9b7951),.04,2);
box(flat,[1.9,.025,1.12],[2.3,.92,1.5],mat(0xe0d8c3),.01,1);
for(const x of [1.55,3.05])for(const z of [1.1,1.9])box(flat,[.09,.75,.09],[x,.38,z],woodDark,.01,1);
box(flat,[2.5,1.75,.055],[1.8,1.65,4.42],mat(0x8c2929,0,1),.02,2);
for(let y=.9;y<=2.4;y+=.18)box(flat,[2.25,.025,.025],[1.8,y,4.38],mat(0xd1b477),0,1);
box(flat,[.65,.85,.05],[-1.9,2.0,-4.39],mat(0xddd0ad),.015,1);
box(flat,[.35,.35,.07],[-1.9,2.0,-4.34],woodDark,.02,2);
mesh(new THREE.CylinderGeometry(.28,.28,.08,24),mat(0xe6ddc8),flat,[0,2.85,0]);
mesh(new THREE.CylinderGeometry(.55,.38,.22,20),mat(0xe5d9b9,.05,.3,{emissive:0x493a20}),flat,[0,2.62,0]);
for(const x of [-3.8,3.8])box(grocery,[.12,2.3,.12],[x,1.2,-5.7],chrome,.02,2);

// Front grille with vertical bars, emblem, headlights and indicators.
box(body,[1.06,.43,.075],[0,1.0,-2.395],darkChrome,.035);
box(body,[.91,.33,.04],[0,1.0,-2.445],black,.015);
for(let x=-.39;x<=.391;x+=.13) box(body,[.025,.3,.025],[x,1.0,-2.47],chrome,.008);
sphere(body,[0,1.0,-2.51],[.09,.085,.025],chrome);
for(const s of [-1,1]){
  const h=mesh(new THREE.CylinderGeometry(.205,.205,.085,32),chrome,body,[s*.72,1.06,-2.43],[Math.PI/2,0,0]);
  mesh(new THREE.CylinderGeometry(.165,.165,.09,32),headlightMat,body,[s*.72,1.06,-2.48],[Math.PI/2,0,0]);
  box(body,[.25,.11,.07],[s*.72,.79,-2.43],amber,.035);
  box(body,[.24,.1,.07],[s*.72,.78,2.4],red,.025);
  box(body,[.23,.17,.08],[s*.73,1.0,2.405],red,.035);
  box(body,[.16,.11,.075],[s*.73,.83,2.41],amber,.02);
}
// Chrome bumpers, overriders and rubber strips.
for(const z of [-2.43,2.43]){
  box(body,[2.08,.13,.16],[0,.69,z],chrome,.055,5);
  box(body,[1.85,.035,.035],[0,.69,z+(z<0?-.09:.09)],black,.012);
  for(const s of [-1,1]) box(body,[.1,.28,.1],[s*.72,.78,z],chrome,.025);
}
box(body,[.82,.08,.035],[0,1.3,-2.39],chrome,.025);
box(body,[.62,.045,.025],[0,1.28,2.39],chrome,.015);
box(body,[1.42,.045,.025],[0,1.42,2.39],chrome,.015);

// Trunk lettering and fuel cap.
for(let i=0;i<5;i++) box(body,[.055,.035,.018],[ -.22+i*.11,1.19,2.405],chrome,.01);
sphere(body,[.91,1.12,1.72],[.035,.055,.025],chrome);

// Wheels with sidewall, tread, stamped steel rims, lug nuts and suspension hints.
const wheels=[];
for(const s of [-1,1]) for(const z of [-1.48,1.48]){
  // Steering happens around a fixed kingpin pivot; wheel spin is isolated in its child.
  const steeringPivot=new THREE.Group();
  steeringPivot.position.set(s*1.0,.57,z);
  car.add(steeringPivot);
  const wheel=new THREE.Group(); steeringPivot.add(wheel);
  const tire=mesh(new THREE.CylinderGeometry(.49,.49,.27,40),rubber,wheel,[0,0,0],[0,0,Math.PI/2]);
  const sidewall=mesh(new THREE.TorusGeometry(.39,.075,12,40),tireSide,wheel,[s*.145,0,0],[0,Math.PI/2,0]);
  const rim=mesh(new THREE.CylinderGeometry(.285,.285,.285,32),rimMat,wheel,[s*.15,0,0],[0,0,Math.PI/2]);
  mesh(new THREE.CylinderGeometry(.22,.22,.29,32),darkChrome,wheel,[s*.158,0,0],[0,0,Math.PI/2]);
  mesh(new THREE.CylinderGeometry(.16,.16,.3,32),rimMat,wheel,[s*.165,0,0],[0,0,Math.PI/2]);
  mesh(new THREE.CylinderGeometry(.085,.085,.31,24),chrome,wheel,[s*.17,0,0],[0,0,Math.PI/2]);
  for(let n=0;n<8;n++){
    const a=n*Math.PI/4;
    sphere(wheel,[s*.177,Math.sin(a)*.205,Math.cos(a)*.205],[.025,.025,.025],chrome);
  }
  // Fine raised tread blocks around the circumference.
  for(let n=0;n<32;n++){
    const a=n*Math.PI*2/32;
    const tread=box(wheel,[.285,.035,.055],[0,Math.sin(a)*.485,Math.cos(a)*.485],tireSide,.008);
    tread.rotation.x=-a;
  }
  // Hub bolts and front steering knuckle are visual details only.
  wheels.push({group:wheel,pivot:steeringPivot,front:z<0,side:s});
}

// Boot inventory: one full 5 L can, one empty 5 L can and the hand-crank starter rod.
const inventoryProps = new THREE.Group(); car.add(inventoryProps);
function makeJerryCan(x,z,color){
  const can=new THREE.Group(); inventoryProps.add(can); can.position.set(x,1.48,z);
  box(can,[.32,.52,.19],[0,0,0],mat(color,.15,.48),.035,3);
  box(can,[.18,.08,.08],[0,.31,0],chrome,.02,2);
  box(can,[.13,.12,.08],[.18,.18,0],mat(0x242729),.02,2);
  return can;
}
const fullCanModel=makeJerryCan(-.38,1.31,0x9b2924);
const emptyCanModel=makeJerryCan(.38,1.31,0x8b8e8b);
const starterRod=mesh(new THREE.CylinderGeometry(.025,.025,.85,8),chrome,inventoryProps,[0,1.31,1.83],[0,0,Math.PI/2]);
let starterRodHeld=false;

// Exhaust tail pipe.
tube(body,[[.45,.45,1.65],[.45,.32,1.95],[.45,.3,2.28],[.45,.3,2.48]],.035,darkChrome);

// Ground shadow catcher under the car.
const shadow = mesh(new THREE.CircleGeometry(2.15,48),mat(0x171b1a,0,1,{transparent:true,opacity:.16}),scene,[0,-.025,0],[-Math.PI/2,0,0],false);
shadow.scale.set(1,1.65,1);

// Controls: keyboard plus touch buttons.
const keys=new Set(),physicalKeys=new Set();
let cameraMode=0, speed=0, heading=0, steering=0, rpm=0, gear=0;
let engineOn=false, ignitionOn=false, chokeOn=false, startRevTimer=0, handbrake=false, steerAngle=0;
let keyboardThrottle=false;
let clutchEngagement=1, clutchStallTimer=0;
let verticalBounce=0, roll=0, pitch=0;
let isOnFoot=false, starterHold=0, stallCountdown=85+Math.random()*55;
let activeBuilding=null;
let fuelLiters=38, fullCanLiters=5, emptyCanLiters=0, canisterCapacity=5;
let mileageKm=42150, fuelFlow=0;
let hunger=12,fatigue=8,money=350,needsTick=0,shopOpen=false;
const scooters=[];
function createScooter(z,index){
 const g=new THREE.Group();scene.add(g);g.position.set(index%2?3.0:-3.0,0,z);
 const frame=mat(index%2?0x263d65:0x9b3f32,.25,.45),wheel=mat(0x17191a,0,.9),metal=mat(0x9ca5a5,.8,.3);
 for(const wz of [-.48,.48]){const w=mesh(new THREE.TorusGeometry(.19,.045,8,16),wheel,g,[0,.2,wz],[Math.PI/2,0,0]);mesh(new THREE.CylinderGeometry(.025,.025,.08,10),metal,g,[0,.2,wz],[Math.PI/2,0,0]);}
 box(g,[.12,.08,.8],[0,.38,0],frame,.025,2);box(g,[.08,.42,.1],[0,.62,-.08],frame,.02,2);box(g,[.38,.08,.12],[0,.88,-.08],black,.02,2);
 const rider=mesh(new THREE.CapsuleGeometry(.13,.48,3,6),mat(index%2?0x394d72:0x5b4b38),g,[0,1.22,.02]);sphere(g,[0,1.58,.02],[.16,.17,.16],mat(0xc69b78));
 box(g,[.24,.08,.12],[0,1.78,-.05],mat(0x282c2e),.04,2);
 const bubbleCanvas=document.createElement('canvas');bubbleCanvas.width=320;bubbleCanvas.height=80;
 const bubbleCtx=bubbleCanvas.getContext('2d');bubbleCtx.fillStyle='#f1e5c7';bubbleCtx.strokeStyle='#342f28';bubbleCtx.lineWidth=7;bubbleCtx.beginPath();bubbleCtx.roundRect(5,5,310,65,13);bubbleCtx.fill();bubbleCtx.stroke();bubbleCtx.fillStyle='#342f28';bubbleCtx.font='bold 25px Arial';bubbleCtx.textAlign='center';bubbleCtx.fillText('ВОЛГА? ФИГНЯ!',160,47);
 const bubbleTexture=new THREE.CanvasTexture(bubbleCanvas);bubbleTexture.colorSpace=THREE.SRGBColorSpace;
 const taunt=new THREE.Sprite(new THREE.SpriteMaterial({map:bubbleTexture,transparent:true,depthTest:false}));taunt.position.set(0,2.15,0);taunt.scale.set(1.8,.46,1);g.add(taunt);
 scooters.push({group:g,speed:5.2+index*.35,passed:false,taunt});
}

for(let i=0;i<4;i++)createScooter(-55-i*48,i);

// Rival: an aggressive G2 Max rider doing a wheelie beside the boulevard.
const rivalScooter=new THREE.Group();scene.add(rivalScooter);rivalScooter.position.set(6,0,-12);
const g2Frame=mat(0x202326,.55,.35),g2Tire=mat(0x111315,.02,.92),g2Metal=mat(0x858d91,.8,.28);
mesh(new THREE.TorusGeometry(.24,.065,10,22),g2Tire,rivalScooter,[0,.24,.55],[Math.PI/2,0,0]);
mesh(new THREE.TorusGeometry(.24,.065,10,22),g2Tire,rivalScooter,[0,.78,-.56],[Math.PI/2,0,0]);
box(rivalScooter,[.16,.09,1.0],[0,.43,0],g2Frame,.035,3);
box(rivalScooter,[.09,.62,.11],[0,.77,-.35],g2Frame,.025,2);
box(rivalScooter,[.48,.075,.1],[0,1.08,-.4],g2Metal,.025,2);
const rivalRider=mesh(new THREE.CapsuleGeometry(.16,.58,4,8),mat(0x252b34),rivalScooter,[0,1.28,.08],[.42,0,0]);
sphere(rivalScooter,[0,1.78,-.08],[.19,.2,.19],mat(0x20252b));
box(rivalScooter,[.4,.12,.25],[0,1.82,-.19],mat(0x333b43),.06,3);
const rivalTagCanvas=document.createElement('canvas');rivalTagCanvas.width=512;rivalTagCanvas.height=110;
const rivalTagCtx=rivalTagCanvas.getContext('2d');rivalTagCtx.fillStyle='#101820';rivalTagCtx.fillRect(0,0,512,110);
rivalTagCtx.strokeStyle='#e3b95c';rivalTagCtx.lineWidth=7;rivalTagCtx.strokeRect(4,4,504,102);
rivalTagCtx.fillStyle='#f5e8c8';rivalTagCtx.font='bold 34px Arial';rivalTagCtx.textAlign='center';rivalTagCtx.fillText('G2 MAX · ВИЛЛИ',256,70);
const rivalTag=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(rivalTagCanvas),depthTest:false}));
rivalTag.position.set(0,2.65,0);rivalTag.scale.set(3.1,.68,1);rivalScooter.add(rivalTag);
const rivalTauntCanvas=document.createElement('canvas');rivalTauntCanvas.width=512;rivalTauntCanvas.height=96;
const rivalTauntCtx=rivalTauntCanvas.getContext('2d');rivalTauntCtx.fillStyle='#f1e5c7';rivalTauntCtx.fillRect(0,0,512,96);
rivalTauntCtx.fillStyle='#39251e';rivalTauntCtx.font='bold 27px Arial';rivalTauntCtx.textAlign='center';rivalTauntCtx.fillText('ВОЛГА — ХЛАМ! Я ТЕБЯ ПОБЬЮ!',256,59);
const rivalTaunt=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(rivalTauntCanvas),depthTest:false}));
rivalTaunt.position.set(0,2.12,.05);rivalTaunt.scale.set(3.3,.62,1);rivalScooter.add(rivalTaunt);
let raceActive=false,raceStartZ=0,rivalRaceZ=0,rivalRaceSpeed=0,raceGoodShifts=0,raceDistractedUntil=0,raceElapsed=0,raceReturn=null;
let victoryCutscene=null;
const raceLength=1609.344,raceTrackX=5000,raceTrackZ=0;
const raceGround=mesh(new THREE.PlaneGeometry(100,1800),mat(0x405238,0,.98),scene,[raceTrackX,-.14,0],[-Math.PI/2,0,0],false);
const raceRoad=mesh(new THREE.PlaneGeometry(22,1720),asphalt,scene,[raceTrackX,-.075,0],[-Math.PI/2,0,0],false);
for(const x of [-8,8])mesh(new THREE.PlaneGeometry(.18,1720),laneWhite,scene,[raceTrackX+x,-.035,0],[-Math.PI/2,0,0],false);
for(let z=-820;z<=820;z+=20)for(const x of [-3.8,3.8])mesh(new THREE.PlaneGeometry(.12,8),laneWhite,scene,[raceTrackX+x,-.035,z],[-Math.PI/2,0,0],false);
for(const z of [-849,760])for(let x=-11;x<=11;x+=2)box(scene,[1.8,.75,.35],[raceTrackX+x,.38,z],mat(0xe4e0d2),.025,2);
const raceScooter=new THREE.Group();scene.add(raceScooter);raceScooter.visible=false;
const raceWheelMat=mat(0x101214,.02,.9),raceScootMat=mat(0x222a31,.45,.42);
for(const z of [-.55,.55])mesh(new THREE.TorusGeometry(.24,.065,10,22),raceWheelMat,raceScooter,[0,.24,z],[Math.PI/2,0,0]);
box(raceScooter,[.18,.1,1.05],[0,.45,0],raceScootMat,.03,3);
box(raceScooter,[.1,.65,.12],[0,.82,-.38],raceScootMat,.02,2);
box(raceScooter,[.48,.08,.12],[0,1.16,-.4],g2Metal,.025,2);
mesh(new THREE.CapsuleGeometry(.15,.55,4,8),mat(0x283343),raceScooter,[0,1.38,.05],[.1,0,0]);
sphere(raceScooter,[0,1.86,.02],[.17,.18,.17],mat(0x20252b));
function startOneMileDrag(){
 if(raceActive)return;
 if(Math.abs(speed)>1.0){notify('ОСТАНОВИ ВОЛГУ ПЕРЕД ЗАЕЗДОМ');return;}
 raceReturn={x:car.position.x,z:car.position.z,heading};
 if(activeBuilding){activeBuilding.interior.visible=false;activeBuilding.exterior.visible=true;activeBuilding=null;}
 isOnFoot=false;player.visible=false;
 raceActive=true;raceStartZ=760;rivalRaceZ=760;rivalRaceSpeed=0;raceGoodShifts=0;raceDistractedUntil=0;raceElapsed=0;
 car.position.set(raceTrackX,0,raceStartZ);car.rotation.set(0,0,0);heading=0;speed=0;steering=0;
 engineOn=true;ignitionOn=true;gear=1;clutchEngagement=1;rpm=1450;startRevTimer=2.4;clutchStallTimer=0;fuelLiters=Math.max(fuelLiters,5);
 raceScooter.position.set(raceTrackX+3.5,0,rivalRaceZ);raceScooter.visible=true;
 $('raceHud')?.classList.add('active');if($('raceDistance'))$('raceDistance').textContent='0 / 1609 м';
 notify('ДРАГ НА 1 МИЛЮ! ПЕРВЫЙ ДО ФИНИША — ПОЕХАЛИ!');
}
function finishDrag(playerWon){
 raceActive=false;$('raceHud')?.classList.remove('active');
 if(playerWon){
  money+=1000000;
  raceScooter.visible=true;
  raceScooter.position.set(raceTrackX+3.5,0,car.position.z+8);
  $('victoryCutscene')?.classList.add('active');
  $('victoryTitle').textContent='ФИНИШ!';
  $('victorySubtitle').textContent='ВОЛГА ВЫРВАЛА ПОБЕДУ У G2 MAX';
  $('victoryReward').textContent='₴ 1 000 000';
  victoryCutscene={elapsed:0,baseAngle:0};
  notify('ПОБЕДА! +₴1 000 000 · G2 MAX ОСТАЛСЯ ПОЗАДИ!');
  updateNeeds(0);
  return;
 }
 raceScooter.visible=false;
 notify('G2 MAX ПЕРВЫМ НА ФИНИШЕ. ПОПРОБУЙ ЕЩЁ РАЗ!');
 if(raceReturn){car.position.set(raceReturn.x,0,raceReturn.z);heading=raceReturn.heading;car.rotation.y=heading;}
 speed=0;gear=0;engineOn=false;ignitionOn=false;rpm=0;raceReturn=null;
 updateNeeds(0);
}
function updateVictoryCutscene(dt){
 if(!victoryCutscene)return;
 const cut=victoryCutscene;cut.elapsed+=dt;
 const t=cut.elapsed;
 const radius=THREE.MathUtils.lerp(11,6,Math.min(1,t/6));
 const angle=t*1.65;
 camera.position.set(car.position.x+Math.sin(angle)*radius,3.4+Math.sin(t*2.1)*.55,car.position.z+Math.cos(angle)*radius);
 camera.lookAt(car.position.x,1.05,car.position.z);
 const title=$('victoryTitle'),subtitle=$('victorySubtitle');
 if(t>2.0&&t<4.15){
  if(title&&title.textContent!=='САМОКАТ В ПЫЛИ'){title.textContent='САМОКАТ В ПЫЛИ';subtitle.textContent='ТВОЯ ВОЛГА — КОРОЛЬ ЭТОЙ ТРАССЫ';}
 }else if(t>=4.15){
  if(title&&title.textContent!=='МИЛЛИОН ТВОЙ!'){title.textContent='МИЛЛИОН ТВОЙ!';subtitle.textContent='G2 MAX БОЛЬШЕ НЕ ВЫЗЫВАЕТСЯ';}
 }
 if(t>=7.6){
  victoryCutscene=null;
  $('victoryCutscene')?.classList.remove('active');
  raceScooter.visible=false;
  if(raceReturn){car.position.set(raceReturn.x,0,raceReturn.z);heading=raceReturn.heading;car.rotation.y=heading;}
  speed=0;gear=0;engineOn=false;ignitionOn=false;rpm=0;raceReturn=null;
  camera.position.set(car.position.x+Math.sin(heading)*8.8,4,car.position.z+Math.cos(heading)*8.8);
  camera.lookAt(car.position.x,1.05,car.position.z);
  notify('НАГРАДА ПОЛУЧЕНА · +₴1 000 000');
 }
}
function updateDrag(dt){
 if(!raceActive)return;
 raceElapsed+=dt;
 const distracted=raceElapsed<raceDistractedUntil;
 const target=distracted?15.5:38.89; // 140 km/h maximum when focused.
 rivalRaceSpeed=Math.min(target,rivalRaceSpeed+(distracted?2.5:6.8)*dt);
 rivalRaceZ-=rivalRaceSpeed*dt;
 raceScooter.position.z=rivalRaceZ;
 const playerDistance=Math.max(0,raceStartZ-car.position.z),rivalDistance=Math.max(0,raceStartZ-rivalRaceZ);
 const d=$('raceDistance');if(d)d.textContent=Math.min(raceLength,Math.round(playerDistance))+' / 1609 м';
 const status=$('raceStatus');if(status)status.textContent=distracted?'СОПЕРНИК ОТВЛЁКСЯ! ДАВИ!':'САМОКАТ: '+Math.round(rivalRaceSpeed*3.6)+' км/ч · 140 км/ч МАКС.';
 if(playerDistance>=raceLength){finishDrag(true);return;}
 if(rivalDistance>=raceLength){finishDrag(false);}
}

function updateNeeds(dt){
 if(!isOnFoot&&engineOn)hunger=Math.min(100,hunger+dt*.018);
 else if(isOnFoot)hunger=Math.min(100,hunger+dt*.025);
 if(isOnFoot)fatigue=Math.min(100,fatigue+dt*.018);else if(engineOn)fatigue=Math.min(100,fatigue+dt*.009);
 
 needsTick+=dt;if(needsTick<.25)return;needsTick=0;
 const hv=$('hungerValue'),fv=$('fatigueValue'),mv=$('moneyValue'),hb=$('hungerBar'),fb=$('fatigueBar');
 if(hv)hv.textContent=Math.round(hunger)+'%';if(fv)fv.textContent=Math.round(fatigue)+'%';if(mv)mv.textContent='₴ '+money;
 if(hb)hb.style.width=hunger+'%';if(fb)fb.style.width=fatigue+'%';
 if(hunger>85&&Math.round(hunger)%10===0){};
}
function buyFood(kind){
 if(!activeBuilding||activeBuilding.kind!=='shop'){notify('ЗАЙДИ В ПРОДУКТОВЫЙ МАГАЗИН');return;}
 const items={bread:[35,18],sandwich:[65,32],stew:[95,48],water:[20,5]};const item=items[kind];if(!item)return;
 if(money<item[0]){notify('НЕ ХВАТАЕТ ДЕНЕГ');return;}
 money-=item[0];hunger=Math.max(0,hunger-item[1]);notify('ПОКУПКА СОВЕРШЕНА · СЫТОСТЬ '+Math.round(100-hunger)+'%');updateNeeds(0);
}
function openShop(){shopOpen=true;$('shopPanel')?.classList.add('open');}
function closeShop(){shopOpen=false;$('shopPanel')?.classList.remove('open');}
$('shopClose')?.addEventListener('click',closeShop);
document.querySelectorAll('[data-food]').forEach(button=>button.addEventListener('click',()=>buyFood(button.dataset.food)));
addEventListener('keydown',e=>{if(e.code==='Escape'&&shopOpen)closeShop();});
let gameTime=0, promptText='';
let dayMinutes=8*60+30;
const daySky=new THREE.Color(0x9eabb0),nightSky=new THREE.Color(0x081321),dawnSky=new THREE.Color(0x9a716c);
const dayFog=new THREE.Color(0x9eabb0),nightFog=new THREE.Color(0x101b2b);
const _skyColor=new THREE.Color(),_fogColor=new THREE.Color();
function updateDayNight(dt){
 dayMinutes=(dayMinutes+dt*1.2)%1440;
 const hour=dayMinutes/60,angle=(dayMinutes/1440)*Math.PI*2-Math.PI/2;
 const sunHeight=Math.sin(angle),daylight=THREE.MathUtils.clamp((sunHeight+.10)/.48,0,1);
 const twilight=THREE.MathUtils.clamp(1-Math.abs(sunHeight)*5,0,1)*(1-daylight);
 const focus=isOnFoot?player.position:car.position;
 sun.target.position.set(focus.x,0,focus.z);
 sun.position.set(focus.x+Math.cos(angle)*80,Math.max(10,sunHeight*90),focus.z+22);
 sun.intensity=.08+daylight*3.05;
 sun.color.setRGB(1,.72+daylight*.21,.55+daylight*.36);
 hemiLight.intensity=.28+daylight*1.45;
 if(scene.environment)scene.environmentIntensity=.22+daylight*.68;
 _skyColor.copy(nightSky).lerp(dawnSky,twilight*.62).lerp(daySky,daylight);
 scene.background.copy(_skyColor);
 _fogColor.copy(nightFog).lerp(dayFog,daylight).lerp(dawnSky,twilight*.22);
 scene.fog.color.copy(_fogColor);
 renderer.toneMappingExposure=.78+daylight*.34;
 lampGlow.emissiveIntensity=.12+(1-daylight)*2.2;
 windowLit.emissiveIntensity=.08+(1-daylight)*1.25;
 const clockEl=$('clockHud');if(clockEl){const hh=Math.floor(hour),mm=Math.floor((dayMinutes%60)/5)*5;clockEl.textContent=(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm+' · '+(hour>=6&&hour<19?'ДЕНЬ':'НОЧЬ');}
}

let toastTimer;
function notify(message){toast.textContent=message;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),2200)}
function setCameraMode(){cameraMode=(cameraMode+1)%4;notify(['КАМЕРА: СЗАДИ','КАМЕРА: КАПОТ','КАМЕРА: САЛОН','КАМЕРА: СВЕРХУ'][cameraMode])}
function randomizeCarSpawn(){
  // Spawn on the main boulevard, at a random point and facing either direction.
  const z=THREE.MathUtils.randFloat(-270,270);
  heading=Math.random()<.5?0:Math.PI;
  car.position.set(0,0,z);car.rotation.set(0,heading,0);
  speed=0;steering=0;steerAngle=0;clutchStallTimer=0;
}
function resetCar(){if(activeBuilding){activeBuilding.interior.visible=false;activeBuilding.exterior.visible=true;activeBuilding=null;}randomizeCarSpawn();rpm=0;gear=0;engineOn=false;ignitionOn=false;chokeOn=false;startRevTimer=0;clutchEngagement=1;hoodOpen=false;trunkOpen=false;hoodHinge.rotation.x=0;trunkHinge.rotation.x=0;isOnFoot=false;player.visible=false;starterHold=0;camera.position.set(car.position.x+Math.sin(heading)*8.8,4,car.position.z+Math.cos(heading)*8.8);camera.lookAt(car.position.x,1,car.position.z);notify('ВОЛГА ВОЗВРАЩЕНА · НОВОЕ СЛУЧАЙНОЕ МЕСТО');}
const player=new THREE.Group(); scene.add(player);
const playerBody=mesh(new THREE.CapsuleGeometry(.28,.82,4,8),mat(0x303c4a),player,[0,.88,0]);
const playerHead=sphere(player,[0,1.55,0],[.23,.25,.23],mat(0xc69b78));
const playerLegL=mesh(new THREE.CylinderGeometry(.09,.1,.65,8),mat(0x252a30),player,[-.13,.34,0]);
const playerLegR=mesh(new THREE.CylinderGeometry(.09,.1,.65,8),mat(0x252a30),player,[.13,.34,0]);
const heldStarterRod=mesh(new THREE.CylinderGeometry(.025,.025,.85,8),chrome,player,[.38,1.05,-.28],[0,0,Math.PI/2]);
heldStarterRod.visible=false;
player.visible=false;
randomizeCarSpawn();
camera.position.set(car.position.x+Math.sin(heading)*8.8,4,car.position.z+Math.cos(heading)*8.8);
camera.lookAt(car.position.x,1,car.position.z);
const prompt=$('gamePrompt');
function updatePrompt(text){if(prompt)prompt.textContent=text;}
function worldPoint(localX,localZ){
  const a=heading;
  return new THREE.Vector3(car.position.x+localX*Math.cos(a)+localZ*Math.sin(a),0,car.position.z-localX*Math.sin(a)+localZ*Math.cos(a));
}
function exitCar(){
  if(Math.abs(speed)>1.2){notify('СНАЧАЛА ОСТАНОВИ ВОЛГУ');return;}
  const p=worldPoint(-1.65,.15); player.position.copy(p); player.rotation.y=heading;
  player.visible=true; isOnFoot=true; speed=0; notify('ТЫ ВЫШЕЛ ИЗ МАШИНЫ · E У ДВЕРИ — СЕСТЬ');
}
function enterCar(){
  if(Math.hypot(player.position.x-car.position.x,player.position.z-car.position.z)>3.0)return;
  isOnFoot=false;player.visible=false;starterHold=0;notify('ТЫ СЕЛ В ВОЛГУ');
}
function nearestBuilding(){
  let best=null,bestDistance=Infinity;
  for(const b of enterableBuildings){
    const distance=Math.hypot(player.position.x-b.doorX,player.position.z-b.doorZ);
    if(distance<2.2&&distance<bestDistance){best=b;bestDistance=distance;}
  }
  return best;
}
function enterBuilding(b){
  if(!b)return;
  activeBuilding=b;b.exterior.visible=false;b.interior.visible=true;
  player.position.set(b.x,0,b.z);player.rotation.y=0;
  notify('ТЫ ВОШЁЛ: '+b.name+' · E — ВЫЙТИ'+(b.kind==='shop'?' · B — МАГАЗИН':b.kind==='home'?' · P — ОТДОХНУТЬ':''));
 if(b.kind==='shop')openShop();
}
function leaveBuilding(){
  if(!activeBuilding)return;
  const b=activeBuilding;if(b.kind==='shop')closeShop();b.interior.visible=false;b.exterior.visible=true;
  player.position.set(b.doorX,0,b.doorZ-1.2);activeBuilding=null;
  notify('ТЫ ВЫШЕЛ НА УЛИЦУ');
}
function inStation(x,z){return Math.abs(x-stationX)<9 && Math.abs(z-stationZ)<11;}
function refuelAtStation(){
  if(!inStation(car.position.x,car.position.z)){notify('ПОДЪЕДЬ К КОЛОНКЕ АЗС');return;}
  if(engineOn){notify('ЗАГЛУШИ ДВИГАТЕЛЬ ПЕРЕД ЗАПРАВКОЙ');return;}
  const before=fuelLiters;
  fuelLiters=55;
  fullCanLiters=5;
  emptyCanLiters=5;
  notify('АЗС: БАК + КАНИСТРЫ ЗАПРАВЛЕНЫ');
}
function pourCanIntoTank(){
  if(Math.hypot(player.position.x-car.position.x,player.position.z-car.position.z)>3.4){notify('ПОДОЙДИ К БАГАЖНИКУ');return;}
  if(fuelLiters>=55){notify('БАК УЖЕ ПОЛОН');return;}
  const totalCan=fullCanLiters+emptyCanLiters;
  if(totalCan<=0){notify('ОБЕ КАНИСТРЫ ПУСТЫ');return;}
  let need=55-fuelLiters,poured=0;
  const fromMain=Math.min(fullCanLiters,need);
  fullCanLiters-=fromMain;need-=fromMain;poured+=fromMain;
  if(need>0&&emptyCanLiters>0){
    const fromReserve=Math.min(emptyCanLiters,need);
    emptyCanLiters-=fromReserve;poured+=fromReserve;
  }
  fuelLiters+=poured;
  notify('В БАК ЗАЛИТО '+poured.toFixed(1)+' Л · ОСТАТОК '+fullCanLiters.toFixed(1)+'+'+emptyCanLiters.toFixed(1)+' Л');
}
let ePressedInCar=false;
function shiftGear(next){
  if(!keys.has('KeyC')){notify('ПЕРЕКЛЮЧЕНИЕ НЕВОЗМОЖНО — ВЫЖМИ СЦЕПЛЕНИЕ (C)');return;}
  if(Math.abs(speed)>0.45 && next===-1){notify('ЗАДНЮЮ ВКЛЮЧАЙ ТОЛЬКО ПОСЛЕ ПОЛНОЙ ОСТАНОВКИ');return;}
  if(next===gear)return;
  if(next>=1&&speed<-.4){notify('СНАЧАЛА ОСТАНОВИСЬ ПЕРЕД ВКЛЮЧЕНИЕМ ПЕРЕДАЧИ');return;}
  if(next>=1&&next<gear){
    const ratios=[0,3.54,2.26,1.45,1.0];
    const estimatedRpm=850+Math.abs(speed)*ratios[next]*72;
    if(estimatedRpm>5200){notify('РАНО ПОНИЖАТЬ — ДВИГАТЕЛЬ ПЕРЕКРУТИТСЯ');return;}
  }
  gear=THREE.MathUtils.clamp(next,-1,4);
  if(raceActive&&rpm>=1900&&rpm<=4700){
    raceGoodShifts++;
    if(raceGoodShifts>=3&&raceDistractedUntil<raceElapsed){raceDistractedUntil=raceElapsed+3.4;notify('ОН ОТВЛЁКСЯ НА ТВОИ ПЕРЕКЛЮЧЕНИЯ! ОБГОНЯЙ!');}
  }
  clutchStallTimer=0;
  notify('КОРОБКА: '+(gear===-1?'ЗАДНЯЯ':gear===0?'НЕЙТРАЛЬ':gear+'-Я ПЕРЕДАЧА'));
}
addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  physicalKeys.add(e.code);keys.add(e.code);
  if(e.code==='KeyT'&&!e.repeat&&!raceActive){
    const nearRival=Math.hypot((isOnFoot?player.position.x:car.position.x)-rivalScooter.position.x,(isOnFoot?player.position.z:car.position.z)-rivalScooter.position.z)<14;
    if(nearRival)startOneMileDrag();
    else notify('ПОДЪЕДЬ К САМОКАТЧИКУ G2 MAX И НАЖМИ T');
  }
  if(e.code==='KeyV'&&!e.repeat&&!isOnFoot)setCameraMode();
  if(e.code==='KeyB'&&!e.repeat&&isOnFoot&&activeBuilding?.kind==='shop')openShop();
  if(e.code==='KeyP'&&!e.repeat&&isOnFoot&&activeBuilding?.kind==='home'){
    const atBed=Math.hypot(player.position.x-activeBuilding.x,player.position.z-(activeBuilding.z-1.6))<2.25;
    if(atBed){fatigue=0;hunger=Math.min(100,hunger+12);dayMinutes=7*60;notify('ТЫ ПРОСПАЛ ДО 07:00 · УСТАЛОСТЬ СБРОШЕНА');updateNeeds(0);}
    else notify('ПОДОЙДИ К КРОВАТИ, ЧТОБЫ ЛЕЧЬ СПАТЬ');
  }
  if(e.code==='Backspace'&&!e.repeat)resetCar();
  if(e.code==='KeyI'&&!e.repeat&&!isOnFoot){engineOn=false;ignitionOn=false;rpm=0;startRevTimer=0;notify('ДВИГАТЕЛЬ ЗАГЛУШЕН · ЗАЖИГАНИЕ ВЫКЛЮЧЕНО');}
  if(e.code==='KeyK'&&!e.repeat&&!isOnFoot){ignitionOn=!ignitionOn;if(!ignitionOn){engineOn=false;rpm=0;}notify(ignitionOn?'ЗАЖИГАНИЕ ВКЛЮЧЕНО':'ЗАЖИГАНИЕ ВЫКЛЮЧЕНО');}
  if(e.code==='KeyZ'&&!e.repeat&&!isOnFoot){notify('УДЕРЖИВАЙ Z И РЕГУЛИРУЙ ПОДСОС ПЕДАЛЬЮ ГАЗА');}
  if((e.code==='KeyH'||e.code==='KeyO')&&!e.repeat){
    if(Math.abs(speed)>.1){notify('ОСТАНОВИ ВОЛГУ ПЕРЕД ОТКРЫТИЕМ');}
    else if(e.code==='KeyH'){hoodOpen=!hoodOpen;notify(hoodOpen?'КАПОТ ОТКРЫТ':'КАПОТ ЗАКРЫТ');}
    else{trunkOpen=!trunkOpen;notify(trunkOpen?'БАГАЖНИК ОТКРЫТ':'БАГАЖНИК ЗАКРЫТ');}
  }
  if(e.code==='KeyE'&&!e.repeat){
    ePressedInCar=!isOnFoot;
    if(!isOnFoot){if(engineOn)exitCar();}
    else if(activeBuilding)leaveBuilding();
    else {
      const door=worldPoint(-1.65,.15),boot=worldPoint(0,2.55);
      if(Math.hypot(player.position.x-boot.x,player.position.z-boot.z)<2.0){
        if(!trunkOpen)notify('СНАЧАЛА ОТКРОЙ БАГАЖНИК (O)');
        else if(!starterRodHeld){starterRodHeld=true;starterRod.visible=false;heldStarterRod.visible=true;notify('РУЧКА ЗАВОДА ВЗЯТА ИЗ БАГАЖНИКА · ИДИ К РАДИАТОРУ');}
        else{starterRodHeld=false;starterRod.visible=true;heldStarterRod.visible=false;notify('РУЧКА ЗАВОДА ПОЛОЖЕНА В БАГАЖНИК');}
      }else if(Math.hypot(player.position.x-door.x,player.position.z-door.z)<1.9)enterCar();
      else enterBuilding(nearestBuilding());
    }
  }
  if(!isOnFoot&&!e.repeat){
    if(e.code==='Digit0'||e.code==='Numpad0'||e.code==='KeyN')shiftGear(0);
    if(e.code==='Digit1'||e.code==='Numpad1')shiftGear(1);
    if(e.code==='Digit2'||e.code==='Numpad2')shiftGear(2);
    if(e.code==='Digit3'||e.code==='Numpad3')shiftGear(3);
    if(e.code==='Digit4'||e.code==='Numpad4')shiftGear(4);
    // Sequential manual shifting: Shift = up, Ctrl = down.
    if(e.code==='ShiftLeft'||e.code==='ShiftRight')shiftGear(Math.min(4,gear+1));
    if(e.code==='ControlLeft'||e.code==='ControlRight')shiftGear(Math.max(0,gear-1));
    if(e.code==='KeyX')shiftGear(-1);
    if(e.code==='KeyR'&&!isOnFoot)refuelAtStation();
  }
});
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat&&isOnFoot)pourCanIntoTank();});
addEventListener('keyup',e=>{
  physicalKeys.delete(e.code);if(!gamepadVirtualKeys.has(e.code))keys.delete(e.code);
  if(e.code==='KeyE'){if(ePressedInCar&&!isOnFoot&&!engineOn&&starterHold<.25)exitCar();ePressedInCar=false;}
});
// Touch controls use captured pointer IDs and explicit pressed state.
// This prevents Android text selection, accidental early releases and stuck keys.
const activeTouchPointers=new Map();
document.querySelectorAll('.touch-controls [data-key]').forEach(button=>{
  const code=button.dataset.key;
  const release=(pointerId)=>{
    const active=activeTouchPointers.get(button);
    if(active===undefined||(pointerId!==undefined&&active!==pointerId))return;
    activeTouchPointers.delete(button);
    window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    button.classList.remove('pressed');
  };
  button.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    e.preventDefault();
    if(activeTouchPointers.has(button))return;
    activeTouchPointers.set(button,e.pointerId);
    try{button.setPointerCapture(e.pointerId);}catch{}
    window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
    button.classList.add('pressed');
  });
  button.addEventListener('pointerup',e=>{e.preventDefault();release(e.pointerId);});
  button.addEventListener('pointercancel',e=>{e.preventDefault();release(e.pointerId);});
  button.addEventListener('lostpointercapture',e=>release(e.pointerId));
  button.addEventListener('contextmenu',e=>e.preventDefault());
  button.addEventListener('dragstart',e=>e.preventDefault());
});

// Phone devices are deliberately blocked: the manual-transmission controls are not safe or practical on a small touchscreen.
const isPhoneDevice=!!(navigator.userAgentData?.mobile || /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent));
if(isPhoneDevice){
  document.documentElement.classList.add('phone-blocked');
  // Stop the simulation loop from consuming CPU/GPU on a blocked phone.
  window.__VOLGA_PHONE_BLOCKED__=true;
}

// Explicit PC/tablet mode switch. Keyboard remains active in either mode.
const controlModeButton=$('controlModeButton');
const controlModeStorageKey='volga-control-mode-v2';
function setControlMode(mode,save=true){
  const selected=mode==='tablet'?'tablet':'pc';
  document.body.dataset.controlMode=selected;
  if(controlModeButton)controlModeButton.textContent='РЕЖИМ: '+(selected==='tablet'?'ПЛАНШЕТ':'ПК');
  if(save){try{localStorage.setItem(controlModeStorageKey,selected);}catch{}}
}
let savedControlMode=null;
try{savedControlMode=localStorage.getItem(controlModeStorageKey);}catch{}
setControlMode(savedControlMode||(matchMedia('(pointer: coarse)').matches?'tablet':'pc'),false);
controlModeButton?.addEventListener('click',()=>setControlMode(document.body.dataset.controlMode==='tablet'?'pc':'tablet'));
$('cameraButton')?.addEventListener('click',setCameraMode);
addEventListener('blur',()=>{
  keys.clear();physicalKeys.clear();gamepadVirtualKeys.clear();
  gamepadSteeringKey=null;gamepadChokeHeld=false;gamepadStarterHeld=false;keyboardThrottle=false;ePressedInCar=false;
  activeTouchPointers.clear();
  document.querySelectorAll('.touch-controls button.pressed').forEach(b=>b.classList.remove('pressed'));
});

// Gamepad API: standard mapping defaults plus fully remappable buttons and steering axis.
const gamepadDefaults={
  gas:7,brake:6,clutch:2,handbrake:1,
  shiftUp:-1,shiftDown:-1,
  gear1:12,gear2:13,gear3:14,gear4:15,neutral:5,reverse:4,
  steerLeft:-1,steerRight:-1,
  exit:3,starter:-1,camera:9,engineOff:8,ignition:0,choke:10,
  hood:11,trunk:16,refuel:-1,pourCan:-1,dragRace:-1,shop:-1,sleep:-1,run:-1,resetCar:-1
};
const gamepadLabels={
  gas:'Газ',brake:'Тормоз',clutch:'Сцепление',handbrake:'Ручник',
  shiftUp:'Передача выше (лепесток)',shiftDown:'Передача ниже (лепесток)',
  gear1:'1-я передача',gear2:'2-я передача',gear3:'3-я передача',gear4:'4-я передача',neutral:'Нейтраль',reverse:'Задняя',
  steerLeft:'Руль влево (кнопка)',steerRight:'Руль вправо (кнопка)',
  exit:'Сесть / выйти / стартер',starter:'Стартер (отдельно)',camera:'Смена камеры',engineOff:'Заглушить двигатель',ignition:'Зажигание',choke:'Подсос',
  hood:'Капот',trunk:'Багажник',refuel:'АЗС: заправка (R)',pourCan:'Канистра → бак (F)',
  dragRace:'Драг 1 миля (T)',shop:'Магазин (B)',sleep:'Сон дома (P)',run:'Бег пешком (Shift)',resetCar:'Сброс машины'
};
let gamepadMap={...gamepadDefaults},steerAxis=0,gasAxis=-1,brakeAxis=-1,clutchAxis=-1,gamepadDeadzone=.12,captureGamepadAction=null;
let selectedGamepadIndex=-1,selectedPedalGamepadIndex=-1;
try{
  const saved=JSON.parse(localStorage.getItem('volga-gamepad-map-v2')||'null');
  if(saved?.buttons)gamepadMap={...gamepadMap,...saved.buttons};
  if(Number.isInteger(saved?.steerAxis))steerAxis=saved.steerAxis;
  for(const k of ['gasAxis','brakeAxis','clutchAxis'])if(Number.isInteger(saved?.[k])){if(k==='gasAxis')gasAxis=saved[k];else if(k==='brakeAxis')brakeAxis=saved[k];else if(k==='clutchAxis')clutchAxis=saved[k];}
  if(Number.isFinite(saved?.deadzone))gamepadDeadzone=THREE.MathUtils.clamp(saved.deadzone,.05,.4);
  if(Number.isInteger(saved?.selectedIndex))selectedGamepadIndex=saved.selectedIndex;if(Number.isInteger(saved?.pedalIndex))selectedPedalGamepadIndex=saved.pedalIndex;
}catch{}
const gamepadStatus=$('gamepadStatus'),gamepadMappings=$('gamepadMappings'),gamepadPanel=$('gamepadPanel'),gamepadDeviceSelect=$('gamepadDevice'),gamepadPedalSelect=$('gamepadPedalDevice');
function saveGamepadMap(){try{localStorage.setItem('volga-gamepad-map-v2',JSON.stringify({buttons:gamepadMap,steerAxis,gasAxis,brakeAxis,clutchAxis,deadzone:gamepadDeadzone,selectedIndex:selectedGamepadIndex,pedalIndex:selectedPedalGamepadIndex}));}catch{}}
// EGW102 mapping from the manufacturer's manual: 270° wheel, X steering axis,
// Y-axis split pedals in DirectInput, LT/RT triggers in XInput.
const egw102Presets={
 'egw102-dinput':{
  buttons:{...gamepadDefaults,gas:-1,brake:-1,clutch:4,handbrake:5,gear1:0,gear2:1,gear3:2,gear4:3,neutral:-1,reverse:-1,exit:10,camera:11,engineOff:9,ignition:8,choke:6,hood:-1,trunk:-1},
  steerAxis:0,gasAxis:-3,brakeAxis:1,clutchAxis:-1,deadzone:.08
 },
 'egw102-xinput':{
  buttons:{...gamepadDefaults,gas:7,brake:6,clutch:4,handbrake:5,gear1:3,gear2:1,gear3:0,gear4:2,neutral:12,reverse:13,exit:8,camera:9,engineOff:10,ignition:11,choke:-1,hood:14,trunk:15},
  steerAxis:0,gasAxis:-1,brakeAxis:-1,clutchAxis:-1,deadzone:.08
 }
};
function applyWheelPreset(){
 const id=$('wheelPreset')?.value||'egw102-dinput',preset=egw102Presets[id];
 if(!preset)return;
 gamepadMap={...preset.buttons};steerAxis=preset.steerAxis;gasAxis=preset.gasAxis;
 brakeAxis=preset.brakeAxis;clutchAxis=preset.clutchAxis;gamepadDeadzone=preset.deadzone;
 captureGamepadAction=null;saveGamepadMap();
 const gp=(navigator.getGamepads?.()||[]).find(p=>p&&p.index===selectedGamepadIndex);
 renderGamepadMappings(gp?.axes.length||8);
 if(gamepadStatus)gamepadStatus.textContent=id.endsWith('dinput')
  ?'EGW102 DirectInput: руль — ось 0; газ — ось 1 с инверсией; тормоз — ось 1 без инверсии.'
  :'Пресет EGW102 XInput применён. Проверь LT/RT и кнопки на своём экземпляре.';
 notify('ПРЕСЕТ ESPERANZA EGW102 ПРИМЕНЁН');
}
$('applyWheelPreset')?.addEventListener('click',applyWheelPreset);
function renderGamepadMappings(axisCount=8){
  if(!gamepadMappings)return;
  gamepadMappings.innerHTML='';
  for(const [action,label] of Object.entries(gamepadLabels)){
    const row=document.createElement('div');row.className='mapping-row mapping-button-row';
    const name=document.createElement('span');name.textContent=label;
    const assigned=gamepadMap[action];
    const value=document.createElement('kbd');value.textContent=Number.isInteger(assigned)&&assigned>=0?'Кнопка '+assigned:'—';
    const assign=document.createElement('button');assign.type='button';assign.textContent=captureGamepadAction===action?'НАЖМИ…':'НАЗНАЧИТЬ';
    assign.addEventListener('click',()=>{captureGamepadAction=captureGamepadAction===action?null:action;renderGamepadMappings(axisCount);});
    const clear=document.createElement('button');clear.type='button';clear.className='mapping-clear';clear.title='Очистить назначение';clear.textContent='✕';
    clear.addEventListener('click',()=>{gamepadMap[action]=-1;if(captureGamepadAction===action)captureGamepadAction=null;saveGamepadMap();renderGamepadMappings(axisCount);});
    row.append(name,value,assign,clear);gamepadMappings.append(row);
  }
  const axisOptions=()=>'<option value="-1">Не используется</option>'+Array.from({length:Math.max(8,axisCount)},(_,i)=>'<option value="'+i+'">Ось '+i+'</option><option value="'+(-i-2)+'">Ось '+i+' · инверсия</option>').join('');
  for(const [key,label] of [['steerAxis','Руль'],['gasAxis','Педаль газа'],['brakeAxis','Педаль тормоза'],['clutchAxis','Педаль сцепления']]){
    const row=document.createElement('label');row.className='mapping-row';
    row.innerHTML='<span>'+label+'</span><select data-axis="'+key+'">'+axisOptions()+'</select><span></span>';
    const select=row.querySelector('select');select.value=String(({steerAxis,gasAxis,brakeAxis,clutchAxis})[key]);
    select.addEventListener('change',()=>{const v=Number(select.value);if(key==='steerAxis')steerAxis=v;else if(key==='gasAxis')gasAxis=v;else if(key==='brakeAxis')brakeAxis=v;else if(key==='clutchAxis')clutchAxis=v;saveGamepadMap();});
    gamepadMappings.append(row);
  }
  const deadRow=document.createElement('label');deadRow.className='mapping-row';
  deadRow.innerHTML='<span>Мёртвая зона</span><input type="range" min="5" max="40" value="'+Math.round(gamepadDeadzone*100)+'"><output>'+Math.round(gamepadDeadzone*100)+'%</output>';
  gamepadMappings.append(deadRow);
  const slider=deadRow.querySelector('input'),output=deadRow.querySelector('output');
  slider.addEventListener('input',()=>{gamepadDeadzone=Number(slider.value)/100;output.value=slider.value+'%';saveGamepadMap();});
}
renderGamepadMappings();
function refreshGamepadChoices(){
  if(!gamepadDeviceSelect||!navigator.getGamepads)return;
  const pads=Array.from(navigator.getGamepads()).filter(p=>p&&p.connected);
  const previous=selectedGamepadIndex;
  const fillSelect=(select,placeholder,selected)=>{
    if(!select)return;
    select.innerHTML='<option value="">'+placeholder+'</option>';
    pads.forEach(p=>{const option=document.createElement('option');option.value=String(p.index);option.textContent=p.id+' · слот '+p.index;select.append(option);});
    select.value=pads.some(p=>p.index===selected)?String(selected):'';
  };
  fillSelect(gamepadDeviceSelect,'— ВЫБЕРИ РУЛЬ / ГЕЙМПАД —',previous);
  fillSelect(gamepadPedalSelect,'Педали в том же устройстве',selectedPedalGamepadIndex);
  if(gamepadDeviceSelect&&!gamepadDeviceSelect.value&&previous>=0){selectedGamepadIndex=-1;saveGamepadMap();}
  if(gamepadPedalSelect&&!gamepadPedalSelect.value&&selectedPedalGamepadIndex>=0){selectedPedalGamepadIndex=-1;saveGamepadMap();}
  if(gamepadStatus&&!pads.length)gamepadStatus.textContent='Контроллеры не обнаружены. Подключи геймпад или руль, затем обнови список.';
}
$('gamepadButton')?.addEventListener('click',()=>{gamepadPanel?.classList.toggle('open');refreshGamepadChoices();});
$('gamepadClose')?.addEventListener('click',()=>gamepadPanel?.classList.remove('open'));
gamepadDeviceSelect?.addEventListener('change',()=>{selectedGamepadIndex=gamepadDeviceSelect.value===''?-1:Number(gamepadDeviceSelect.value);previousGamepadButtons=[];for(const code of gamepadVirtualKeys)if(!physicalKeys.has(code))keys.delete(code);gamepadVirtualKeys.clear();saveGamepadMap();if(gamepadStatus)gamepadStatus.textContent=selectedGamepadIndex>=0?'Контроллер выбран':'Сначала выбери настоящий контроллер';});
gamepadPedalSelect?.addEventListener('change',()=>{selectedPedalGamepadIndex=gamepadPedalSelect.value===''?-1:Number(gamepadPedalSelect.value);saveGamepadMap();});
$('gamepadRefresh')?.addEventListener('click',refreshGamepadChoices);
$('gamepadReset')?.addEventListener('click',()=>{gamepadMap={...gamepadDefaults};steerAxis=0;gasAxis=brakeAxis=clutchAxis=-1;gamepadDeadzone=.12;captureGamepadAction=null;saveGamepadMap();renderGamepadMappings();});
let previousGamepadButtons=[],gamepadVirtualKeys=new Set(),gamepadSteeringKey=null,lastGamepadRefresh=0;
// Browser rumble/haptics: vibration motor only; actual steering torque FFB is a separate API.
let rumbleEnabled=false,rumbleLastAt=0,rumblePhase=0,rumbleTestUntil=0,rumbleCommandBusy=false;
const rumbleToggle=$('rumbleToggle');
function selectedRumblePad(){
 const pads=navigator.getGamepads?.()||[];
 return pads[selectedGamepadIndex]||null;
}
function setRumbleButton(){
 if(rumbleToggle){rumbleToggle.textContent=rumbleEnabled?'ВКЛ':'ВЫКЛ';rumbleToggle.setAttribute('aria-pressed',String(rumbleEnabled));}
}
function getRumbleActuator(pad){
 if(!pad)return null;
 return pad.vibrationActuator||pad.hapticActuators?.[0]||null;
}
function updateRumbleStatus(message){const el=$('rumbleStatus');if(el)el.textContent=message;}
async function sendRumble(pad,strong,weak,duration=240){
 const actuator=getRumbleActuator(pad);
 if(!actuator){updateRumbleStatus('НЕТ ДОСТУПА К ВИБРОМОТОРУ: браузер не предоставил haptic actuator.');return false;}
 // Never overlap dual-rumble effects: overlapping calls are rejected as "preempted".
 if(rumbleCommandBusy)return false;
 rumbleCommandBusy=true;
 try{
  if(typeof actuator.playEffect==='function'){
   const effects=Array.isArray(actuator.effects)?actuator.effects:[];
   if(effects.length&&!effects.includes('dual-rumble')){updateRumbleStatus('Контроллер не объявил поддержку dual-rumble.');return false;}
   const result=await actuator.playEffect('dual-rumble',{
    startDelay:0,duration,
    strongMagnitude:THREE.MathUtils.clamp(strong,0,1),
    weakMagnitude:THREE.MathUtils.clamp(weak,0,1)
   });
   if(result==='complete'||result===undefined){updateRumbleStatus('ВИБРАЦИЯ РАБОТАЕТ');return true;}
   updateRumbleStatus('Контроллер отклонил вибрацию: '+result);
   return false;
  }
  if(typeof actuator.pulse==='function'){
   await actuator.pulse(Math.max(strong,weak),duration);
   updateRumbleStatus('ВИБРАЦИЯ РАБОТАЕТ');return true;
  }
  updateRumbleStatus('Вибромотор найден, но браузер не поддерживает playEffect/pulse.');
  return false;
 }catch(error){
  updateRumbleStatus('ОШИБКА ВИБРАЦИИ: '+(error?.message||String(error)));
  return false;
 }finally{
  rumbleCommandBusy=false;
 }
}
rumbleToggle?.addEventListener('click',()=>{
 rumbleEnabled=!rumbleEnabled;setRumbleButton();
 const pad=selectedRumblePad();
 if(rumbleEnabled){
  if(!pad){rumbleEnabled=false;setRumbleButton();updateRumbleStatus('Сначала выбери подключённый руль.');return;}
  if(!getRumbleActuator(pad)){rumbleEnabled=false;setRumbleButton();updateRumbleStatus('Браузер не видит вибромотор. Попробуй XInput и переподключи USB.');return;}
  // Start a short effect directly from the click gesture so browsers unlock haptics.
  updateRumbleStatus('Вибрация включена. Нажми «ТЕСТ» или заведи двигатель.');
 }else{
  rumbleTestUntil=0;
  try{getRumbleActuator(pad)?.reset?.();}catch{}
  updateRumbleStatus('Вибрация выключена.');
 }
});
$('rumbleTest')?.addEventListener('click',()=>{
 const pad=selectedRumblePad();
 if(!pad){if(gamepadStatus)gamepadStatus.textContent='Сначала выбери подключённый контроллер.';return;}
 if(!getRumbleActuator(pad)){updateRumbleStatus('Браузер не обнаружил вибромотор этого контроллера.');return;}
 rumbleTestUntil=gameTime+1.05;
 sendRumble(pad,1,1,1000);
});
function updateEngineRumble(dt){
 if(!rumbleEnabled)return;
 const pad=selectedRumblePad();
 if(!pad||pad.index!==selectedGamepadIndex)return;
 if(!getRumbleActuator(pad)){updateRumbleStatus('БРАУЗЕР НЕ ВИДИТ ВИБРОМОТОР · попробуй XInput и переподключение USB.');return;}
 if(gameTime<rumbleTestUntil||rumbleCommandBusy)return;
 // Leave a small gap between effects; this avoids browser "preempted" errors.
 if(gameTime-rumbleLastAt<.28)return;
 rumbleLastAt=gameTime;
 rumblePhase+=dt*2*Math.PI*(engineOn?Math.max(12,rpm/60):24);
 let strong=0,weak=0;
 if(!engineOn&&(keys.has('KeyE')||gamepadStarterHeld)&&ignitionOn){
  // Starter: pulsing, uneven crank vibration while the starter key is held.
  const pulse=.5+.5*Math.sin(gameTime*2*Math.PI*17);
  strong=.24+pulse*.46;weak=.36+pulse*.58;
 }else if(engineOn){
  // Running engine: uneven idle shake; intensity rises with RPM and throttle.
  const load=keyboardThrottle?1:gamepadGasValue;
  const idlePulse=.5+.5*Math.sin(rumblePhase*.42)+.18*Math.sin(rumblePhase*1.31);
  const intensity=THREE.MathUtils.clamp(.22+rpm/6500*.48+load*.25,0,1);
  strong=intensity*THREE.MathUtils.clamp(.38+idlePulse*.52,0,1);
  weak=THREE.MathUtils.clamp(.30+intensity*.62,0,1);
 }
 if(strong>.015||weak>.015)sendRumble(pad,strong,weak,250);
 else{try{getRumbleActuator(pad)?.reset?.();}catch{}}
}
let gamepadGasValue=0,gamepadBrakeValue=0,gamepadClutchValue=0,gamepadChokeHeld=false,gamepadStarterHeld=false;
function buttonValue(gp,index){const b=gp.buttons[index];return b?THREE.MathUtils.clamp(Number(b.value)||0,0,1):0;}
function buttonPressed(gp,index){const b=gp.buttons[index];return !!b&&(b.pressed||b.value>.55);}
function decodeAxis(setting){return setting>=0?{index:setting,invert:false}:setting<=-2?{index:-setting-2,invert:true}:{index:-1,invert:false};}
function axisPedal(gp,setting){
  const cfg=decodeAxis(setting);
  if(cfg.index<0||cfg.index>=gp.axes.length)return 0;
  let value=THREE.MathUtils.clamp((gp.axes[cfg.index]+1)/2,0,1);
  if(cfg.invert)value=1-value;
  return THREE.MathUtils.clamp((value-.52)/.48,0,1);
}
function pollGamepad(dt){
  const pads=navigator.getGamepads?navigator.getGamepads():[];
  const connected=Array.from(pads).filter(p=>p&&p.connected);
  if(gameTime-lastGamepadRefresh>1.0){refreshGamepadChoices();lastGamepadRefresh=gameTime;}
  const gp=connected.find(p=>p.index===selectedGamepadIndex);
  if(!gp){
    if(gamepadStatus)gamepadStatus.textContent=connected.length?'Выбери контроллер в списке — клавиатура и мышь не выбираются автоматически':'Контроллер не подключён';
    previousGamepadButtons=[];gamepadGasValue=gamepadBrakeValue=gamepadClutchValue=0;gamepadChokeHeld=false;gamepadStarterHeld=false;
    for(const code of gamepadVirtualKeys)if(!physicalKeys.has(code))keys.delete(code);gamepadVirtualKeys.clear();
    if(gamepadSteeringKey){if(!physicalKeys.has(gamepadSteeringKey))keys.delete(gamepadSteeringKey);gamepadSteeringKey=null;}
    return;
  }
  if(gamepadStatus)gamepadStatus.textContent='Выбран: '+gp.id+' · '+gp.buttons.length+' кнопок · '+gp.axes.length+' осей'+(gp.mapping==='standard'?' · стандартная раскладка':' · нестандартная раскладка');
  if(captureGamepadAction){
    const pressed=gp.buttons.findIndex((b,i)=>buttonPressed(gp,i)&&!previousGamepadButtons[i]);
    if(pressed>=0){gamepadMap[captureGamepadAction]=pressed;captureGamepadAction=null;saveGamepadMap();renderGamepadMappings(gp.axes.length);}
    gamepadGasValue=gamepadBrakeValue=gamepadClutchValue=0;gamepadStarterHeld=false;
    previousGamepadButtons=gp.buttons.map((b,i)=>buttonPressed(gp,i));return;
  }
  const pedalGp=selectedPedalGamepadIndex>=0?connected.find(p=>p.index===selectedPedalGamepadIndex):gp;
  const axisGas=pedalGp?axisPedal(pedalGp,gasAxis):0,axisBrake=pedalGp?axisPedal(pedalGp,brakeAxis):0,axisClutch=pedalGp?axisPedal(pedalGp,clutchAxis):0;
  gamepadGasValue=Math.max(axisGas,buttonValue(gp,gamepadMap.gas));
  gamepadBrakeValue=Math.max(axisBrake,buttonValue(gp,gamepadMap.brake));
  gamepadClutchValue=Math.max(axisClutch,buttonValue(gp,gamepadMap.clutch));
  const nextVirtual=new Set();
  if(buttonPressed(gp,gamepadMap.gas))nextVirtual.add('KeyW');
  if(buttonPressed(gp,gamepadMap.brake))nextVirtual.add('KeyS');
  if(buttonPressed(gp,gamepadMap.clutch))nextVirtual.add('KeyC');
  if(buttonPressed(gp,gamepadMap.handbrake))nextVirtual.add('Space');
  if(buttonPressed(gp,gamepadMap.steerLeft))nextVirtual.add('KeyA');
  if(buttonPressed(gp,gamepadMap.steerRight))nextVirtual.add('KeyD');
  if(isOnFoot&&buttonPressed(gp,gamepadMap.run))nextVirtual.add('ShiftLeft');
  for(const code of gamepadVirtualKeys)if(!nextVirtual.has(code)&&!physicalKeys.has(code))keys.delete(code);
  for(const code of nextVirtual)keys.add(code);
  gamepadVirtualKeys=nextVirtual;
  const justPressed=action=>{const idx=gamepadMap[action];return Number.isInteger(idx)&&idx>=0&&buttonPressed(gp,idx)&&!previousGamepadButtons[idx];};
  gamepadStarterHeld=Number.isInteger(gamepadMap.starter)&&gamepadMap.starter>=0&&buttonPressed(gp,gamepadMap.starter);
  if(!isOnFoot){
    for(let n=1;n<=4;n++)if(justPressed('gear'+n))shiftGear(n);
    if(justPressed('shiftUp'))shiftGear(Math.min(4,gear+1));
    if(justPressed('shiftDown'))shiftGear(Math.max(0,gear-1));
    if(justPressed('neutral'))shiftGear(0);
    if(justPressed('reverse'))shiftGear(-1);
    if(justPressed('ignition')){ignitionOn=!ignitionOn;if(!ignitionOn)engineOn=false;notify(ignitionOn?'ЗАЖИГАНИЕ ВКЛЮЧЕНО':'ЗАЖИГАНИЕ ВЫКЛЮЧЕНО');}
    if(justPressed('refuel'))refuelAtStation();
    gamepadChokeHeld=Number.isInteger(gamepadMap.choke)&&gamepadMap.choke>=0&&buttonPressed(gp,gamepadMap.choke);
  }else{
    gamepadChokeHeld=false;
    if(justPressed('pourCan'))pourCanIntoTank();
    if(justPressed('shop')&&activeBuilding?.kind==='shop')openShop();
    if(justPressed('sleep')&&activeBuilding?.kind==='home'){
      const atBed=Math.hypot(player.position.x-activeBuilding.x,player.position.z-(activeBuilding.z-1.6))<2.25;
      if(atBed){fatigue=0;hunger=Math.min(100,hunger+12);dayMinutes=7*60;notify('ТЫ ПРОСПАЛ ДО 07:00 · УСТАЛОСТЬ СБРОШЕНА');updateNeeds(0);}
      else notify('ПОДОЙДИ К КРОВАТИ, ЧТОБЫ ЛЕЧЬ СПАТЬ');
    }
  }
  if(justPressed('dragRace')&&!raceActive){
    const nearRival=Math.hypot((isOnFoot?player.position.x:car.position.x)-rivalScooter.position.x,(isOnFoot?player.position.z:car.position.z)-rivalScooter.position.z)<14;
    if(nearRival)startOneMileDrag();
    else notify('ПОДЪЕДЬ К САМОКАТЧИКУ G2 MAX И НАЖМИ T');
  }
  if(justPressed('resetCar'))resetCar();
  if(justPressed('hood')&&Math.abs(speed)<.1){hoodOpen=!hoodOpen;notify(hoodOpen?'КАПОТ ОТКРЫТ':'КАПОТ ЗАКРЫТ');}
  if(justPressed('trunk')&&Math.abs(speed)<.1){trunkOpen=!trunkOpen;notify(trunkOpen?'БАГАЖНИК ОТКРЫТ':'БАГАЖНИК ЗАКРЫТ');}
  const exitIdx=gamepadMap.exit;
  if(justPressed('exit'))window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',bubbles:true}));
  if(Number.isInteger(exitIdx)&&exitIdx>=0&&previousGamepadButtons[exitIdx]&&!buttonPressed(gp,exitIdx))window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE',bubbles:true}));
  if(justPressed('camera'))setCameraMode();
  if(justPressed('engineOff')&&!isOnFoot){engineOn=false;ignitionOn=false;rpm=0;notify('ДВИГАТЕЛЬ ЗАГЛУШЕН');}
  const steerCfg=decodeAxis(steerAxis);
  let raw=steerCfg.index>=0?(gp.axes[steerCfg.index]||0):0;
  if(steerCfg.invert)raw=-raw;
  const steeringAxis=Math.abs(raw)<gamepadDeadzone?0:Math.sign(raw)*(Math.abs(raw)-gamepadDeadzone)/(1-gamepadDeadzone);
  if(gamepadSteeringKey){if(!physicalKeys.has(gamepadSteeringKey))keys.delete(gamepadSteeringKey);gamepadSteeringKey=null;}
  if(Math.abs(steeringAxis)>.03){gamepadSteeringKey=steeringAxis<0?'KeyA':'KeyD';keys.add(gamepadSteeringKey);}
  previousGamepadButtons=gp.buttons.map((b,i)=>buttonPressed(gp,i));
}
addEventListener('gamepadconnected',()=>{refreshGamepadChoices();notify('КОНТРОЛЛЕР ОБНАРУЖЕН · ВЫБЕРИ ЕГО В СПИСКЕ');});
addEventListener('gamepaddisconnected',()=>{refreshGamepadChoices();});
// Recorded GAZ-24-10 engine sound: first 2.1 s = idle, rest = revving.
let audioContext=null, idleSource=null, revSource=null, idleGain=null, revGain=null, recordedAudioReady=false;
async function startEngineAudio(){
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx)return;
  if(!audioContext){
    audioContext=new AudioCtx();
    idleGain=audioContext.createGain(); revGain=audioContext.createGain();
    idleGain.gain.value=0; revGain.gain.value=0;
    idleGain.connect(audioContext.destination); revGain.connect(audioContext.destination);
    try{
      const response=await fetch('./assets/volga-engine-recording.mp3');
      if(!response.ok)throw new Error('HTTP '+response.status);
      const buffer=await audioContext.decodeAudioData(await response.arrayBuffer());
      const split=Math.min(buffer.duration,2.1);
      idleSource=audioContext.createBufferSource(); idleSource.buffer=buffer;
      idleSource.loop=true; idleSource.loopStart=0; idleSource.loopEnd=split;
      revSource=audioContext.createBufferSource(); revSource.buffer=buffer;
      revSource.loop=true; revSource.loopStart=split; revSource.loopEnd=buffer.duration;
      idleSource.connect(idleGain); revSource.connect(revGain);
      idleSource.start(); revSource.start(); recordedAudioReady=true;
    }catch(error){console.error('Не удалось загрузить запись двигателя Волги:',error);}
  }
  if(audioContext.state==='suspended')await audioContext.resume();
}
addEventListener('pointerdown',()=>{startEngineAudio();},{once:true});
addEventListener('keydown',()=>{startEngineAudio();},{once:true});

const mapCanvas=$('worldMapCanvas'),mapCtx=mapCanvas?.getContext('2d'),stationDistanceEl=$('stationDistance');
function drawWorldMap(){
 if(!mapCtx)return;
 const w=mapCanvas.width,h=mapCanvas.height,scale=.78;
 mapCtx.clearRect(0,0,w,h);mapCtx.fillStyle='#25352d';mapCtx.fillRect(0,0,w,h);
 if(raceActive){
  const top=18,bottom=h-18,center=w/2,progress=Math.max(0,Math.min(1,(raceStartZ-car.position.z)/raceLength)),rivalProgress=Math.max(0,Math.min(1,(raceStartZ-rivalRaceZ)/raceLength));
  mapCtx.fillStyle='#30383b';mapCtx.fillRect(center-36,top,72,bottom-top);
  mapCtx.strokeStyle='#d6d2c5';mapCtx.lineWidth=2;mapCtx.setLineDash([9,8]);mapCtx.beginPath();mapCtx.moveTo(center,top);mapCtx.lineTo(center,bottom);mapCtx.stroke();mapCtx.setLineDash([]);
  mapCtx.strokeStyle='#e3c36d';mapCtx.lineWidth=4;mapCtx.beginPath();mapCtx.moveTo(center-36,top);mapCtx.lineTo(center+36,top);mapCtx.moveTo(center-36,bottom);mapCtx.lineTo(center+36,bottom);mapCtx.stroke();
  mapCtx.fillStyle='#e8c66f';mapCtx.font='bold 11px monospace';mapCtx.textAlign='center';mapCtx.fillText('СТАРТ',center,top+13);mapCtx.fillText('ФИНИШ',center,bottom-5);
  const py=bottom-progress*(bottom-top),ry=bottom-rivalProgress*(bottom-top);
  mapCtx.fillStyle='#f4eee0';mapCtx.beginPath();mapCtx.arc(center-13,py,7,0,Math.PI*2);mapCtx.fill();
  mapCtx.fillStyle='#e28c45';mapCtx.beginPath();mapCtx.arc(center+13,ry,7,0,Math.PI*2);mapCtx.fill();
  if(stationDistanceEl)stationDistanceEl.textContent='ДРАГ · '+Math.round(progress*raceLength)+' м';
  return;
 }
 mapCtx.strokeStyle='#778078';mapCtx.lineWidth=7;
 for(let x=-120;x<=120;x+=30){const px=w/2+(x-car.position.x)*scale;mapCtx.beginPath();mapCtx.moveTo(px,0);mapCtx.lineTo(px,h);mapCtx.stroke();}
 for(let z=-165;z<=135;z+=30){const py=h/2+(z-car.position.z)*scale;mapCtx.beginPath();mapCtx.moveTo(0,py);mapCtx.lineTo(w,py);mapCtx.stroke();}
 const mark=(x,z,label,color)=>{const px=w/2+(x-car.position.x)*scale,py=h/2+(z-car.position.z)*scale;if(px<-20||px>w+20||py<-20||py>h+20)return;mapCtx.fillStyle=color;mapCtx.beginPath();mapCtx.arc(px,py,7,0,Math.PI*2);mapCtx.fill();mapCtx.strokeStyle='#101713';mapCtx.lineWidth=2;mapCtx.stroke();mapCtx.fillStyle='#fff3d4';mapCtx.font='bold 10px monospace';mapCtx.textAlign='center';mapCtx.fillText(label,px,py-11);};
 mark(58,18,'ДОМ','#58b7e0');mark(-58,18,'МАГАЗИН','#e4b85b');mark(rivalScooter.position.x,rivalScooter.position.z,'G2','#e28c45');
 const sx=w/2+(stationX-car.position.x)*scale,sy=h/2+(stationZ-car.position.z)*scale;
 mapCtx.fillStyle='#f1c66e';mapCtx.beginPath();mapCtx.arc(sx,sy,9,0,Math.PI*2);mapCtx.fill();
 mapCtx.fillStyle='#49251a';mapCtx.font='bold 12px monospace';mapCtx.textAlign='center';mapCtx.fillText('АЗС',sx,sy-14);
 mapCtx.save();mapCtx.translate(w/2,h/2);mapCtx.rotate(-car.rotation.y);
 mapCtx.fillStyle='#f5f1e7';mapCtx.beginPath();mapCtx.moveTo(0,-12);mapCtx.lineTo(8,9);mapCtx.lineTo(0,5);mapCtx.lineTo(-8,9);mapCtx.closePath();mapCtx.fill();mapCtx.restore();
 const dist=Math.round(Math.hypot(stationX-car.position.x,stationZ-car.position.z));
 if(stationDistanceEl)stationDistanceEl.textContent='АЗС · '+dist+' м';
}

const clock=new THREE.Clock();
const forward=new THREE.Vector3(), desiredCamera=new THREE.Vector3(), targetLook=new THREE.Vector3();
const _footCamPos=new THREE.Vector3(), _footLookPos=new THREE.Vector3();
const gearStickPoses={'-1':[.16,-.22],'0':[0,0],'1':[-.16,-.22],'2':[-.16,.22],'3':[0,-.22],'4':[0,.22]};
const maxSpeed=42; // m/s, approximate road speed cap
let frameId=0;
function afterDraw(cb){
  const gl=renderer.getContext();
  const sync=typeof gl.fenceSync==='function'?gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0):null;
  gl.flush();
  if(!sync){frameId=window.setTimeout(cb,80);return;}
  const poll=()=>{
    const state=gl.getSyncParameter(sync,gl.SYNC_STATUS);
    if(state===gl.UNSIGNALED){frameId=window.setTimeout(poll,5);}
    else{gl.deleteSync(sync);frameId=window.setTimeout(cb,80);}
  };
  frameId=window.setTimeout(poll,5);
}
function smooth(current,target,rate,dt){return THREE.MathUtils.damp(current,target,rate,dt)}
if(!isSoftwareGl){try{renderer.compile(scene,camera);}catch{}}
function animate(){
  if(window.__VOLGA_PHONE_BLOCKED__)return;
  const dt=Math.min(clock.getDelta(),.035);
  if(victoryCutscene){
    updateVictoryCutscene(dt);
    renderer.render(scene,camera);
    if(isSoftwareGl)afterDraw(animate);else frameId=requestAnimationFrame(animate);
    return;
  }
  pollGamepad(dt);
  updateEngineRumble(dt);
  gameTime+=dt;
  updateDayNight(dt);
  updateNeeds(dt);
  hoodHinge.rotation.x=smooth(hoodHinge.rotation.x,hoodOpen?.92:0,5,dt);
  trunkHinge.rotation.x=smooth(trunkHinge.rotation.x,trunkOpen?-.82:0,5,dt);
  inventoryProps.visible=trunkOpen;
  starterRod.visible=trunkOpen&&!starterRodHeld;
  const stickPose=gearStickPoses[String(gear)]||gearStickPoses['0'];
  gearStickPivot.rotation.z=smooth(gearStickPivot.rotation.z,-stickPose[0],12,dt);
  gearStickPivot.rotation.x=smooth(gearStickPivot.rotation.x,stickPose[1],12,dt);
  if(!isOnFoot){
    keyboardThrottle=keys.has('KeyW')||keys.has('ArrowUp');
    const chokeControlHeld=keys.has('KeyZ')||gamepadChokeHeld;
    const chokeAmount=chokeControlHeld?1-(keyboardThrottle?1:gamepadGasValue):0;
    chokeOn=chokeAmount>.05;
    const starterHeld=keys.has('KeyE')||gamepadStarterHeld;
    if(!engineOn&&starterHeld){
      if(!ignitionOn){starterHold=0;updatePrompt('СНАЧАЛА ВКЛЮЧИ ЗАЖИГАНИЕ: K');}
      else if(gear!==0||!keys.has('KeyC')){starterHold=0;updatePrompt('ВЫЖМИ СЦЕПЛЕНИЕ (C) И УБЕДИСЬ, ЧТО ВКЛЮЧЕНА НЕЙТРАЛЬ');}
      else if(fuelLiters<=0){starterHold=0;updatePrompt('НЕТ БЕНЗИНА — ЗАПРАВЬ БАК');}
      else{
        starterHold+=dt;
        const crankNeed=2.6-1.35*chokeAmount;
        rpm=smooth(rpm,180+(keys.has('KeyW')?100:0),7,dt);
        updatePrompt('СТАРТЕР КРУТИТ · ПОДСОС '+Math.round(chokeAmount*100)+'% · '+Math.min(100,Math.round(starterHold/crankNeed*100))+'%');
        if(starterHold>=crankNeed){
          engineOn=true;rpm=1550;startRevTimer=3.2;starterHold=0;stallCountdown=85+Math.random()*85;
          notify('ВОЛГА ЗАВЕЛАСЬ · ДВИГАТЕЛЬ ПРОГРЕВАЕТСЯ');
        }
      }
    }else if(!starterHeld&&!engineOn){starterHold=0;}
    const throttle=engineOn&&(keyboardThrottle||gamepadGasValue>.015);
    const throttleAmount=keyboardThrottle?1:gamepadGasValue;
    const keyboardBrake=keys.has('KeyS')||keys.has('ArrowDown');
    const brake=keyboardBrake||gamepadBrakeValue>.015;
    const brakeAmount=keyboardBrake?1:gamepadBrakeValue;
    const left=keys.has('KeyA')||keys.has('ArrowLeft');
    const right=keys.has('KeyD')||keys.has('ArrowRight');
    handbrake=keys.has('Space');
    const absSpeed=Math.abs(speed);
    const steerTarget=(left?1:0)-(right?1:0);
    steering=smooth(steering,steerTarget,5.5,dt);
    steerAngle=steering*.30;
    const keyboardClutch=keys.has('KeyC');
    const clutchPedal=keyboardClutch||gamepadClutchValue>.015;
    const clutchTarget=keyboardClutch?0:1-gamepadClutchValue;
    clutchEngagement=smooth(clutchEngagement,clutchTarget,clutchPedal?13:2.4,dt);
    const gearRatio=gear===-1?3.2:([0,3.54,2.26,1.45,1.0][gear]||0);
    const direction=gear===-1?-1:1;
    const gearTop=gear===-1?5:(raceActive?([0,14,24,34,43][gear]||0):([0,11,19,30,43][gear]||0));
    const torqueByGear=gear===-1?2.0:(raceActive?([0,5.5,3.7,2.7,2.0][gear]||0):([0,4.2,2.8,1.9,1.3][gear]||0));
    const drive=throttle&&engineOn&&gear!==0&&clutchEngagement>.06&&absSpeed<gearTop
      ?direction*torqueByGear*clutchEngagement*throttleAmount:0;
    speed+=drive*dt;
    if(brake)speed-=Math.sign(speed||1)*9*brakeAmount*dt;
    if(handbrake)speed-=Math.sign(speed||1)*Math.min(absSpeed*4,12)*dt;
    const rollingResistance=gear!==0&&clutchEngagement>.8?.72:.48;
    if(!throttle&&!brake)speed-=Math.sign(speed)*Math.min(absSpeed,rollingResistance)*dt;
    if(gear===-1)speed=THREE.MathUtils.clamp(speed,-5,0);
    else if(gear>0)speed=THREE.MathUtils.clamp(speed,0,raceActive?43:43);
    else speed=THREE.MathUtils.clamp(speed,-43,43);
    const targetRpm=engineOn
      ?Math.max((gear===0||clutchEngagement<.18
        ?850+(throttle?Math.min(3900,Math.abs(speed)*100+2800):0)
        :THREE.MathUtils.clamp(850+absSpeed*gearRatio*72+(throttle?320:0),850,6000)),
        startRevTimer>0?1450+Math.sin((3.2-startRevTimer)*Math.PI/3.2)*350:0)
      :0;
    rpm=smooth(rpm,targetRpm,throttle?3.2:5.5,dt);
    if(startRevTimer>0)startRevTimer=Math.max(0,startRevTimer-dt);
    // If a gear is engaged and the clutch is fully released below 1000 RPM, the engine stalls (grace window on drag launch).
    if(engineOn&&gear!==0&&clutchEngagement>.84&&rpm<1000&&!(raceActive&&raceElapsed<2.5)){
      clutchStallTimer+=dt;
      if(clutchStallTimer>.28){
        engineOn=false;rpm=0;starterHold=0;clutchStallTimer=0;speed*=.985;
        notify('ДВИГАТЕЛЬ ЗАГЛОХ — МЕНЬШЕ 1000 ОБ/МИН! ВЫЖМИ СЦЕПЛЕНИЕ И ЗАВЕДИ СНОВА');
      }
    }else clutchStallTimer=0;
    if(engineOn&&!raceActive){
      stallCountdown-=dt;
      if(stallCountdown<=0){
        engineOn=false;speed*=.98;rpm=0;starterHold=0;
        notify('ДВИГАТЕЛЬ ЗАГЛОХ! ВЫЙДИ И ЗАВЕДИ РУЧКОЙ');
        stallCountdown=85+Math.random()*85;
      }
      fuelFlow=.00022+absSpeed*11.5/100000;
      fuelLiters=Math.max(0,fuelLiters-fuelFlow*dt);
      mileageKm+=absSpeed*dt/1000;
      if(fuelLiters<=0){engineOn=false;notify('БЕНЗИН ЗАКОНЧИЛСЯ! НУЖНА КАНИСТРА ИЛИ АЗС');}
    }else if((keys.has('KeyE')||gamepadStarterHeld)&&ignitionOn){rpm=smooth(rpm,180,7,dt);}else{rpm=smooth(rpm,0,4,dt);}
    heading+=(speed/2.65)*Math.tan(steerAngle)*.72*dt;
    forward.set(-Math.sin(heading),0,-Math.cos(heading));
    car.position.addScaledVector(forward,speed*dt);
    if(raceActive){
      car.position.x=THREE.MathUtils.clamp(car.position.x,raceTrackX-9.5,raceTrackX+9.5);
      car.position.z=THREE.MathUtils.clamp(car.position.z,-860,780);
    }else{
      resolveCircleCollisions(car.position,1.55,()=>{speed*=Math.abs(speed)>2?-.25:0;});
      car.position.x=THREE.MathUtils.clamp(car.position.x,-155,155);
      car.position.z=THREE.MathUtils.clamp(car.position.z,-305,305);
    }
    car.rotation.y=heading;
    pitch=smooth(pitch,throttle?-.018:brake?.025:0,4,dt);
    roll=smooth(roll,-steering*THREE.MathUtils.clamp(absSpeed/2.5,0,1)*.035,3,dt);
    verticalBounce=smooth(verticalBounce,Math.sin(clock.elapsedTime*9)*Math.min(absSpeed/30,.025),5,dt);
    body.position.y=verticalBounce;body.rotation.z=roll;body.rotation.x=pitch;
    steeringWheel.rotation.z=-steering*.48;
    wheels.forEach(w=>{w.group.rotation.x-=speed*dt/.49;if(w.front)w.pivot.rotation.y=steerAngle;});
    shadow.position.set(car.position.x,-.025,car.position.z);
    const sin=Math.sin(heading),cos=Math.cos(heading);
    if(cameraMode===0){desiredCamera.set(car.position.x+sin*8.8,4,car.position.z+cos*8.8);targetLook.set(car.position.x,1.05,car.position.z);}
    else if(cameraMode===1){desiredCamera.set(car.position.x-sin*.18,2,car.position.z-cos*1.15);targetLook.set(car.position.x-sin*15,1.6,car.position.z-cos*16);}
    else if(cameraMode===2){desiredCamera.set(car.position.x-sin*.42,1.72,car.position.z-cos*.1);targetLook.set(car.position.x-sin*12,1.65,car.position.z-cos*12);}
    else{desiredCamera.set(car.position.x+sin*2,12,car.position.z+cos*2);targetLook.set(car.position.x,0,car.position.z);}
    camera.position.lerp(desiredCamera,1-Math.exp(-4.2*dt));camera.lookAt(targetLook);
    const kmh=Math.round(absSpeed*3.6);
    speedEl.textContent=String(kmh);speedBar.style.width=Math.min(kmh/180*100,100)+'%';setNeedle(speedNeedle,kmh,180);
    rpmEl.textContent=String(Math.round(rpm/10)*10);rpmBar.style.width=Math.min(rpm/6000*100,100)+'%';setNeedle(rpmNeedle,rpm/1000,6);
    const shownGear=gear===-1?'R':gear===0?'N':String(gear);
    gearEl.textContent=shownGear;gearNameEl.textContent=shownGear==='R'?'ЗАДНИЙ ХОД':shownGear==='N'?'НЕЙТРАЛЬ':['','ПЕРВАЯ','ВТОРАЯ','ТРЕТЬЯ','ЧЕТВЁРТАЯ'][gear];
    if(audioContext&&recordedAudioReady){
      const now=audioContext.currentTime;
      const running=engineOn?1:0;
      const revLevel=engineOn?Math.max(throttle?.52:0,THREE.MathUtils.clamp((rpm-1250)/2600,0,.48)):0;
      idleGain.gain.setTargetAtTime(running*(1-revLevel*.58)*.82,now,.12);
      revGain.gain.setTargetAtTime(revLevel*.78,now,.10);
      revSource.playbackRate.setTargetAtTime(THREE.MathUtils.clamp(.78+rpm/6000*.62,.78,1.4),now,.14);
    }
    const nearStation=inStation(car.position.x,car.position.z);
    updatePrompt((nearStation?(engineOn?'АЗС: I — заглушить, затем R — заправить бак и канистры':'АЗС: R — заправить бак и обе канистры'):(engineOn?'W — газ · S — тормоз · A/D — руль · C — сцепление · Shift/Ctrl — передачи · H — капот · O — багажник · E — выйти':'K — зажигание · Z — подсос · удерживай E — стартер · W — подгазовать'))+' · '+(ignitionOn?'ЗАЖИГАНИЕ ВКЛ':'ЗАЖИГАНИЕ ВЫКЛ')+' · '+('ПОДСОС '+Math.round(chokeAmount*100)+'%')+' · БАК '+fuelLiters.toFixed(1)+'/55 л · КАНИСТРЫ '+fullCanLiters.toFixed(1)+'+'+emptyCanLiters.toFixed(1)+' л');
  }else{
    keyboardThrottle=false;
    const f=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
    const r=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const tiredPenalty=fatigue>75?.55:fatigue>45?.78:1;
    const hungryPenalty=hunger>85?.72:1;
    const moveSpeed=(run?5.2:2.6)*tiredPenalty*hungryPenalty;
    if(r)player.rotation.y-=r*dt*2.0;
    const fx=-Math.sin(player.rotation.y),fz=-Math.cos(player.rotation.y);
    player.position.x+=fx*f*moveSpeed*dt;
    player.position.z+=fz*f*moveSpeed*dt;
    if(activeBuilding){
      player.position.x=THREE.MathUtils.clamp(player.position.x,activeBuilding.x-activeBuilding.w/2+1.2,activeBuilding.x+activeBuilding.w/2-1.2);
      player.position.z=THREE.MathUtils.clamp(player.position.z,activeBuilding.z-activeBuilding.d/2+1.2,activeBuilding.z+activeBuilding.d/2-1.2);
    }else{
      resolveCircleCollisions(player.position,.45);
      player.position.x=THREE.MathUtils.clamp(player.position.x,-155,155);
      player.position.z=THREE.MathUtils.clamp(player.position.z,-305,305);
    }
    const doorPoint=worldPoint(-1.65,.15);
    const nearDoor=!activeBuilding&&Math.hypot(player.position.x-doorPoint.x,player.position.z-doorPoint.z)<1.9;
    const nearbyBuilding=!activeBuilding?nearestBuilding():null;
    const rivalDistance=Math.hypot(player.position.x-rivalScooter.position.x,player.position.z-rivalScooter.position.z);
    const front=worldPoint(0,-2.8);
    const nearFront=!activeBuilding&&Math.hypot(player.position.x-front.x,player.position.z-front.z)<2.1;
    if(!activeBuilding&&nearFront&&(keys.has('KeyE')||gamepadStarterHeld)&&!engineOn&&starterRodHeld){
      heldStarterRod.visible=true;
      starterHold+=dt;
      updatePrompt('РУЧКА ЗАВОДА: УДЕРЖИВАЙ E '+Math.min(100,Math.round(starterHold/2.4*100))+'%');
      if(starterHold>=2.4){
        if(fuelLiters>0){engineOn=true;rpm=850;starterHold=0;notify('ВОЛГА ЗАВЕЛАСЬ С РУЧКИ!');}
        else{starterHold=0;notify('НЕТ БЕНЗИНА — СНАЧАЛА ЗАПРАВЬ КАНИСТРУ');}
      }
    }else if(!keys.has('KeyE')&&!gamepadStarterHeld){starterHold=0;}
    if(activeBuilding?.kind==='shop')updatePrompt('ГАСТРОНОМ · B — открыть товары · E — выйти');
    else if(activeBuilding?.kind==='home')updatePrompt(Math.hypot(player.position.x-activeBuilding.x,player.position.z-(activeBuilding.z-1.6))<2.25?'КРОВАТЬ · P — СПАТЬ ДО 07:00':'КВАРТИРА · ПОДОЙДИ К КРОВАТИ · E — ВЫЙТИ');
    else if(activeBuilding)updatePrompt(activeBuilding.name+' · WASD — ходить · Shift — бежать · E — выйти');
    else if(nearDoor)updatePrompt('E — сесть в Волгу · F — перелить бензин из канистр в бак');
    else if(!activeBuilding&&Math.hypot(player.position.x-worldPoint(0,2.55).x,player.position.z-worldPoint(0,2.55).z)<2.0)updatePrompt(trunkOpen?(starterRodHeld?'E — положить ручку обратно в багажник · F — перелить бензин':'E — взять ручку заводки из багажника · F — перелить бензин'):'O — открыть багажник');
    else if(rivalDistance<14)updatePrompt('САМОКАТЧИК G2 MAX: «ВОЛГА — ХЛАМ! Я ТЕБЯ ПОБЬЮ!» · T — ОТВЕТИТЬ ГОНКОЙ');
    else if(nearbyBuilding)updatePrompt('E — войти в '+nearbyBuilding.name);
    else if(!nearFront)updatePrompt('WASD — идти · Shift — бежать · Подойди к передку и удерживай E, чтобы завести ручкой');
    if(nearFront&&!engineOn&&starterHold===0)updatePrompt(starterRodHeld?'РУЧКА В РУКАХ: УДЕРЖИВАЙ E 2.4 СЕКУНДЫ — ЗАВЕСТИ':'НУЖНА РУЧКА: ОТКРОЙ БАГАЖНИК (O) И ВОЗЬМИ ЕЁ (E)');
    const footCameraDistance=activeBuilding?THREE.MathUtils.clamp(activeBuilding.d*.22,1.7,3.0):5;
    const footCameraHeight=activeBuilding?2.15:3.0;
    _footCamPos.set(player.position.x+Math.sin(player.rotation.y)*footCameraDistance,footCameraHeight,player.position.z+Math.cos(player.rotation.y)*footCameraDistance);
    _footLookPos.set(player.position.x,1.25,player.position.z);
    camera.position.lerp(_footCamPos,1-Math.exp(-5*dt));
    camera.lookAt(_footLookPos);
    playerBody.position.y=.88+Math.abs(Math.sin(gameTime*9))*(f? .035:0);
    playerLegL.rotation.x=Math.sin(gameTime*9)*(f? .35:0);
    playerLegR.rotation.x=-Math.sin(gameTime*9)*(f? .35:0);
    const kmh=Math.round(Math.abs(speed)*3.6);speedEl.textContent=String(kmh);setNeedle(speedNeedle,kmh,180);
    rpmEl.textContent=String(Math.round(rpm));setNeedle(rpmNeedle,rpm/1000,6);gearEl.textContent=gear===-1?'R':gear===0?'N':String(gear);
  }
  updateDrag(dt);
  // Scooter riders cruise along the boulevard. Overtaking one earns a small arcade bonus.
  for(const scooter of scooters){
    scooter.group.position.z-=scooter.speed*dt;
    const dz=scooter.group.position.z-car.position.z;
    if(!scooter.passed&&Math.abs(scooter.group.position.x-car.position.x)<3.4&&dz> -2.8&&dz< -1.0&&speed>scooter.speed+1.2){
      scooter.passed=true;money+=100;notify('ОБОГНАЛ САМОКАТЧИКА! +₴100 · «ВОЛГА — ФИГНЯ?»');updateNeeds(0);
    }
    if(scooter.group.position.z<car.position.z-110){scooter.group.position.z=car.position.z+75+Math.random()*45;scooter.group.position.x=(Math.random()<.5?-1:1)*3.0;scooter.passed=false;}
    scooter.group.rotation.y=0;
  }
  drawWorldMap();
  renderer.render(scene,camera);
  if(isSoftwareGl)afterDraw(animate);else frameId=requestAnimationFrame(animate);
}

animate();
setTimeout(()=>{loading.classList.add('hidden');setTimeout(()=>loading.remove(),550)},500);

addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
  renderer.setPixelRatio(isSoftwareGl?1:Math.min(devicePixelRatio,2));
});
