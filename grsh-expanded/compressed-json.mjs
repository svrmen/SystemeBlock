export async function compressedJson(response){
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes[0]!==31||bytes[1]!==139)return new Response(bytes).json();
 return new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))).json();
}
