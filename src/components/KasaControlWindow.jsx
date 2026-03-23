import React from 'react';
import { X } from 'lucide-react';

const KasaControlWindow = ({ devices, onControl, onRefresh, onClose, position, onMouseDown }) => (
    <div 
        className="absolute w-72 bg-black/80 backdrop-blur-md border border-yellow-900/50 rounded-xl overflow-hidden shadow-2xl"
        style={{ left: position.x, top: position.y, transform: 'translate(-50%, -50%)' }}
    >
        <div onMouseDown={onMouseDown} className="bg-yellow-900/20 p-3 cursor-move flex items-center justify-between border-b border-yellow-900/30">
            <span className="text-sm font-semibold text-yellow-400">Dispositivos Kasa</span>
            <button onClick={onClose} className="text-gray-400 hover:text-white"><X size={16} /></button>
        </div>
        <div className="p-4 flex flex-col space-y-3 max-h-64 overflow-y-auto">
            {devices.length === 0 ? (
                <span className="text-sm text-gray-500 text-center py-4">Nenhum dispositivo encontrado.</span>
            ) : (
                devices.map(dev => (
                    <div key={dev.ip} className="flex items-center justify-between bg-white/5 p-2 rounded border border-white/5">
                        <span className="text-sm text-gray-300 truncate w-32">{dev.alias}</span>
                        <button 
                            onClick={() => onControl(dev.ip, dev.is_on ? 'off' : 'on')}
                            className={`px-3 py-1 text-xs rounded transition-all ${dev.is_on ? 'bg-yellow-500 text-black shadow-[0_0_10px_rgba(234,179,8,0.4)]' : 'bg-gray-800 text-gray-400'}`}
                        >
                            {dev.is_on ? 'ON' : 'OFF'}
                        </button>
                    </div>
                ))
            )}
        </div>
    </div>
);

export default KasaControlWindow;