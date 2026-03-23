import React, { useRef, useEffect } from 'react';

const Visualizer = ({ isListening, intensity = 0 }) => {
    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const rotationRef = useRef([0, 0, 0, 0, 0]);
    const particles = useRef(Array.from({ length: 50 }, () => ({
        x: Math.random(),
        y: Math.random(),
        s: Math.random() * 2,
        v: Math.random() * 0.5 + 0.1
    })));

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        let animationId;

        const handleResize = () => {
            if (canvas) {
                const dpr = window.devicePixelRatio || 1;
                const displayW = window.innerWidth;
                const displayH = window.innerHeight;

                // Tamanho CSS visual (o que o olho vê)
                canvas.style.width = displayW + 'px';
                canvas.style.height = displayH + 'px';

                // Tamanho real de pixels internos (multiplicado pelo DPR)
                canvas.width = displayW * dpr;
                canvas.height = displayH * dpr;

                // Escala o ctx para que as coordenadas continuem em "pixels CSS"
                ctx.scale(dpr, dpr);
            }
        };

        window.addEventListener('resize', handleResize);
        handleResize();

        const render = () => {
            const dpr = window.devicePixelRatio || 1;

            // Sempre use as dimensões CSS (visuais), não as internas do canvas
            const w = canvas.width / dpr;
            const h = canvas.height / dpr;

            // CENTRO REAL
            const cx = w / 2;
            const cy = h / 2;

            const safeInt = intensity || 0;

            // isListening=true  → vermelho (microfone ativo)
            // isListening=false → ciano/azul (em repouso)
            const mainColor = isListening ? '255, 30, 80' : '0, 255, 240';
            const glowColor  = isListening ? '#ff1e50'    : '#00fff0';

            // 1. FUNDO
            const bgGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.6);
            bgGrad.addColorStop(0, `rgba(${isListening ? '40, 0, 10' : '0, 20, 30'}, 1)`);
            bgGrad.addColorStop(1, '#000000');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, w, h);

            // 2. PARTÍCULAS
            ctx.fillStyle = `rgba(${mainColor}, 0.3)`;
            particles.current.forEach(p => {
                p.y -= p.v * 0.005;
                if (p.y < 0) p.y = 1;
                ctx.fillRect(p.x * w, p.y * h, p.s, p.s);
            });

            // 3. NÚCLEO CENTRAL
            const baseRadius = Math.min(w, h) * 0.15;
            const pulse = baseRadius + (safeInt * 60);

            ctx.shadowBlur = 30 + (safeInt * 40);
            ctx.shadowColor = glowColor;

            ctx.beginPath();
            ctx.arc(cx, cy, pulse * 0.8, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${mainColor}, 0.8)`;
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx, cy, pulse * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${mainColor}, ${0.1 + safeInt * 0.5})`;
            ctx.fill();

            // 4. ANÉIS ORBITAIS
            ctx.shadowBlur = 0;
            rotationRef.current.forEach((rot, i) => {
                const radius = baseRadius + 40 + (i * 25);
                const speed  = (0.005 * (i + 1)) * (isListening ? 2.5 : 1);
                rotationRef.current[i] += (i % 2 === 0 ? speed : -speed);

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rotationRef.current[i]);

                ctx.beginPath();
                ctx.lineWidth   = i === 2 ? 4 : 1;
                ctx.strokeStyle = `rgba(${mainColor}, ${0.2 + i * 0.1})`;

                if (i % 2 === 0) {
                    ctx.setLineDash([20, 100, 40, 10]);
                    ctx.arc(0, 0, radius, 0, Math.PI * 2);
                } else {
                    ctx.arc(0, 0, radius, 0, Math.PI * 0.6);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(0, 0, radius, Math.PI, Math.PI * 1.4);
                }
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            });

            // 5. EQUALIZADOR RADIAL
            const bars = 90;
            for (let i = 0; i < bars; i++) {
                const angle     = (i * Math.PI * 2) / bars;
                const bH        = 5 + (safeInt * 120 * Math.random());
                const startDist = baseRadius + 150;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(angle) * startDist,        cy + Math.sin(angle) * startDist);
                ctx.lineTo(cx + Math.cos(angle) * (startDist + bH), cy + Math.sin(angle) * (startDist + bH));
                ctx.strokeStyle = `rgba(${mainColor}, ${0.3 + safeInt})`;
                ctx.lineWidth   = 2;
                ctx.stroke();
            }

            // 6. HUD
            ctx.shadowBlur = 0;
            ctx.font       = '10px monospace';
            ctx.fillStyle  = glowColor;
            ctx.textAlign  = 'left';
            ctx.fillText('> NEURAL_LINK: ACTIVE', 40, 50);
            ctx.textAlign  = 'right';
            ctx.fillText('LOCATION: APARECIDA_GO_BR', w - 40, h - 50);

            // 7. NOME
            ctx.font        = `bold ${Math.min(w, h) * 0.04}px Orbitron, sans-serif`;
            ctx.textAlign   = 'center';
            ctx.letterSpacing = '12px';
            ctx.fillStyle   = '#fff';
            ctx.shadowBlur  = 15;
            ctx.shadowColor = glowColor;
            ctx.fillText('LUNA', cx, cy + 10);

            animationId = requestAnimationFrame(render);
        };

        render();
        return () => {
            cancelAnimationFrame(animationId);
            window.removeEventListener('resize', handleResize);
        };
    }, [isListening, intensity]);

    return (
        <div
            ref={containerRef}
            style={{
                position: 'fixed',
                top: 0, left: 0,
                width: '100vw', height: '100vh',
                backgroundColor: 'black',
                margin: 0, padding: 0,
                overflow: 'hidden',
                zIndex: -1
            }}
        >
            <canvas
                ref={canvasRef}
                style={{
                    display: 'block',
                    filter: 'contrast(1.2) brightness(1.1)'
                }}
            />
            {/* Scanlines */}
            <div style={{
                position: 'absolute', inset: 0,
                pointerEvents: 'none',
                opacity: 0.2,
                background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,255,240,0.1) 3px)'
            }} />
        </div>
    );
};

export default Visualizer;