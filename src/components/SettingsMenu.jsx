import React from 'react';
import { X } from 'lucide-react';

const SettingsMenu = ({ settings, onSave, onClose, position, onMouseDown }) => (
    <div 
        className="absolute w-64 bg-black/80 backdrop-blur-md border border-cyan-900 rounded-xl overflow-hidden shadow-2xl"
        style={{ left: position.x, top: position.y, transform: 'translate(-50%, -50%)' }}
    >
        <div onMouseDown={onMouseDown} className="bg-cyan-900/30 p-3 cursor-move flex items-center justify-between border-b border-cyan-900/50">
            <span className="text-sm font-semibold text-cyan-400">Configurações</span>
            <button onClick={onClose} className="text-gray-400 hover:text-white"><X size={16} /></button>
        </div>
        <div className="p-4 flex flex-col items-center justify-center text-gray-400 text-sm h-32 text-center">
            Opções do sistema encontram-se aqui.
        </div>
    </div>
);

export default SettingsMenu;