import React from 'react';
import { Mic, MicOff, Settings, Lightbulb } from 'lucide-react';

const ToolsModule = ({
    isMuted,
    showSettings,
    onToggleMute,
    onToggleSettings,
    onToggleKasa,
    showKasaWindow,
    aiConnectionStatus = 'disconnected',
    onMouseDown
}) => {
    // Cores indicadoras, agora mais focadas no tema escuro
    const statusColors = {
        connected: 'bg-green-600 shadow-[0_0_15px_rgba(22,163,74,0.6)]',
        connecting: 'bg-yellow-600 shadow-[0_0_15px_rgba(202,138,4,0.6)] animate-pulse',
        reconnecting: 'bg-orange-600 shadow-[0_0_15px_rgba(234,88,12,0.6)] animate-pulse',
        disconnected: 'bg-red-700 shadow-[0_0_15px_rgba(185,28,28,0.8)]'
    };

    return (
        <div
            id="tools"
            onMouseDown={onMouseDown}
            className="flex items-center justify-center px-8 py-3 transition-all duration-300 
                       backdrop-blur-2xl bg-black/60 border border-red-900/20 shadow-[0_10px_40px_rgba(0,0,0,0.8)] rounded-full pointer-events-auto cursor-pointer"
        >
            <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-5 pointer-events-none mix-blend-overlay rounded-full"></div>

            <div className="flex items-center gap-8 relative z-10">
                {/* O "Olho" de Status */}
                <div className="flex items-center justify-center p-1 rounded-full border border-white/5 bg-black/50">
                    <div 
                        className={`w-2.5 h-2.5 rounded-full transition-all duration-500 ${statusColors[aiConnectionStatus]}`}
                        title={`Status: ${aiConnectionStatus}`}
                    ></div>
                </div>

                <div className="w-px h-6 bg-red-900/30"></div>

                <button
                    onClick={onToggleMute}
                    className={`group p-3 rounded-full transition-all duration-300 ${isMuted
                            ? 'bg-red-950/40 text-red-500 border border-red-900/50 hover:bg-red-900/60 shadow-[0_0_20px_rgba(153,27,27,0.3)]'
                            : 'bg-white/5 text-gray-400 border border-white/5 hover:text-white hover:border-white/20'
                        } `}
                >
                    {isMuted ? <MicOff size={20} className="group-hover:scale-110 transition-transform" /> : <Mic size={20} className="group-hover:scale-110 transition-transform" />}
                </button>

                <button
                    onClick={onToggleSettings}
                    className={`group p-3 rounded-full transition-all duration-300 ${showSettings 
                            ? 'bg-red-950/40 text-red-500 border border-red-900/50 shadow-[0_0_20px_rgba(153,27,27,0.3)]' 
                            : 'bg-white/5 text-gray-400 border border-white/5 hover:text-white hover:border-white/20'
                        } `}
                >
                    <Settings size={20} className={`group-hover:rotate-90 transition-transform duration-500 ${showSettings ? 'rotate-90' : ''}`} />
                </button>

                <button
                    onClick={onToggleKasa}
                    className={`group p-3 rounded-full transition-all duration-300 ${showKasaWindow
                            ? 'bg-yellow-900/30 text-yellow-500 border border-yellow-700/50 shadow-[0_0_20px_rgba(161,98,7,0.3)]'
                            : 'bg-white/5 text-gray-400 border border-white/5 hover:text-white hover:border-white/20'
                        } `}
                >
                    <Lightbulb size={20} className="group-hover:scale-110 transition-transform" />
                </button>
            </div>
        </div>
    );
};

export default ToolsModule;