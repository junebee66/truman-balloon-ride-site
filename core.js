export const DEFAULTS = {count:8,spacing:4,speed:.35,pause:20,accessible:20,standard:60,accessTime:120,bays:1,occupancy:90,availability:90,diameter:2.6,drop:5.06,scale:1,pauseAt:50,totalGuests:120,initialGuests:12,arrivalRate:120,seatMode:'mixed',seatsPerBalloon:2};
export function routeMetrics(points, scale=1) {
  const lengths=points.map((p,i)=>Math.hypot(...p.map((x,k)=>x-points[(i+1)%points.length][k]))*scale);
  return {lengths,length:lengths.reduce((a,b)=>a+b,0)};
}
export function pointOnRoute(points, fraction) {
  const m=routeMetrics(points);let distance=((fraction%1)+1)%1*m.length;
  for(let i=0;i<points.length;i++){if(distance<=m.lengths[i] || i===points.length-1){const t=m.lengths[i]?distance/m.lengths[i]:0;return points[i].map((v,k)=>v+(points[(i+1)%points.length][k]-v)*t);}distance-=m.lengths[i];}
}
export function calculate(p,length) {
  const travel=length/p.speed,ride=travel+p.pause;
  const boarding=p.standard*(1-p.accessible/100)+p.accessTime*p.accessible/100;
  const spacing=p.spacing/p.speed;
  const constraints={Spacing:spacing,Boarding:boarding/p.bays,'Look-down stop':p.pause+spacing,'Fleet circulation':(ride+boarding)/p.count};
  const dispatch=Math.max(...Object.values(constraints));
  const bottleneck=Object.keys(constraints).filter(k=>Math.abs(constraints[k]-dispatch)<.001).join(' + ');
  const seats=(p.seatMode==='uniform'?(p.seatsPerBalloon??2):1.5)*p.occupancy/100;
  return {length,travel,ride,boarding,spacing,constraints,dispatch,bottleneck,seats,throughput:3600/dispatch*seats*p.availability/100,maxCount:Math.floor(length/p.spacing),cycle:dispatch*p.count,activeAverage:ride/dispatch};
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
