import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { ENV } from '../utils/env.js';
import '../styles/GachaPanel.scss';
import { FaKey } from 'react-icons/fa';

export default function GachaPanel() {
    const [keys, setKeys] = useState({ Key1: 0, Key2: 0, Key3: 0, Key4: 0 });
    
    const [spinning, setSpinning] = useState(false);
    const [spinItems, setSpinItems] = useState([]);
    const [translateX, setTranslateX] = useState(0);
    const [wonItem, setWonItem] = useState(null);
    const [showResult, setShowResult] = useState(false);
    const [rollId, setRollId] = useState(0);
    
    const isRollingRef = useRef(false);

    useEffect(() => {
        const fetchKeys = async () => {
            try {
                const token = localStorage.getItem('token');
                if (!token) return;

                const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/keys`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setKeys(res.data);
            } catch (error) {
                console.error("Error cargando llaves:", error);
            }
        };
        fetchKeys();
    }, []);

    const handleRoll = async (keyType) => {
        if (isRollingRef.current) return; 
        
        if (keys[`Key${keyType}`] <= 0) {
            alert("No tienes llaves de esta rareza. ¡Ve a la tienda!");
            return;
        }

        isRollingRef.current = true;
        setSpinning(true);
        setShowResult(false);
        setWonItem(null);
        setTranslateX(0); 
        setRollId(prev => prev + 1);

        try {
            const token = localStorage.getItem('token');
            
            const res = await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/roll`, 
                { keyType }, 
                { headers: { Authorization: `Bearer ${token}` } }
            );

            const realItem = res.data.item;
            const claimToken = res.data.claimToken;
            const rouletteItems = res.data.rouletteItems; 

            setSpinItems(rouletteItems);

            const winnerIndex = 45; // El backend pone el ganador en la posición 45

            // 🔥 DETECCIÓN DEL TAMAÑO DE PANTALLA PARA LA ANIMACIÓN
            const isMobile = window.innerWidth <= 768;
            const itemWidth = isMobile ? 120 : 170; // Ancho total (caja + márgenes)
            const containerWidth = isMobile ? (window.innerWidth * 0.95) : 1100;
            const centerOffset = containerWidth / 2; 
            
            // 🔥 SOLUCIÓN: Limitamos el offset para que la flecha siempre caiga dentro de la cajita
            const maxOffset = isMobile ? 25 : 40; 
            const randomOffset = (Math.random() * (maxOffset * 2)) - maxOffset; 
            
            const targetPosition = (winnerIndex * itemWidth) + (itemWidth / 2) - centerOffset + randomOffset;
            
            setTimeout(() => {
                setTranslateX(-targetPosition);
            }, 100);

            setTimeout(async() => {
                setSpinning(false);
                setWonItem(realItem);
                setShowResult(true);
                setKeys(prev => ({ ...prev, [`Key${keyType}`]: prev[`Key${keyType}`] - 1 }));
                isRollingRef.current = false;

                try {
                    await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/claim`, 
                        { claimToken }, 
                        { headers: { Authorization: `Bearer ${token}` } }
                    );
                } catch (error) {
                    console.error("Error al confirmar la recompensa:", error);
                }
            }, 5500);

        } catch (error) {
            alert(error.response?.data?.message || "Error al tirar");
            setSpinning(false);
            isRollingRef.current = false;
        }
    };

    const nombresGachas = {
        1: "Poke Ball",
        2: "Super Ball",
        3: "Ultra Ball",
        4: "Master Ball"
    };

    return (
        <div className="gacha-widget">
            <div className="gacha-header mb-4">
                <h3 className="gacha-title">🎰 GACHAPÓN</h3>
                <p className="gacha-subtitle">¡Prueba tu suerte!</p>
            </div>
            
            <div className="gacha-buttons">
                {[1, 2, 3, 4].map(keyNum => (
                    <button 
                        key={keyNum} 
                        className={`gacha-btn key-${keyNum}`}
                        onClick={() => handleRoll(keyNum)}
                        disabled={spinning}
                    >
                        <div className="btn-icon"><FaKey /></div>
                        <div className="btn-text">
                            <span>{nombresGachas[keyNum]}</span>
                            {keys[`Key${keyNum}`] > 0 ? (
                                <small>Tienes {keys[`Key${keyNum}`]} Llaves</small>
                            ) : (
                                <small style={{color: '#f56565'}}>Comprar Llave</small>
                            )}
                        </div>
                    </button>
                ))}
            </div>

            {(spinning || showResult) && (
                <div className="gacha-overlay">
                    
                    {spinning && (
                        <div className="roulette-container">
                            <div className="roulette-center-line"></div>
                            
                            <div 
                                key={rollId} 
                                className="roulette-track" 
                                style={{ transform: `translateX(${translateX}px)` }}
                            >
                                {spinItems.map((item, index) => (
                                    <div key={index} className={`roulette-item rareza-${item.rareza.replace(' ', '')}`}>
                                        <img 
                                            src={`/img/pokemon/${item.imagen}`} 
                                            alt={item.name} 
                                            onError={(e) => e.target.src='/img/icono.png'} 
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {showResult && wonItem && (
                        <div className="result-modal">
                            <h2>¡ENHORABUENA!</h2>
                            <p>Has ganado:</p>
                            <div className={`result-item-box rareza-${wonItem.rareza.replace(' ', '')}`}>
                                <img src={`/img/pokemon/${wonItem.imagen}`} alt={wonItem.name} onError={(e) => e.target.src='/img/icono.png'} />
                                <h3>{wonItem.name}</h3>
                                <span>{wonItem.rareza}</span>
                            </div>
                            <p className="result-note">El objeto será enviado a tu inventario.</p>
                            <button className="btn-claim-close" onClick={() => setShowResult(false)}>
                                ¡Genial!
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}