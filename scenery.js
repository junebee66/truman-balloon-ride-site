import {createPanorama} from './panorama.js';
// Illustrative environment: procedural geometry, no external assets or surveyed terrain.
// Calgary-sky theme: golden-hour sky, dusk city with lit windows, hazy mountains, peach clouds.
export function createScenery(T,scene,getConfig){
 const group=new T.Group();group.name='Illustrative outdoor landscape';scene.add(group);let seed=43;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 const material=(color)=>new T.MeshStandardMaterial({color,roughness:.9});
 const SUN_DIR=new T.Vector3(-.55,.06,.83).normalize();
 const ground=new T.Mesh(new T.PlaneGeometry(1800,1800),material(0x8f8780));ground.rotation.x=-Math.PI/2;ground.position.y=-62;group.add(ground);
 const sky=new T.Mesh(new T.SphereGeometry(850,48,28),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{sunDir:{value:SUN_DIR}},
  vertexShader:'varying vec3 vPos; void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform vec3 sunDir; varying vec3 vPos; void main(){vec3 d=normalize(vPos);float h=d.y;'+
   'vec3 zenith=vec3(.42,.55,.76);vec3 mid=vec3(.70,.76,.88);vec3 peach=vec3(1.,.84,.70);vec3 amber=vec3(1.,.74,.52);vec3 below=vec3(.55,.52,.53);'+
   'vec3 col=mix(peach,mid,smoothstep(.04,.30,h));col=mix(col,zenith,smoothstep(.30,.85,h));col=mix(amber,col,smoothstep(-.02,.09,h));'+
   'float s=max(dot(d,sunDir),0.);col+=vec3(1.,.66,.36)*pow(s,6.)*.55+vec3(1.,.86,.62)*pow(s,90.)*.9;'+
   'col=mix(below,col,smoothstep(-.12,0.,h));gl_FragColor=vec4(col,1.);}'}));group.add(sky);
 const river=new T.Mesh(new T.PlaneGeometry(42,1300),new T.MeshStandardMaterial({color:0x9a8a80,metalness:.6,roughness:.18}));river.rotation.x=-Math.PI/2;river.position.set(115,-61.9,0);group.add(river);
 const matrix=new T.Object3D();const trunks=new T.InstancedMesh(new T.CylinderGeometry(.25,.4,3,5),material(0x4f4438),550),crowns=new T.InstancedMesh(new T.IcosahedronGeometry(2.2,1),material(0x5d6b4f),550);group.add(trunks,crowns);
 for(let i=0;i<550;i++){const angle=rand()*Math.PI*2,radius=50+rand()*260,x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;if(x>92&&x<138){i--;continue}const size=.6+rand()*1.3;matrix.position.set(x,-60.5,z);matrix.scale.set(size,size,size);matrix.updateMatrix();trunks.setMatrixAt(i,matrix.matrix);matrix.position.y=-57.2;matrix.scale.set(size,size*1.35,size);matrix.updateMatrix();crowns.setMatrixAt(i,matrix.matrix);crowns.setColorAt(i,new T.Color().setHSL(.20+rand()*.08,.18+rand()*.12,.26+rand()*.12));}
 // Dusk towers: facade texture with warm lit windows, used as colour + emissive map.
 function windowTexture(){const c=document.createElement('canvas');c.width=64;c.height=128;const x=c.getContext('2d');x.fillStyle='#596273';x.fillRect(0,0,64,128);for(let r=0;r<16;r++)for(let k=0;k<8;k++){const lit=rand();x.fillStyle=lit>.55?(lit>.85?'#fff0cf':'#ffc477'):'#1b2029';x.fillRect(k*8+2,r*8+2,4,5)}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;return t}
 const win=windowTexture();const towerMat=new T.MeshStandardMaterial({color:0xffffff,map:win,emissive:0xffffff,emissiveMap:win,emissiveIntensity:.55,roughness:.45,metalness:.35});
 const blocks=new T.InstancedMesh(new T.BoxGeometry(1,1,1),towerMat,260);group.add(blocks);
 for(let i=0;i<260;i++){const a=rand()*Math.PI*2,r=65+rand()*230,x=Math.cos(a)*r,z=Math.sin(a)*r;if(x>86&&x<144){i--;continue}const h=4+rand()**2.2*70;matrix.position.set(x,-62+h/2,z);matrix.scale.set(4+rand()*7,h,4+rand()*7);matrix.rotation.y=Math.round(rand()*3)*Math.PI/2;matrix.updateMatrix();blocks.setMatrixAt(i,matrix.matrix);blocks.setColorAt(i,new T.Color().setHSL(.6,.12,.55+rand()*.3));}
 const mountains=[];
 // Hazy distant Rockies with soft warm-lit snow.
 for(let i=0;i<36;i++){const a=i/36*Math.PI*2,r=320+rand()*90,h=90+rand()*105,w=55+rand()*55;const geo=new T.ConeGeometry(w,h,7,5);const pos=geo.attributes.position,colors=[];const stone=new T.Color().setHSL(.64,.16,.30+rand()*.08),snow=new T.Color(0xc9c2c4);for(let j=0;j<pos.count;j++){const y=pos.getY(j),t=(y+h/2)/h;const color=t>.68+Math.sin(j*7)*.07?snow:stone;colors.push(color.r,color.g,color.b)}geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();const peak=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true}));peak.userData.mountain=true;mountains.push(peak);peak.position.set(Math.cos(a)*r,-72+h/2,Math.sin(a)*r);peak.rotation.y=rand()*6;peak.scale.z=.7+rand()*.6;group.add(peak);}
 function cloudTexture(){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;const ctx=canvas.getContext('2d');for(let i=0;i<12;i++){const x=35+rand()*180,y=43+rand()*42,r=20+rand()*28;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,226,200,.75)');g.addColorStop(.55,'rgba(250,196,168,.35)');g.addColorStop(1,'rgba(255,200,170,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;}
 const clouds=new T.Group();group.add(clouds);const cloudMat=new T.SpriteMaterial({map:cloudTexture(),transparent:true,opacity:.75,depthWrite:false,fog:false});for(let i=0;i<38;i++){const a=rand()*6.28,r=140+rand()*430,cloud=new T.Sprite(cloudMat);cloud.position.set(Math.cos(a)*r,70+rand()*110,Math.sin(a)*r);const w=45+rand()*70;cloud.scale.set(w,w*.45,1);clouds.add(cloud);}
 const sunCanvas=document.createElement('canvas');sunCanvas.width=sunCanvas.height=128;const ctx=sunCanvas.getContext('2d'),glow=ctx.createRadialGradient(64,64,0,64,64,64);glow.addColorStop(0,'rgba(255,248,226,1)');glow.addColorStop(.16,'rgba(255,232,190,1)');glow.addColorStop(.26,'rgba(255,190,120,.6)');glow.addColorStop(1,'rgba(255,160,100,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);const texture=new T.CanvasTexture(sunCanvas);texture.colorSpace=T.SRGBColorSpace;const sun=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,fog:false}));sun.position.copy(SUN_DIR).multiplyScalar(560);sun.scale.set(130,130,1);group.add(sun);
const panos={};let pano=null,mood='golden';function usePano(m){if(pano&&pano.userData.mood===m)return;if(pano){pano.visible=false}pano=panos[m]||(panos[m]=createPanorama(T,SUN_DIR,m));if(!pano.parent)group.add(pano)}usePano(mood);pano.visible=false;
let current='',hero=false;function apply(){for(const ch of group.children){if(ch.name?.startsWith('City panorama'))ch.visible=hero&&ch===pano;else ch.visible=hero?(ch===sun&&mood!=='night'):true}current=''}
function setHero(on){hero=on;apply()}function setTime(m){mood=m;usePano(m);apply()}
const FOG={day:0xdde6ee,golden:0xc9bfd6,night:0x141626};
function update(){const p=getConfig(),key=[p.scenery,p.fog,hero,mood].join();if(key===current)return;current=key;group.visible=p.scenery;scene.fog=p.scenery?new T.FogExp2(hero?FOG[mood]:0xead3c2,p.fog*(hero?(mood==='night'?.02:.05):.4)):new T.Fog(0xe9c9b3,85,180);scene.background=p.scenery?new T.Color(hero?pano.userData.bg:0xb9c6da):null;}
 update();return {update,group,setHero,setTime};
}
