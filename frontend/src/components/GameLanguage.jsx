import {FaGlobe} from 'react-icons/fa';
import {gameTerms,setGameLanguage,useGameLanguage} from '../utils/gameLanguage.js';
import '../styles/GameLanguage.scss';
export function GameLanguageSwitch(){
 const lang=useGameLanguage();
 return <div className="game-language" role="group" aria-label="Idioma del contenido de Minecraft" title="Idioma de los nombres del juego. La interfaz continúa en español."><FaGlobe aria-hidden="true"/><span className="game-language-label">Idioma del juego</span>{['es','en'].map(code=><button type="button" className={lang===code?'is-active':''} aria-label={code==='es'?'Nombres del juego en español':'Nombres del juego en inglés'} aria-pressed={lang===code} key={code} onClick={()=>setGameLanguage(code)}>{code.toUpperCase()}</button>)}</div>;
}
export function GameName({row,kind='item'}){
 const lang=useGameLanguage();
 return gameTerms.name(row,lang,kind);
}
