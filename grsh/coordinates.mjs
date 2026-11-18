// Engineering X grows left-to-right on the facade; depth grows into the cabinet.
// Three.js facade camera is at positive Z, therefore depth maps to negative Z.
export const worldPosition=(x,height,depth)=>[x,height,-depth];
export const CAD_AXES={
 ACB1:[0,1,0,0,0,0,1,0,1,0,0,0,0,0,0,1],
 CCB630:[0,-1,0,0,1,0,0,0,0,0,1,0,0,0,0,1],
 ACB3:[0,0,-1,0,0,1,0,0,1,0,0,0,0,0,0,1],
 CCB250:[-1,0,0,0,0,0,1,0,0,1,0,0,0,0,0,1]
};
