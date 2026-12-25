// Compile a program and keep uniform locations local to that program.
export function program(gl,vertex,fragment){
  const prog=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const uniforms=new Map();
  function loc(key){
    if(!uniforms.has(key))uniforms.set(key,gl.getUniformLocation(prog,key));
    return uniforms.get(key);
  }
  return {use:()=>gl.useProgram(prog),loc};
}
