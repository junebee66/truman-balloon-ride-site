import { DEFAULTS, routeMetrics, pointOnRoute } from './core.js';
// Balloon centre height above the boarding floor along the loop (% of loop, metres).
// The high section takes the envelope (2 m) up to 0.3 m under the ceiling track pipe
// (model Y 19.6; boarding floor 5): 19.6 - 5 - 1.0 - 0.3 = 13.3 m.
export const PROFILE = [[0,4.12],[35,13.3],[76,13.3],[100,4.12]];
export const OLD_PROFILE = [[0,4.12],[35,9.55],[76,9.55],[100,4.12]];
// Saved setups still on the earlier default height profile move to the current one; edited profiles are kept.
const OLD_CLOOP=[[0,4.12],[14,4.12],[35,9.55],[85,9.55],[100,4.12]];
export function upgradeProfile(cfg){const h=JSON.stringify(cfg?.heightProfile);if(h===JSON.stringify(OLD_PROFILE))cfg.heightProfile=PROFILE.map(p=>[...p]);else if(h===JSON.stringify(OLD_CLOOP))cfg.heightProfile=OLD_CLOOP.map(([f,y])=>[f,y===9.55?13.3:y]);return cfg;}
export const SETUP_DEFAULTS = {stationIndex:3,stationFloor:5,queueX:0,queueZ:0,queueAngle:0,heightEnabled:true,heightProfile:PROFILE,collisionLayer:true,scenery:true,fog:.003};
export function profileHeight(profile,percent) {
  const p=Math.max(0,Math.min(100,percent));
  for(let i=1;i<profile.length;i++)if(p<=profile[i][0]){const a=profile[i-1],b=profile[i];return a[1]+(b[1]-a[1])*(p-a[0])/(b[0]-a[0]);}
  return profile.at(-1)[1];
}
export function stationFraction(points,index){const m=routeMetrics(points);return m.lengths.slice(0,Math.min(index,points.length-1)).reduce((a,b)=>a+b,0)/m.length;}
export function ridePoint(points,p,f){return pointOnRoute(points,f+stationFraction(points,p.stationIndex??3));}
export function centreElevation(points,p,f,descentProgress){if(!p.heightEnabled)return ridePoint(points,p,f)[1]*p.scale-p.drop;let h=profileHeight(p.heightProfile,f*100);if(p.verticalDescent&&f>=(p.descentAt??95)/100-1e-9){const high=profileHeight(p.heightProfile,p.descentAt??95),low=p.heightProfile[0][1];h=descentProgress===undefined?low:high+(low-high)*descentProgress;}return p.stationFloor+h;}
export function formatDuration(seconds){const n=Math.max(0,Math.round(seconds));return `${Math.floor(n/60)} min ${String(n%60).padStart(2,'0')} sec`;}
export const LIMITS={count:[1,40],doubleCount:[0,40],offload:[0,180],openHours:[10,14],descentAt:[50,99],descentDuration:[5,120],clearanceMargin:[.05,2],spacing:[1,12],speed:[.05,2],pause:[0,180],totalGuests:[0,2000],initialGuests:[0,200],arrivalRate:[1,1200],seatsPerBalloon:[1,6],accessible:[0,100],standard:[30,180],accessTime:[60,300],bays:[1,4],occupancy:[0,100],availability:[0,100],diameter:[1,5],drop:[2.5,12],pauseAt:[5,95],scale:[.1,3],structure:[5,100],stationFloor:[-20,100],queueX:[-30,30],queueZ:[-30,30],queueAngle:[-180,180],bayGap:[.5,12],indexSpeed:[.1,5],openAt:[0,23]};
export function validateSetup(value){
 if(!value||typeof value!=='object'||!Array.isArray(value.points)||value.points.length<3||value.points.length>30)throw Error('A setup needs 3–30 route points.');
 const points=value.points.map(p=>{if(!Array.isArray(p)||p.length!==3||!p.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000))throw Error('Invalid route coordinates.');return [...p]});
 if(routeMetrics(points).length<.1||points.some((p,i)=>Math.hypot(...p.map((v,k)=>v-points[(i+1)%points.length][k]))<.01))throw Error('Adjacent route points must be separate.');
 const input=value.config;if(!input||typeof input!=='object')throw Error('Missing configuration.');
 const config={...DEFAULTS,structure:28,...SETUP_DEFAULTS,heightProfile:PROFILE.map(p=>[...p])};
 for(const [key,[min,max]] of Object.entries(LIMITS))if(key in input){const v=input[key];if(!Number.isFinite(v)||v<min||v>max)throw Error(`${key} must be between ${min} and ${max}.`);config[key]=v;}
 for(const key of ['count','doubleCount','openHours','totalGuests','initialGuests','seatsPerBalloon','bays'])if(!Number.isInteger(config[key]))throw Error(`${key} must be a whole number.`);

 if('seatMode' in input){if(!['mixed','uniform','fleet'].includes(input.seatMode))throw Error('Unknown seating mode.');config.seatMode=input.seatMode;}
 if('stationIndex' in input){if(!Number.isInteger(input.stationIndex)||input.stationIndex<0||input.stationIndex>=points.length)throw Error('Station point is outside the route.');config.stationIndex=input.stationIndex;}else config.stationIndex=Math.min(3,points.length-1);
 for(const key of ['heightEnabled','collisionLayer','scenery','verticalDescent'])if(key in input){if(typeof input[key]!=='boolean')throw Error(`Invalid ${key}.`);config[key]=input[key];}
 if('fog' in input){if(!Number.isFinite(input.fog)||input.fog<0||input.fog>.01)throw Error('Fog must be between 0 and 0.01.');config.fog=input.fog;}
 if('heightProfile' in input){const a=input.heightProfile;if(!Array.isArray(a)||a.length<2||a.length>20||a.some((p,i)=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<0||p[0]>100||p[1]<3||p[1]>30||(i&&p[0]<=a[i-1][0])))throw Error('Height keys need increasing percentages and heights between 3 and 30 m.');if(a[0][0]!==0||a.at(-1)[0]!==100||Math.abs(a[0][1]-a.at(-1)[1])>1e-6)throw Error('The 0% and 100% heights must match.');config.heightProfile=a.map(p=>[...p]);}
 if('diameters' in input){if(!Array.isArray(input.diameters)||input.diameters.length>40||input.diameters.some(d=>d!==null&&(!Number.isFinite(d)||d<1||d>5)))throw Error('Invalid balloon diameters.');config.diameters=input.diameters.map(d=>d??config.diameter);}
 if('demand' in input){const a=input.demand;if(!Array.isArray(a)||a.length<1||a.length>24||a.some(v=>!Number.isFinite(v)||v<0||v>5000))throw Error('Hourly demand must be 1–24 numbers between 0 and 5000.');config.demand=[...a];}
 config.doubleCount=Math.min(config.count,config.doubleCount);if(!('offload' in input))config.offload=0;if(!('verticalDescent' in input))config.verticalDescent=false;return {config,points};
}
export function parseConfiguration(text){
 const data=JSON.parse(text);if(data.format!=='truman-balloon-lab'||data.version!==1)throw Error('Choose a Truman Balloon Lab configuration JSON (version 1).');
 const current=validateSetup(data.current);if(!Array.isArray(data.scenarios)||data.scenarios.length>12)throw Error('A file can contain up to 12 comparison scenarios.');
 const scenarios=data.scenarios.map((s,i)=>({...validateSetup(s),id:`import-${i}`,name:typeof s.name==='string'?s.name.slice(0,50):`Scenario ${i+1}`}));
 const playback=data.playback??1;if(![1,5,10,30].includes(playback))throw Error('Invalid playback speed.');
 return {current,scenarios,playback};
}
