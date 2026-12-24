// Only explicit handoffs. There is no fetch handler, cache, token store or
// retry loop. waitUntil gives an in-flight POST a chance to outlive its page.
const drops='https://desktop-vjt2br2.tail385c9d.ts.net/api/media-share/drops';

function slideForm({id,authorization,entries}) {
  if (typeof id!=='string' || !/^[A-Za-z0-9_-]{0,80}$/.test(id) ||
      typeof authorization!=='string' || !/^Bearer \S+$/.test(authorization) ||
      !Array.isArray(entries) || entries.length!==(id?5:4)) return null;
  const fields=new Map(entries);
  const image=fields.get('image');
  if (!(image instanceof Blob) || !image.size || image.size>50*1024*1024 ||
      !/^[A-Za-z0-9_-]{8,80}$/.test(fields.get('requestId')||'') ||
      !/^(?:\d{4}-\d{2}-\d{2})?$/.test(fields.get('availableStartingDate')) ||
      !['','am','pm'].includes(fields.get('targetServicePeriod')) ||
      (id && !/^[1-9]\d*$/.test(fields.get('revision')))) return null;
  const form=new FormData();
  for (const [name,value] of fields) {
    if (name!=='image' && typeof value!=='string') return null;
    form.append(name,value);
  }
  return form;
}

self.addEventListener('message',event => {
  const {data,source,ports}=event;
  if (data?.type!=='mediashare-upload-v1' || !ports[0] || source?.type!=='window' ||
      !source.url.startsWith(self.registration.scope)) return;
  const port=ports[0];
  event.waitUntil((async () => {
    try {
      const body=slideForm(data);
      if (!body) return port.postMessage({status:400,value:{error:'Invalid slide upload. Select the image again.'}});
      const response=await fetch(data.id?drops+'/'+data.id:drops,{
        method:'POST',body,headers:{Authorization:data.authorization},
        credentials:'omit',redirect:'error',cache:'no-store'
      });
      port.postMessage({status:response.status,value:await response.json()});
    } catch {
      port.postMessage(null);
    } finally {
      port.close();
    }
  })());
});
