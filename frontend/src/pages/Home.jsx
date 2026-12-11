import React, { useState, useEffect } from 'react';
import axios from 'axios';
import '../styles/Home.scss';
import { ENV } from '../utils/env.js';
import { FaCheck, FaGift, FaLock } from 'react-icons/fa';
import GachaPanel from '../components/GachaPanel';

function Home() {
  const [currentStreak, setCurrentStreak] = useState(0);
  const [claimedRewards, setClaimedRewards] = useState([]);
  const [rewardsConfig, setRewardsConfig] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // 1. CARGAR DATOS (Con Token JWT)
  useEffect(() => {
    const fetchStreakData = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return; 

        const response = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/streak`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        setCurrentStreak(response.data.currentStreak);
        setClaimedRewards(response.data.claimedRewards);
        setRewardsConfig(response.data.rewardsConfig);
      } catch (error) {
        console.error("Error cargando racha:", error);
        if(error.response?.status === 401) {
            localStorage.removeItem('token');
            window.location.href = '/login';
        }
      } finally {
        setIsLoading(false);
      }
    };
    fetchStreakData();
  }, []);

  // Lógica de semanas
  const currentWeek = Math.ceil(Math.max(1, currentStreak) / 7);
  const startDayOfWeek = (currentWeek - 1) * 7 + 1;
  const visibleDays = Array.from({ length: 7 }, (_, i) => startDayOfWeek + i);

  // 2. FUNCIÓN PARA RECLAMAR
  const handleClaim = async (dayToClaim) => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/streak/claim`, 
        { dayToClaim },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      setClaimedRewards(response.data.claimedRewards);
    } catch (error) {
      alert(error.response?.data?.message || "Error al reclamar");
    }
  };

  const modsList = [
    { name: "AddonsLib -", url: "https://www.curseforge.com/minecraft/mc-mods/addonslib" },
    { name: "Advancement Plaques", url: "https://www.curseforge.com/minecraft/mc-mods/advancement-plaques" },
    { name: "AppleSkin", url: "https://www.curseforge.com/minecraft/mc-mods/apple-skin" },
    { name: "Architectury API", url: "https://www.curseforge.com/minecraft/mc-mods/architectury-api" },
    { name: "Pixelmon Reforged", url: "https://pixelmonmod.com/wiki/Main_Page" },
    { name: "Biomes O' Plenty", url: "https://www.curseforge.com/minecraft/mc-mods/biomes-o-plenty" },
    { name: "JEI", url: "https://www.curseforge.com/minecraft/mc-mods/jei" },
    { name: "OptiFine", url: "https://optifine.net/downloads" },
    { name: "Xaero's Minimap", url: "https://www.curseforge.com/minecraft/mc-mods/xaeros-minimap" },
    { name: "Xaero's World Map", url: "https://www.curseforge.com/minecraft/mc-mods/xaeros-world-map" },
    { name: "Iron Chests", url: "https://www.curseforge.com/minecraft/mc-mods/iron-chests" },
    { name: "Simple Voice Chat", url: "https://www.curseforge.com/minecraft/mc-mods/simple-voice-chat" },
    { name: "Decimal Coins", url: "https://www.curseforge.com/minecraft/mc-mods/decimal-coins" },
    { name: "Diagonal Fences", url: "https://www.curseforge.com/minecraft/mc-mods/diagonal-fences" },
    { name: "Decorative Blocks", url: "https://www.curseforge.com/minecraft/mc-mods/decorative-blocks" },
    { name: "Extra Utilities Reborn", url: "https://www.curseforge.com/minecraft/mc-mods/extra-utilities-reborn" }
  ];

  const rulesList = [
    ".",
    ".",
  ];

  // Añadimos la lista de normas semanales para que tenga la misma estructura
  const weeklyRulesList = [
    "Próximamente se añadirán las normas semanales.",
  ];

  if (isLoading) return <div className="text-white text-center mt-5">Cargando datos...</div>;

  return (
    <div className="home-ct d-flex flex-column align-content-center align-items-center mt-4" >
      <div className='home-menu p-4 col-10 '>
        
        {/* FILA 1 */}
        <div className="menu-row one p-4">
          <p className='m-0'>
            Hola entrenadores, soy <strong className='arceus'>Arceus</strong>, el creador de todo, algunos ya sabreis quien soy pero los nuevos quizas no, han pasado muchas cosas asi que os haré un brebe resumen.
            <br />
            <br />
            Todo empezó cuando creé el multiverso. En el centro de este, en la oscuridad profunda, la maldad de todos los universos engendró un huevo de tonos muy oscuros que no reflejaba ni una pizca de luz. Ciertos hijos míos se rebelaron y me vi obligado a invocar a 12 personas para que pudieran prevenir el nacimiento de ese ser. Pero uno de mis hijos que se rebelaron fue a esa dimensión a entorpecer la misión que les encomendé a los Entrenadores: <strong className='darkrai'>Darkrai</strong>, aquel al que le encargué la dimensión de las Pesadillas, ganó y con ello sumergió a los 12 Entrenadores en numerosas pesadillas. Con mi poder solo pude despertar a unos pocos e invocar a otros. Para ayudaros en esta misión, os pude enviar a mi hija <strong className='cresselia'>Cresselia</strong>.
            <br />
            <br />
            Por ahora, trabajad en equipo. Despertad y pelead entre vosotros para pulir vuestras estrategias y fortalecer los lazos con vuestros compañeros.
          </p>
        </div>

        {/* FILA 2 */}
        <div className='row'>
          
          <div className='col-12 col-md-9 mb-3 mb-md-0'>
            <div className='menu-row p-4 h-100 streak-container'>
              
              {/* CABECERA DE LA RACHA */}
              <div className="streak-header mb-4">
                <h3 className="m-0">🔥INICIO DE SESIÓN DIARIO</h3>
                <p className="m-0">¡Entra cada día para reclamar recompensas épicas!</p>
              </div>

              {/* BLOQUES DE DÍAS */}
              <div className="streak-list">
                {visibleDays.map((day) => {
                  const isClaimed = claimedRewards.includes(day);
                  const isUnlocked = day <= currentStreak;
                  let status = 'locked';
                  if (isClaimed) status = 'completed';
                  else if (isUnlocked) status = 'today';

                  const dayReward = rewardsConfig.find(r => r.day === day);

                  return (
                    <div key={day} className={`streak-row ${status}`}>
                      <div className="day-number">{day}</div>
                      <div className="day-info">
                        <h4>DÍA {day}</h4>
                        <p>
                          {isClaimed 
                            ? 'Recompensa ya reclamada'
                            : (isUnlocked
                              ? (dayReward ? dayReward.reward_text : 'Recompensas sorpresa')
                              : 'Recompensa Sorpresa 🔒')}
                        </p>
                      </div>

                      <div className="day-action">
                        {isClaimed && <span className="btn-claimed"><FaCheck /> CANJEADO</span>}
                        {!isClaimed && isUnlocked && (
                          <button className="btn-claim" onClick={() => handleClaim(day)}>
                            <FaGift /> CANJEAR
                          </button>
                        )}
                        {!isUnlocked && <span className="btn-locked"><FaLock /> BLOQUEADO</span>}
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          </div>

          <div className='col-12 col-md-3'>
            <div className='menu-row right p-4 h-100'>
              <GachaPanel />
            </div>
          </div>
        </div>

        {/* FILA 3 */}
        <div className="row mt-4">
          
          {/* MODS */}
          <div className='col-12 col-md-4 mb-3 mb-md-0'>
            <div className='menu-row three p-4 h-100'>
              <h3 className="m-0">📋 LISTADO DE MODS</h3>
              
              <div className="mods-list-container">
                {modsList.map((mod, index) => (
                  <a 
                    key={index} 
                    href={mod.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="mod-link"
                  >
                    {mod.name}
                  </a>
                ))}
              </div>

              <div className="mods-footer mt-3">
                <p className=" small">
                  * Tambien puedes descargar el .zip -{'>'} 
                  <a 
                    href="/download/Mods_Pixelmon_Chronicles.zip" 
                    download="Mods_Pixelmon_Chronicles.zip" 
                    className="download-link"
                  >
                    Download
                  </a>
                </p>
              </div>
            </div>
          </div>

          {/* NORMAS */}
          <div className='col-12 col-md-4 mb-3 mb-md-0'>
            <div className='menu-row three p-4 h-100'>
              <h3 className="m-0">📜 NORMAS</h3>
              
              <div className="mods-list-container">
                {rulesList.map((rule, index) => (
                  <div key={index} className="rule-item">
                    {rule}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* NORMAS SEMANALES */}
          <div className='col-12 col-md-4 mb-3 mb-md-0'>
            <div className='menu-row three p-4 h-100'>
              <h3 className="m-0">📜 NORMAS SEMANALES</h3>
              
              <div className="mods-list-container">
                {weeklyRulesList.map((rule, index) => (
                  <div key={index} className="rule-item">
                    {rule}
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

export default Home;