export const LEGACY_DEFAULTS = {count:8,spacing:4,speed:.35,pause:20,accessible:20,standard:60,accessTime:120,bays:1,occupancy:90,availability:90,diameter:2.6,drop:5.06,scale:1,pauseAt:50,totalGuests:120,initialGuests:12,arrivalRate:120,seatMode:'mixed',seatsPerBalloon:2};
export const DEFAULTS = {...LEGACY_DEFAULTS,count:5,seatMode:'fleet',doubleCount:3,speed:32.177971129358326/130,accessible:0,occupancy:100,availability:100,totalGuests:2000,initialGuests:20,offload:60,openHours:12,verticalDescent:true,descentAt:95,descentDuration:30,pauseAt:35,clearanceMargin:.15,bays:2,standard:30,ticketPrice:20,count:7,doubleCount:4,offload:30,spacing:2,descentDuration:10,pause:10,arrivalRate:200,initialGuests:4,descentAt:76,bayGap:2.25,indexSpeed:1,diameter:1.6,openAt:10,demand:[50,80,120,160,150,140,165,190,230,210,140,70]};
// Earlier default arrivals curve (peak 145/hr, below ride capacity so no queue formed).
// Saved setups still on it are moved to the current default; hand-edited curves are kept.
export const OLD_DEMAND=[30,55,85,110,100,90,100,125,145,130,85,45];
export function upgradeDemand(cfg){if(Array.isArray(cfg?.demand)&&cfg.demand.join()===OLD_DEMAND.join())cfg.demand=[...DEFAULTS.demand];return cfg;}
// Arrival times for the day: guests per hour from p.demand, spread through each
// hour with a deterministic jitter so the queue builds and drains gradually.
export function arrivalTimes(p){const hours=p.openHours??12,curve=p.demand,out=[];if(!Array.isArray(curve)||!curve.length)return null;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let h=0;h<hours;h++){const a=curve[h%curve.length]??0,n=Math.round(a);for(let i=0;i<n;i++){const u=(i+.15+.7*rnd())/n;const t=(h+u)*3600;out.push(t);}}
 const initial=Math.min(out.length,p.initialGuests??0);return [...Array(initial).fill(0),...out.sort((x,y)=>x-y)];}
