// Canonical local image references disambiguate equal filenames in different folders.
// Historical bare filenames remain valid; no arbitrary URLs or filesystem paths.
const prefix=/^\/img\/(pokemon|pixelmon|minecraft|chronicles|backpacks|waystones|framedblocks|elevator|ui|revision|shops\/artwork|shops\/minecraft|shops\/mods\/[a-z0-9_]+)\//;
const ext=/\.(webp|png|jpe?g|gif)$/i;
export function validGachaImage(value){
 if(typeof value!=='string'||value.length>255||value!==value.trim()||value.includes('..'))return false;
 const file=value.replace(prefix,'');
 return Boolean(file&&file.trim()===file&&!/[\\/\x00-\x1f\x7f?#%]/.test(file)&&ext.test(file));
}
export function gachaImageUrl(value,{legacy=true}={}){
 if(!validGachaImage(value))return null;
 const match=value.match(prefix);
 if(match)return match[0]+encodeURIComponent(value.slice(match[0].length));
 return legacy?'/img/pokemon/'+encodeURIComponent(value):null;
}
