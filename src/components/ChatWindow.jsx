import React from 'react';

const ChatWindow = ({ messages, position, onMouseDown, systemStatus }) => (
    <div 
        className="absolute w-80 bg-black/80 backdrop-blur-md border border-white/10 rounded-xl overflow-hidden shadow-2xl flex flex-col"
        style={{ left: position.x, top: position.y, transform: 'translate(-50%, -50%)', height: '400px' }}
    >
        <div onMouseDown={onMouseDown} className="bg-white/5 p-3 cursor-move flex items-center justify-between border-b border-white/10">
            <span className="text-sm font-semibold text-cyan-400">LUNA Chat</span>
            <span className="text-xs text-gray-500">{systemStatus}</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map(m => (
                <div key={m.id} className={`flex flex-col ${m.sender === 'User' ? 'items-end' : 'items-start'}`}>
                    <span className="text-xs text-gray-500 mb-1">{m.sender}</span>
                    <div className={`px-3 py-2 rounded-lg max-w-[85%] text-sm ${m.sender === 'User' ? 'bg-cyan-600/30 text-cyan-100 border border-cyan-500/30' : m.sender === 'System' ? 'bg-gray-800/50 text-gray-400 border border-gray-700/50' : 'bg-white/10 text-white border border-white/20'}`}>
                        {m.text}
                    </div>
                </div>
            ))}
        </div>
    </div>
);

export default ChatWindow;