export const seatsFor=(index,p)=>p.seatMode==='uniform'?(p.seatsPerBalloon??2):p.seatMode==='fleet'?(index<Math.min(p.count,p.doubleCount??3)?2:1):(index%2?2:1);
export const fleetSeats=p=>Array.from({length:p.count},(_,i)=>seatsFor(i,p)).reduce((a,b)=>a+b,0);
export function routeMetrics(points, scale=1) {
  const lengths=points.map((p,i)=>Math.hypot(...p.map((x,k)=>x-points[(i+1)%points.length][k]))*scale);
  return {lengths,length:lengths.reduce((a,b)=>a+b,0)};
}
export function pointOnRoute(points, fraction) {
  const m=routeMetrics(points);let distance=((fraction%1)+1)%1*m.length;
  for(let i=0;i<points.length;i++){if(distance<=m.lengths[i] || i===points.length-1){const t=m.lengths[i]?distance/m.lengths[i]:0;return points[i].map((v,k)=>v+(points[(i+1)%points.length][k]-v)*t);}distance-=m.lengths[i];}
}
// Two-bay pipeline: the ride runs from the load bay to the unload bay (bayGap
// short of a full loop); leaving the load bay and the final approach after the
// vertical descent run at indexSpeed.
export function pipelineZones(p,length){const g=Math.min(p.bayGap??3,length*.45),d=g/length,descentAt=p.verticalDescent?(p.descentAt??95)/100:0,exit=Math.min(g,p.pauseAt/100*length),approach=Math.max(0,(1-d)-Math.max(1-2*d,descentAt))*length;return {gap:g,fast:exit+approach,slow:length-g-exit-approach,vi:p.indexSpeed??.6};}
export function speedForRide(p,length,target){const stops=p.pause+(p.verticalDescent?(p.descentDuration??30):0);if(!(p.bays>1&&(p.offload??0)))return length/(target-stops);const z=pipelineZones(p,length);return z.slow/(target-stops-z.fast/z.vi);}
export function calculate(p,length) {
  const descent=p.verticalDescent?(p.descentDuration??30):0,offload=p.offload??0,pipe=p.bays>1&&offload,z=pipe?pipelineZones(p,length):null,travel=length/p.speed,ride=(pipe?z.slow/p.speed+z.fast/z.vi:travel)+p.pause+descent;
  const boarding=p.standard*(1-p.accessible/100)+p.accessTime*p.accessible/100;
  const spacing=p.spacing/p.speed;
  const constraints={Spacing:spacing,...(p.bays>1&&offload?{'Unload bay':offload+2*z.gap/z.vi,'Load bay':boarding+2*z.gap/z.vi}:{[offload?'Shared station':'Boarding']:(boarding+offload)/p.bays}),'Look-down stop':p.pause+spacing,...(descent?{'Vertical descent':descent+spacing}:{}),'Fleet circulation':pipe?(()=>{const loop=ride+boarding+offload+z.gap/z.vi,turn=Math.max(boarding,offload)+2*z.gap/z.vi;return loop/Math.max(1,Math.min(p.count,Math.floor(loop/turn)));})():(ride+boarding+offload)/p.count};
  const dispatch=Math.max(...Object.values(constraints));
  const bottleneck=Object.keys(constraints).filter(k=>Math.abs(constraints[k]-dispatch)<.001).join(' + ');
  const seats=fleetSeats(p)/p.count*p.occupancy/100,throughput=3600/dispatch*seats*p.availability/100;
  return {length,travel,ride,boarding,offload,descent,turnaround:ride+boarding+offload,spacing,constraints,dispatch,bottleneck,seats,throughput,daily:throughput*(p.openHours??12),maxCount:Math.floor(length/p.spacing),cycle:dispatch*p.count,activeAverage:ride/dispatch};
}
export function journeyState(age,p,m){
 let remaining=Math.max(0,age),previous=0;const stops=[{f:p.pauseAt/100,duration:p.pause,state:'Look-down pause'},...(m.descent?[{f:(p.descentAt??95)/100,duration:m.descent,state:'Vertical descent'}]:[])].sort((a,b)=>a.f-b.f);
 for(const stop of stops){const moving=(stop.f-previous)*m.travel;if(remaining<moving-1e-9)return {fraction:previous+remaining/m.travel,state:'Moving'};remaining-=moving;if(remaining<stop.duration-1e-9)return {fraction:stop.f,state:stop.state,...(stop.state==='Vertical descent'?{descentProgress:remaining/stop.duration}:m.descent&&Math.abs(stop.f-(p.descentAt??95)/100)<1e-9?{descentProgress:0}:{})};remaining-=stop.duration;previous=stop.f;}
 return {fraction:Math.min(1,previous+remaining/m.travel),state:'Moving'};
}
export function balloonState(time,index,p,m) {
  const age=((time-index*m.dispatch)%m.cycle+m.cycle)%m.cycle;
  const up=m.travel*p.pauseAt/100;
  if(age<up)return {fraction:age/m.travel,state:'Moving'};
  if(age<up+p.pause)return {fraction:p.pauseAt/100,state:'Look-down pause'};
  if(age<m.ride)return {fraction:(age-p.pause)/m.travel,state:'Moving'};
  return {fraction:0,state:age<m.ride+m.boarding?'Boarding':'Station queue'};
}
export function pairClearance(positions,diameter) {
  let min=Infinity,pair=[];
  for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++) {
    const gap=Math.hypot(...positions[i].point.map((v,k)=>v-positions[j].point[k]))-((positions[i].diameter??diameter)+(positions[j].diameter??diameter))/2;
    if(gap<min){min=gap;pair=[positions[i].id,positions[j].id];}
  }
  return {min,pair};
}
