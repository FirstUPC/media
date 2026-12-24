// Register early. Never hold an upload waiting for a worker to install.
export function createUploadTransport(backend) {
  let registration;
  try {
    navigator.serviceWorker?.register('./upload-worker.js', {scope:'./'})
      .then(value => { registration=value; }).catch(() => {});
  } catch { /* Private browsing or a native wrapper may disable registration. */ }

  const endpoint=backend+'/api/media-share/drops';
  return async (url,options={}) => {
    const worker=registration?.active;
    const {method,headers,body}=options;
    if (worker?.state!=='activated' || typeof MessageChannel==='undefined' ||
        worker.scriptURL!==new URL('./upload-worker.js',location.href).href ||
        method!=='POST' || !(body instanceof FormData) || !body.get('image')?.size ||
        typeof url!=='string' || !url.startsWith(endpoint) ||
        !/^(?:\/[A-Za-z0-9_-]{1,80})?$/.test(url.slice(endpoint.length))) {
      return fetch(url,options);
    }

    // A synchronous cloning/transfer failure means nothing was sent. After
    // postMessage succeeds only the receipt API can resolve an ambiguous POST.
    let channel;
    try {
      channel=new MessageChannel();
      worker.postMessage({
        type:'mediashare-upload-v1',id:url.slice(endpoint.length+1),
        authorization:headers.Authorization,entries:Array.from(body)
      },[channel.port2]);
    } catch {
      channel?.port1.close();channel?.port2.close();
      return fetch(url,options);
    }
    const port=channel.port1;
    return new Promise((resolve,reject) => {
      function close(){ clearTimeout(timer);port.close(); }
      function unconfirmed(){
        close();
        reject(new Error('Upload receipt unconfirmed. Check the saved upload before retrying.'));
      }
      const timer=setTimeout(unconfirmed,300000);
      port.onmessageerror=unconfirmed;
      port.onmessage=({data}) => {
        if (!data?.status) return unconfirmed();
        close();
        resolve({ok:data.status>=200 && data.status<300,status:data.status,json:async()=>data.value});
      };
    });
  };
}
