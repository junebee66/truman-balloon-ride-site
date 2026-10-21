// Surface tests use world-space triangle geometry; broad phase avoids unrelated components.
export function createCollisionChecker(T){
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),nearest=new T.Vector3(),triangle=new T.Triangle();
 function surfaceHit(point,radius,colliders){for(const col of colliders){if(col.box.distanceToPoint(point)>radius)continue;const mesh=col.mesh,pos=mesh.geometry.attributes.position,ind=mesh.geometry.index,count=ind?ind.count:pos.count;for(let i=0;i<count;i+=3){a.fromBufferAttribute(pos,ind?ind.getX(i):i).applyMatrix4(mesh.matrixWorld);b.fromBufferAttribute(pos,ind?ind.getX(i+1):i+1).applyMatrix4(mesh.matrixWorld);c.fromBufferAttribute(pos,ind?ind.getX(i+2):i+2).applyMatrix4(mesh.matrixWorld);triangle.set(a,b,c);triangle.closestPointToPoint(point,nearest);if(nearest.distanceToSquared(point)<=radius*radius)return col;}}return null;}
 function overlap(a,b){return a.point.distanceToSquared(b.point)<(a.radius+b.radius)**2;}
 return {surfaceHit,overlap};
}
