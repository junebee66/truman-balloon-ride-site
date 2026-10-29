import {routeMetrics,journeyState,seatsFor} from './core.js';
import {ridePoint,centreElevation,stationFraction} from './setup.js';

// Conservative capsules enclose the envelope, rider/seat and suspension.
// Exact minimum capsule separation is evaluated on every overlapping pair of
// affine time segments, including boarding, pauses, descent and unloading.
export function protectionRadius(id,p){const d=p.diameters?.[id]??p.diameter,n=seatsFor(id,p);return Math.max(d/2*1.01+.03,Math.hypot(Math.max(.72,n*.55+.02)/2,.32),(n-1)*.25+.34)+(p.clearanceMargin??.15)/2;}
export function trajectory(p,points,m,boarding){
 const rm=routeMetrics(points),start=stationFraction(points,p.stationIndex??3),fractions=new Set([0,1,p.pauseAt/100]);let sum=0;
 for(const l of rm.lengths){fractions.add(((sum/rm.length-start)%1+1)%1);sum+=l;}
 for(const [f] of p.heightProfile??[])fractions.add(f/100);
 if(m.descent)fractions.add((p.descentAt??95)/100);
 const events=[{f:p.pauseAt/100,d:p.pause},...(m.descent?[{f:(p.descentAt??95)/100,d:m.descent}]:[])];
 const times=new Set([0,boarding,boarding+m.ride,boarding+m.ride+m.offload]);
 for(const f of fractions){const t=boarding+f*m.travel+events.filter(e=>e.f<f-1e-9).reduce((v,e)=>v+e.d,0);times.add(t);let extra=0;for(const e of events.filter(e=>Math.abs(e.f-f)<1e-9)){extra+=e.d;times.add(t+extra);}}
 return [...times].sort((a,b)=>a-b).map(t=>{const s=t<boarding||t>=boarding+m.ride?{fraction:0}:journeyState(t-boarding,p,m),v=ridePoint(points,p,s.fraction);return {t,point:[v[0]*p.scale,centreElevation(points,p,s.fraction,s.descentProgress),v[2]*p.scale,v[1]*p.scale]};});
}
function at(a,b,t,offset){const f=(t-offset-a.t)/(b.t-a.t||1);return a.point.map((v,i)=>v+(b.point[i]-v)*f);}
export function assemblyParts(id,p){const r=(p.diameters?.[id]??p.diameter)/2*1.01+.03,seat=seatsFor(id,p),margin=(p.clearanceMargin??.15)/2;return [{low:0,high:0,radius:r+margin},{low:-4.3,high:-r,radius:Math.max(.4,Math.hypot(Math.max(.72,seat*.55+.02)/2,.32),(seat-1)*.25+.34)+margin},{low:r,high:'ceiling',radius:.08+margin}];}
function capsuleHit(a0,a1,b0,b1,a,b){
 const x=a0[0]-b0[0],z=a0[2]-b0[2],dx=a1[0]-b1[0]-x,dz=a1[2]-b1[2]-z,low=(v,s)=>v[1]+s.low,high=(v,s)=>s.high==='ceiling'?Math.max(v[1]+s.low,v[3]):v[1]+s.high;
 const gaps=[[low(a0,a)-high(b0,b),low(a1,a)-high(b1,b)],[low(b0,b)-high(a0,a),low(b1,b)-high(a1,a)]],cuts=[0,1];for(const [g,h] of gaps)if((g<0&&h>0)||(g>0&&h<0))cuts.push(-g/(h-g));cuts.sort((a,b)=>a-b);
 for(let i=1;i<cuts.length;i++){const l=cuts[i-1],h=cuts[i],mid=(l+h)/2;let y=0,dy=0;for(const [g,v] of gaps)if(g+(v-g)*mid>0){y=g;dy=v-g;break;}const den=dx*dx+dy*dy+dz*dz,t=den?Math.max(l,Math.min(h,-(x*dx+y*dy+z*dz)/den)):l;if(Math.hypot(x+dx*t,y+dy*t,z+dz*t)<a.radius+b.radius+1e-7)return true;}return false;
}
export function pathsConflict(a,b){
 if(a.end<=b.start||b.end<=a.start)return false;let i=0,j=0;
 while(i<a.path.length-1&&j<b.path.length-1){const a0=a.path[i],a1=a.path[i+1],b0=b.path[j],b1=b.path[j+1],lo=Math.max(a.start+a0.t,b.start+b0.t),hi=Math.min(a.start+a1.t,b.start+b1.t);
 if(hi>=lo){const x=at(a0,a1,lo,a.start),y=at(b0,b1,lo,b.start),u=at(a0,a1,hi,a.start),v=at(b0,b1,hi,b.start);for(const pa of a.parts)for(const pb of b.parts)if(capsuleHit(x,u,y,v,pa,pb))return true;}
 if(a.start+a1.t<=b.start+b1.t)i++;else j++;
 }return false;
}
export class ProtectedFlow {
 constructor(p,m,points){this.p={...p};this.m=m;this.points=points;this.time=0;this.events=[];this.waiting=[];this.balloons=Array.from({length:p.count},(_,id)=>({id,state:'idle',guests:[],bay:0,boardAt:0}));this.guests=[];this.bookings=[];this.nextLaunch=0;this.boardings=0;this.nextBalloon=0;this.completed=0;this.seatCredit=.999999;this.holds=0;this.maxDelay=0;this.close=(p.openHours??12)*3600;const total=p.totalGuests??120,initial=Math.min(total,p.initialGuests??12);for(let i=0;i<total;i++){const arrival=i<initial?0:(i-initial+1)*3600/(p.arrivalRate??120);this.guests.push({id:i,state:'not-arrived',arrival,readyAt:arrival+(i<initial?0:8),balloon:null});this.event(arrival,'arrive',i);}this.advance(0);}
 event(at,type,id){let i=0,j=this.events.length;while(i<j){const k=(i+j)>>1;if(this.events[k].at<=at)i=k+1;else j=k;}this.events.splice(i,0,{at,type,id});}
 reserve(id,t,boarding){const path=trajectory(this.p,this.points,this.m,boarding),duration=path.at(-1).t,radius=protectionRadius(id,this.p),parts=assemblyParts(id,this.p),earliest=Math.max(t,this.nextLaunch-boarding);let start=earliest;const others=this.bookings.filter(b=>b.end>start);const bound=Math.max(start,...others.map(b=>b.end))+.01;
  while(start<=bound){const booking={id,start,end:start+duration,path,radius,parts};if(booking.end>this.close+1e-6)return null;if(!others.some(b=>pathsConflict(booking,b))){this.bookings.push(booking);const delay=start-earliest;if(delay>.001){this.holds++;this.maxDelay=Math.max(this.maxDelay,delay);}return booking;}if(start===bound)break;start=Math.min(start+1,bound);}return null;
 }
 pump(t){if(this.p.occupancy<=0||this.p.availability<=0||t>=this.close)return;const eligible=()=>this.waiting.filter(id=>this.guests[id].reservation===undefined);
  for(let n=0;n<this.p.count;n++){const ids=eligible();if(!ids.length)break;const b=Array.from({length:this.p.count},(_,i)=>this.balloons[(this.nextBalloon+i)%this.p.count]).find(b=>b.state==='idle');if(!b)break;
   const accessible=Math.floor((this.boardings+1)*this.p.accessible/100)>Math.floor(this.boardings*this.p.accessible/100),service=accessible?this.p.accessTime:this.p.standard,booking=this.reserve(b.id,t,service);if(!booking)break;
   this.nextBalloon=(b.id+1)%this.p.count;this.boardings++;this.seatCredit+=seatsFor(b.id,this.p)*this.p.occupancy/100;const quota=Math.floor(this.seatCredit+1e-8);this.seatCredit-=quota;const selected=ids.slice(0,quota);Object.assign(b,{state:'reserved',guests:selected,boardAt:booking.start,departAt:booking.start+service,returnAt:booking.start+service+this.m.ride,offloadEnd:booking.end,accessible,bay:0});for(const id of selected)this.guests[id].reservation=b.id;
   this.nextLaunch=b.departAt+Math.max(this.m.spacing,this.p.pause+this.m.spacing,this.m.descent+this.m.spacing)/(this.p.availability/100);this.event(b.boardAt,'board',b.id);this.event(b.departAt,'depart',b.id);this.event(b.returnAt,'return',b.id);this.event(Math.max(b.returnAt,b.offloadEnd-8),'leave',b.id);this.event(b.offloadEnd,'complete',b.id);
  }
 }
 advance(target){if(target<this.time-1e-6){Object.assign(this,new ProtectedFlow(this.p,this.m,this.points));}target=Math.min(target,this.close);while(this.events.length&&this.events[0].at<=target){const e=this.events.shift(),t=e.at,g=this.guests[e.id],b=this.balloons[e.id];this.time=t;
  if(e.type==='arrive'){g.state=g.readyAt===t?'waiting':'approaching';if(g.state==='waiting')this.waiting.push(g.id);else this.event(g.readyAt,'ready',g.id);}
  if(e.type==='ready'){g.state='waiting';this.waiting.push(g.id);}
  if(e.type==='board'){b.state='boarding';for(const id of b.guests){const g=this.guests[id];g.state='boarding';g.boardAt=t;g.balloon=b.id;}const set=new Set(b.guests);this.waiting=this.waiting.filter(id=>!set.has(id));}
  if(e.type==='depart'){b.state='riding';for(const id of b.guests){this.guests[id].state='riding';this.guests[id].departAt=t;}}
  if(e.type==='return'){b.state='unloading';for(const id of b.guests)this.guests[id].state='unloading';}
  if(e.type==='leave')for(const id of b.guests){this.guests[id].state='exiting';this.guests[id].exitAt=t;}
  if(e.type==='complete'){for(const id of b.guests){this.guests[id].state='done';this.completed++;}b.guests=[];b.state='idle';}
  if(!this.events.length||this.events[0].at>t)this.pump(t);
 }this.time=target;return this.stats();}
 stats(){const counts={waiting:0,approaching:0,boarding:0,riding:0,unloading:0,exiting:0,done:0,'not-arrived':0};for(const g of this.guests)counts[g.state]++;return {...counts,arrived:this.guests.length-counts['not-arrived'],completed:this.completed,total:this.guests.length,holds:this.holds,finished:this.time>=this.close};}
 routeState(index){const b=this.balloons[index];return b.state==='riding'?journeyState(this.time-b.departAt,this.p,this.m):{fraction:0,state:b.state};}
}
