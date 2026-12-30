/** Load existing cloud cover or the explicitly confirmed durable local crop.
 * Missing cross-device local files fall back to typography. */
export async function loadPosterCover(canvas:any, path:string, api:any=wx):Promise<any>{
  if(!path)return null;
  try {
    let local=path;
    if(path.startsWith('cloud://')){
      if(!api.cloud)return null;
      const out=await api.cloud.downloadFile({fileID:path});
      local=out?.tempFilePath||'';
    }
    if(!local)return null;
    if(!canvas||typeof canvas.createImage!=='function'){
      if(typeof api.getImageInfo!=='function')return null;
      return await new Promise(resolve=>api.getImageInfo({src:local,success:()=>resolve(local),fail:()=>resolve(null)}));
    }
    return await new Promise(resolve=>{
      const image=canvas.createImage();let done=false;
      const finish=(value:any)=>{if(done)return;done=true;clearTimeout(timer);resolve(value);};
      const timer=setTimeout(()=>finish(null),5000);
      image.onload=()=>finish(image);image.onerror=()=>finish(null);image.src=local;
    });
  } catch(_){return null;}
}
