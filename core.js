export const LEGACY_DEFAULTS = {count:8,spacing:4,speed:.35,pause:20,accessible:20,standard:60,accessTime:120,bays:1,occupancy:90,availability:90,diameter:2.6,drop:5.06,scale:1,pauseAt:50,totalGuests:120,initialGuests:12,arrivalRate:120,seatMode:'mixed',seatsPerBalloon:2};
export const DEFAULTS = {...LEGACY_DEFAULTS,count:5,seatMode:'fleet',doubleCount:3,speed:32.177971129358326/130,accessible:0,occupancy:100,availability:100,totalGuests:2000,initialGuests:20,offload:60,openHours:12,verticalDescent:true,descentAt:95,descentDuration:30,pauseAt:35,clearanceMargin:.15};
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
export function calculate(p,length) {
  const travel=length/p.speed,descent=p.verticalDescent?(p.descentDuration??30):0,ride=travel+p.pause+descent,offload=p.offload??0;
  const boarding=p.standard*(1-p.accessible/100)+p.accessTime*p.accessible/100;
  const spacing=p.spacing/p.speed;
  const constraints={Spacing:spacing,[offload?'Shared station':'Boarding']:(boarding+offload)/(offload?1:p.bays),'Look-down stop':p.pause+spacing,...(descent?{'Vertical descent':descent+spacing}:{}),'Fleet circulation':(ride+boarding+offload)/p.count};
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
