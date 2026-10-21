export function createMinimap({getPoints,getConfig,getBalloons,getIndex,getState,getCamera,getView}){
 const panel=document.createElement('div');panel.className='ride-minimap glass';panel.hidden=true;panel.innerHTML='<div class="eyebrow">LIVE RIDE MAP <span>PLAN ↑</span></div><canvas width="460" height="400" aria-label="Live route map showing selected balloon, other balloons, station and viewing direction"></canvas><div class="map-legend"><span>● You</span><span>● Board / exit</span><span>● Look-down</span></div><p id="minimap-state"></p>';document.getElementById('stage').append(panel);const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d'),stateLabel=panel.querySelector('p');let last=0;
 function update(){panel.hidden=getView()!=='pov';if(panel.hidden||performance.now()-last<80)return;last=performance.now();const points=getPoints(),p=getConfig(),b=getBalloons()[getIndex()];if(!b)return;
 const minX=Math.min(...points.map(x=>x.x)),maxX=Math.max(...points.map(x=>x.x)),minZ=Math.min(...points.map(x=>x.z)),maxZ=Math.max(...points.map(x=>x.z));const scale=Math.min(190/Math.max(.1,maxX-minX),148/Math.max(.1,maxZ-minZ));const project=v=>[115+(v.x-(minX+maxX)/2)*scale,98+(v.z-(minZ+maxZ)/2)*scale];ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,230,200);
 ctx.strokeStyle='#d8e6f0';ctx.lineWidth=.6;for(let x=15;x<230;x+=20){ctx.beginPath();ctx.moveTo(x,12);ctx.lineTo(x,180);ctx.stroke()}for(let y=18;y<190;y+=20){ctx.beginPath();ctx.moveTo(12,y);ctx.lineTo(220,y);ctx.stroke()}
 ctx.beginPath();points.forEach((v,i)=>{const q=project(v);i?ctx.lineTo(...q):ctx.moveTo(...q)});ctx.closePath();ctx.strokeStyle='#90aec7';ctx.lineWidth=4;ctx.lineJoin='round';ctx.stroke();
 const dot=(v,color,r)=>{const q=project(v);ctx.beginPath();ctx.arc(...q,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();return q};
 for(const other of getBalloons())if(other.visible&&other!==b)dot(other.position,'#8aacc5',3);
 dot(points[0],'#57a47b',5);const stop=points[Math.round(p.pauseAt/100*(points.length-1))];dot(stop,'#d8a15a',4);
 const q=project(b.position),camera=getCamera(),dir={x:0,y:0,z:0};const e=camera.matrixWorld.elements,angle=Math.atan2(-e[10],-e[8]);ctx.beginPath();ctx.moveTo(...q);ctx.arc(q[0],q[1],24,angle-.5,angle+.5);ctx.closePath();ctx.fillStyle='#2889de35';ctx.fill();dot(b.position,'#1674cf',5);
 const s=getState(),percent=Math.min(100,s.fraction*100);ctx.fillStyle='#547895';ctx.font='9px sans-serif';ctx.fillText('Viewing direction',12,193);stateLabel.textContent=`B${getIndex()+1} · ${percent.toFixed(0)}% of loop · centre ${(b.position.y-p.stationFloor).toFixed(1)} m above station`;
 }
 return {update};
}
