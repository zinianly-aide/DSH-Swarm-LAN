import {timingSafeEqual} from 'node:crypto';
export function authorized(req,token){
  const wanted=Buffer.from('Bearer '+token);
  const actual=Buffer.from(req.headers.authorization??'');
  return actual.length===wanted.length&&timingSafeEqual(actual,wanted);
}
export function respond(res,code,body){
  res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  res.end(JSON.stringify(body));
}
export async function readJSON(req){
  let length=0;const parts=[];
  for await(const b of req){length+=b.length;if(length>65536)throw new Error('Body too large');parts.push(b);}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
export async function readResponseJSON(response,maxBytes=1048576){
  if(!response.body)throw new Error('Response body missing');
  let length=0;const chunks=[];
  for await(const chunk of response.body){
    length+=chunk.byteLength;
    if(length>maxBytes)throw new Error('Response body too large');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
