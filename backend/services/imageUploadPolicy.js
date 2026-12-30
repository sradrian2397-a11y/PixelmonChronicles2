export const uploadMimeTypes=new Set(['image/png','image/jpeg','image/webp','image/gif']);
export const uploadFormats=new Set(['png','jpeg','webp','gif']);
export function imageMagic(b){
 if(!Buffer.isBuffer(b))return null;
 if(b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'jpeg';
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'webp';
 if(b.length>=6&&['GIF87a','GIF89a'].includes(b.toString('ascii',0,6)))return 'gif';
 return null;
}
