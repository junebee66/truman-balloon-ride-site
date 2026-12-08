import {routeMetrics,journeyState,seatsFor,arrivalTimes} from './core.js';
import {ridePoint,centreElevation,stationFraction} from './setup.js';

// Conservative capsules enclose the envelope, rider/seat and suspension.
// Exact minimum capsule separation is evaluated on every overlapping pair of
// affine time segments, including boarding, pauses, descent and unloading.
export function protectionRadius(id,p){const d=p.diameters?.[id]??p.diameter,n=seatsFor(id,p);return Math.max(d/2*1.01+.03,Math.hypot(Math.max(.72,n*.55+.02)/2,.32),(n-1)*.25+.34)+(p.clearanceMargin??.15)/2;}
export function bayShift(p,points,bay){if(!bay)return 0;const L=routeMetrics(points).length*(p.scale??1);return Math.min(.45,bay*(p.bayGap??3)/L);}
export function bayJourney(age,p,m,d){if(!d)return journeyState(age,p,m);const q={...p,pauseAt:p.pauseAt+d*100,descentAt:(p.descentAt??95)+d*100},s=journeyState(age,q,m);return {...s,fraction:((s.fraction-d)%1+1)%1};}
// Two-bay pipeline: a balloon arrives at the unload bay (bayGap upstream of the
// station point), unloads, indexes forward at indexSpeed to the load bay, loads
// and departs. The short station zones (leaving the load bay, final approach
// after the vertical descent, and the index hop) run at indexSpeed.
export const isPipeline=p=>(p.bays??1)>1;
export function pipeKnots(p,points,m){
 const rm=routeMetrics(points),L=rm.length*(p.scale??1),d=bayShift(p,points,1),slow=1/m.travel,fast=(p.indexSpeed??.6)/L,pa=p.pauseAt/100,desc=m.descent?(p.descentAt??95)/100:null,start=stationFraction(points,p.stationIndex??3),end=1-d;
 const exitEnd=Math.min(d,pa),approach=Math.min(end,Math.max(1-2*d,desc??0));
 const cuts=new Set([exitEnd,approach,end,pa]);if(desc!==null)cuts.add(desc);let sum=0;for(const l of rm.lengths){cuts.add(((sum/rm.length-start)%1+1)%1);sum+=l;}for(const [f] of p.heightProfile??[])cuts.add(f/100);
 const list=[...cuts].filter(c=>c>1e-9&&c<=end+1e-9).sort((a,b)=>a-b);
 const knots=[{t:0,f:0,state:'Moving'}];let t=0,f=0,after=false;
 for(const c of list){const mid=(f+c)/2;t+=(c-f)/(mid<exitEnd||mid>approach?fast:slow);f=c;knots.push({t,f,state:'Moving'});
  if(Math.abs(c-pa)<1e-9&&p.pause>0){t+=p.pause;knots.push({t,f,state:'Look-down pause'});}
  if(desc!==null&&Math.abs(c-desc)<1e-9){knots.at(-1).dp=0;t+=m.descent;knots.push({t,f,state:'Vertical descent',dp:1});after=true;}}
 return {knots,ride:t,end,fast};
}
export function pipeState(age,p,m,pk){const k=pk.knots;if(age<=0)return {fraction:0,state:'Moving'};for(let i=1;i<k.length;i++){if(age<=k[i].t+1e-9){const a=k[i-1],b=k[i],u=b.t>a.t?(age-a.t)/(b.t-a.t):1,s={fraction:a.f+(b.f-a.f)*u,state:b.state};if(a.dp!==undefined&&b.dp!==undefined)s.descentProgress=a.dp+(b.dp-a.dp)*u;return s;}}return {fraction:pk.end,state:'Moving'};}
function pipeTrajectory(p,points,m,boarding){
 const pk=pipeKnots(p,points,m),hop=(1-pk.end)/pk.fast,pt=(t,f,dp)=>{const v=ridePoint(points,p,f%1);return {t,point:[v[0]*p.scale,centreElevation(points,p,f%1,dp),v[2]*p.scale,v[1]*p.scale]};};
 const out=[pt(0,0)];for(const k of pk.knots)out.push(pt(boarding+k.t,k.f,k.dp));const arrive=boarding+pk.ride;out.push(pt(arrive+m.offload,pk.end),pt(arrive+m.offload+hop,1));return out;
}
export function trajectory(p,points,m,boarding,bay=0){if(isPipeline(p))return pipeTrajectory(p,points,m,boarding);
 const d=bayShift(p,points,bay),rm=routeMetrics(points),start=stationFraction(points,p.stationIndex??3),abs=new Set([0,p.pauseAt/100]);let sum=0;
 for(const l of rm.lengths){abs.add(((sum/rm.length-start)%1+1)%1);sum+=l;}
 for(const [f] of p.heightProfile??[])abs.add(f/100);
 if(m.descent)abs.add((p.descentAt??95)/100);
 const fractions=new Set([0,1]);for(const a of abs){const s=a+d;if(s>=0&&s<=1)fractions.add(s);if(s-1>=0)fractions.add(s-1);}
 const sp=d?{...p,pauseAt:p.pauseAt+d*100,descentAt:(p.descentAt??95)+d*100}:p;
 const events=[{f:sp.pauseAt/100,d:p.pause},...(m.descent?[{f:sp.descentAt/100,d:m.descent}]:[])];
 const times=new Set([0,boarding,boarding+m.ride,boarding+m.ride+m.offload]);
 for(const f of fractions){const t=boarding+f*m.travel+events.filter(e=>e.f<f-1e-9).reduce((v,e)=>v+e.d,0);times.add(t);let extra=0;for(const e of events.filter(e=>Math.abs(e.f-f)<1e-9)){extra+=e.d;times.add(t+extra);}}
 return [...times].sort((a,b)=>a-b).map(t=>{const s=t<boarding||t>=boarding+m.ride?{fraction:((1-d)%1+1)%1}:bayJourney(t-boarding,p,m,d),v=ridePoint(points,p,s.fraction);return {t,point:[v[0]*p.scale,centreElevation(points,p,s.fraction,s.descentProgress),v[2]*p.scale,v[1]*p.scale]};});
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
 constructor(p,m,points){this.p={...p};this.m=m;this.points=points;this.time=0;this.events=[];this.waiting=[];this.balloons=Array.from({length:p.count},(_,id)=>({id,state:'idle',guests:[],bay:0,boardAt:0}));this.guests=[];this.bookings=[];this.nextLaunch=0;this.boardings=0;this.nextBalloon=0;this.completed=0;this.seatCredit=.999999;this.holds=0;this.maxDelay=0;this.close=(p.openHours??12)*3600;this.pk=isPipeline(p)?pipeKnots(this.p,points,m):null;{let s=0,t=0;for(let id=0;id<p.count;id++){const n=seatsFor(id,p);t+=n;if(n===1)s+=n;}this.singleShare=t?s/t:0;}const curve=arrivalTimes(p),total=curve?curve.length:p.totalGuests??120,initial=curve?Math.min(total,p.initialGuests??0):Math.min(total,p.initialGuests??12);for(let i=0;i<total;i++){const arrival=curve?curve[i]:i<initial?0:(i-initial+1)*3600/(p.arrivalRate??120);this.guests.push({id:i,state:'not-arrived',arrival,readyAt:arrival+(i<initial?0:8),balloon:null,line:((i*.6180339887)%1)<this.singleShare?'single':'double'});this.event(arrival,'arrive',i);}this.advance(0);}
 event(at,type,id){let i=0,j=this.events.length;while(i<j){const k=(i+j)>>1;if(this.events[k].at<=at)i=k+1;else j=k;}this.events.splice(i,0,{at,type,id});}
 reserve(id,t,boarding,bay=0,commit=true){const path=trajectory(this.p,this.points,this.m,boarding,bay),duration=path.at(-1).t,radius=protectionRadius(id,this.p),parts=assemblyParts(id,this.p),earliest=Math.max(t,this.nextLaunch-boarding);let start=earliest;const others=this.bookings.filter(b=>b.end>start);const bound=Math.max(start,...others.map(b=>b.end))+.01;
  while(start<=bound){const booking={id,start,end:start+duration,path,radius,parts};if(booking.end>this.close+1e-6)return null;booking.bay=bay;if(!others.some(b=>pathsConflict(booking,b))){if(!commit)return booking;this.bookings.push(booking);const delay=start-earliest;if(delay>.001){this.holds++;this.maxDelay=Math.max(this.maxDelay,delay);}return booking;}if(start===bound)break;start=Math.min(start+1,bound);}return null;
 }
 pump(t){if(this.p.occupancy<=0||this.p.availability<=0||t>=this.close)return;const eligible=()=>this.waiting.filter(id=>this.guests[id].reservation===undefined);
  for(let n=0;n<this.p.count;n++){const ids=eligible();if(!ids.length)break;const idle=this.balloons.filter(b=>b.state==='idle');const b=this.pk?idle.sort((x,y)=>(y.parkAt??-1)-(x.parkAt??-1))[0]:Array.from({length:this.p.count},(_,i)=>this.balloons[(this.nextBalloon+i)%this.p.count]).find(b=>b.state==='idle');if(!b)break;
   const accessible=Math.floor((this.boardings+1)*this.p.accessible/100)>Math.floor(this.boardings*this.p.accessible/100),service=accessible?this.p.accessTime:this.p.standard;let best=null;for(let bay=0;bay<(isPipeline(this.p)?1:Math.max(1,this.p.bays??1));bay++){const c=this.reserve(b.id,t,service,bay,false);if(c&&(!best||c.start<best.start-1e-6))best=c;}if(this.pk&&best&&this.balloons.some(o=>o!==b&&o.state!=='idle'&&o.parkAt<best.start-1e-6))break;const booking=best&&this.reserve(b.id,best.start,service,best.bay);if(!booking)break;
   this.nextBalloon=(b.id+1)%this.p.count;this.boardings++;this.seatCredit+=seatsFor(b.id,this.p)*this.p.occupancy/100;const quota=Math.floor(this.seatCredit+1e-8);this.seatCredit-=quota;const pref=seatsFor(b.id,this.p)>1?'double':'single',head=l=>{const id=ids.find(id=>this.guests[id].line===l);return id===undefined?-1:t-this.guests[id].readyAt},other=pref==='double'?'single':'double',own=head(other)>head(pref)+90?other:pref,selected=[...ids.filter(id=>this.guests[id].line===own),...ids.filter(id=>this.guests[id].line!==own)].slice(0,quota);Object.assign(b,{state:'reserved',guests:selected,boardAt:booking.start,departAt:booking.start+service,returnAt:booking.start+service+(this.pk?this.pk.ride:this.m.ride),offloadEnd:this.pk?booking.start+service+this.pk.ride+this.m.offload:booking.end,parkAt:booking.end,accessible,bay:booking.bay});for(const id of selected)this.guests[id].reservation=b.id;
   this.nextLaunch=b.departAt+(this.pk?this.m.dispatch:Math.max(this.m.spacing,this.p.pause+this.m.spacing,this.m.descent+this.m.spacing))/(this.p.availability/100);this.event(b.boardAt,'board',b.id);this.event(b.departAt,'depart',b.id);this.event(b.returnAt,'return',b.id);this.event(Math.max(b.returnAt,b.offloadEnd-8),'leave',b.id);this.event(b.offloadEnd,'complete',b.id);
  }
 }
 advance(target){if(target<this.time-1e-6){Object.assign(this,new ProtectedFlow(this.p,this.m,this.points));}target=Math.min(target,this.close);while(this.events.length&&this.events[0].at<=target){const e=this.events.shift(),t=e.at,g=this.guests[e.id],b=this.balloons[e.id];this.time=t;
  if(e.type==='arrive'){g.state=g.readyAt===t?'waiting':'approaching';if(g.state==='waiting')this.waiting.push(g.id);else this.event(g.readyAt,'ready',g.id);}
  if(e.type==='ready'){g.state='waiting';this.waiting.push(g.id);}
  if(e.type==='board'){b.state='boarding';for(const id of b.guests){const g=this.guests[id];g.state='boarding';g.boardAt=t;g.balloon=b.id;}const set=new Set(b.guests);this.waiting=this.waiting.filter(id=>!set.has(id));}
  if(e.type==='depart'){b.state='riding';for(const id of b.guests){this.guests[id].state='riding';this.guests[id].departAt=t;}}
  if(e.type==='return'){b.state='unloading';if(this.pk)b.bay=1;for(const id of b.guests)this.guests[id].state='unloading';}
  if(e.type==='leave')for(const id of b.guests){this.guests[id].state='exiting';this.guests[id].exitAt=t;}
  if(e.type==='complete'){for(const id of b.guests){this.guests[id].state='done';this.completed++;}b.guests=[];if(b.parkAt>t+1e-6){b.state='indexing';b.indexAt=t;this.event(b.parkAt,'park',b.id);}else{b.state='idle';b.bay=0;}}
  if(e.type==='park'){b.state='idle';b.bay=0;}
  if(!this.events.length||this.events[0].at>t)this.pump(t);
 }this.time=target;return this.stats();}
 stats(){const counts={waiting:0,approaching:0,boarding:0,riding:0,unloading:0,exiting:0,done:0,'not-arrived':0};for(const g of this.guests)counts[g.state]++;return {...counts,arrived:this.guests.length-counts['not-arrived'],completed:this.completed,total:this.guests.length,holds:this.holds,finished:this.time>=this.close};}
 bayFraction(bay){if(this.pk)return bay?this.pk.end:0;return ((1-bayShift(this.p,this.points,bay))%1+1)%1;}
 bayOffset(bay){if(!bay)return [0,0,0];const a=ridePoint(this.points,this.p,0),c=ridePoint(this.points,this.p,this.bayFraction(bay));return [(c[0]-a[0])*this.p.scale,0,(c[2]-a[2])*this.p.scale];}
 routeState(index){const b=this.balloons[index];if(this.pk){if(b.state==='riding')return pipeState(this.time-b.departAt,this.p,this.m,this.pk);if(b.state==='indexing')return {fraction:Math.min(1,this.pk.end+(this.time-b.indexAt)*this.pk.fast)%1,state:'Indexing'};return {fraction:b.bay?this.pk.end:0,state:b.state};}const d=bayShift(this.p,this.points,b.bay||0);return b.state==='riding'?bayJourney(this.time-b.departAt,this.p,this.m,d):{fraction:this.bayFraction(b.bay||0),state:b.state};}
}
