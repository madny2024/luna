import React, { useEffect, useState, useRef } from 'react';
import io from 'socket.io-client';

import Visualizer from './components/Visualizer';
import TopAudioBar from './components/TopAudioBar';
import ChatModule from './components/ChatModule';
import ToolsModule from './components/ToolsModule';
import { Mic, MicOff, Settings, X, Minus, Clock, Cpu } from 'lucide-react';
import ConfirmationPopup from './components/ConfirmationPopup';
import KasaWindow from './components/KasaWindow';
import SettingsWindow from './components/SettingsWindow';

const socket = io('http://localhost:8000');
const { ipcRenderer } = window.require('electron');

function App() {
    const [aiConnectionStatus, setAiConnectionStatus] = useState('disconnected');
    const [status, setStatus] = useState('Disconnected');
    const [socketConnected, setSocketConnected] = useState(socket.connected); 

    const [isMuted, setIsMuted] = useState(false); 
    const [messages, setMessages] = useState([]);
    const [inputValue, setInputValue] = useState('');
    const [confirmationRequest, setConfirmationRequest] = useState(null); 
    const [kasaDevices, setKasaDevices] = useState([]);
    const [showKasaWindow, setShowKasaWindow] = useState(false);
    const [currentTime, setCurrentTime] = useState(new Date()); 

    const [aiAudioData, setAiAudioData] = useState(new Array(64).fill(0));
    const [micAudioData, setMicAudioData] = useState(new Array(32).fill(0));

    const [micDevices, setMicDevices] = useState([]);
    const [speakerDevices, setSpeakerDevices] = useState([]);

    const [selectedMicId, setSelectedMicId] = useState(() => localStorage.getItem('selectedMicId') || '');
    const [selectedSpeakerId, setSelectedSpeakerId] = useState(() => localStorage.getItem('selectedSpeakerId') || '');
    const [showSettings, setShowSettings] = useState(false);
    const [currentProject, setCurrentProject] = useState('NEXUS');

    const [isModularMode, setIsModularMode] = useState(false);
    const [elementPositions, setElementPositions] = useState({
        visualizer: { x: window.innerWidth / 2, y: window.innerHeight / 2 - 100 },
        chat: { x: window.innerWidth / 2, y: window.innerHeight / 2 + 180 },
        kasa: { x: window.innerWidth / 2 + 380, y: window.innerHeight / 2 },
        tools: { x: window.innerWidth / 2, y: window.innerHeight - 80 } 
    });

    const [elementSizes, setElementSizes] = useState({
        visualizer: { w: 600, h: 400 },
        chat: { w: 650, h: 280 },
        tools: { w: 500, h: 80 }, 
        kasa: { w: 320, h: 400 } 
    });
    
    const [activeDragElement, setActiveDragElement] = useState(null);
    const [zIndexOrder, setZIndexOrder] = useState(['visualizer', 'chat', 'tools', 'kasa']);

    const audioContextRef = useRef(null);
    const analyserRef = useRef(null);
    const sourceRef = useRef(null);
    const animationFrameRef = useRef(null);

    const isModularModeRef = useRef(false);
    const elementPositionsRef = useRef(elementPositions);
    const activeDragElementRef = useRef(null);
    const dragOffsetRef = useRef({ x: 0, y: 0 });
    const isDraggingRef = useRef(false);

    useEffect(() => {
        isModularModeRef.current = isModularMode;
        elementPositionsRef.current = elementPositions;
    }, [isModularMode, elementPositions]);

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const getZIndex = (id) => 30 + (zIndexOrder.indexOf(id) >= 0 ? zIndexOrder.indexOf(id) : 0);
    const bringToFront = (id) => setZIndexOrder(prev => [...prev.filter(el => el !== id), id]);

    const hasAutoConnectedRef = useRef(false);

    useEffect(() => {
        if (socketConnected && micDevices.length > 0 && !hasAutoConnectedRef.current) {
            hasAutoConnectedRef.current = true;
            socket.emit('discover_kasa');
            setTimeout(() => {
                const index = micDevices.findIndex(d => d.deviceId === selectedMicId);
                const queryDevice = micDevices.find(d => d.deviceId === selectedMicId);
                setStatus('Connecting...');
                socket.emit('start_audio', {
                    device_index: index >= 0 ? index : null,
                    device_name: queryDevice ? queryDevice.label : null,
                    muted: isMuted
                });
            }, 500);
        }
    }, [socketConnected, micDevices, selectedMicId]);

    useEffect(() => {
        socket.on('connect', () => { setStatus('Connected'); setSocketConnected(true); socket.emit('get_settings'); });
        socket.on('ai_connection_status', (data) => setAiConnectionStatus(data.status));
        socket.on('disconnect', () => { setStatus('Disconnected'); setSocketConnected(false); setAiConnectionStatus('disconnected'); });
        socket.on('status', (data) => {
            addMessage('SYSTEM', data.msg);
            if (data.msg === 'LUNA Started') setStatus('Core Online');
            else if (data.msg === 'LUNA Stopped') setStatus('Standby');
        });
        socket.on('audio_data', (data) => setAiAudioData(data.data));
        socket.on('error', (data) => addMessage('ERROR', data.msg));
        socket.on('transcription', (data) => {
            const senderName = data.sender === 'ADA' ? 'LUNA' : data.sender;
            setMessages(prev => {
                const lastMsg = prev[prev.length - 1];
                if (lastMsg && lastMsg.sender === senderName) {
                    return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + data.text }];
                }
                return [...prev, { sender: senderName, text: data.text, time: new Date().toLocaleTimeString() }];
            });
        });
        socket.on('tool_confirmation_request', setConfirmationRequest);
        socket.on('kasa_devices', setKasaDevices);
        socket.on('kasa_update', (data) => {
            setKasaDevices(prev => prev.map(d => d.ip === data.ip ? { ...d, is_on: data.is_on ?? d.is_on, brightness: data.brightness ?? d.brightness } : d));
        });
        socket.on('project_update', (data) => { setCurrentProject(data.project); });

        navigator.mediaDevices.enumerateDevices().then(devs => {
            const audioInputs = devs.filter(d => d.kind === 'audioinput');
            const audioOutputs = devs.filter(d => d.kind === 'audiooutput');
            setMicDevices(audioInputs);
            setSpeakerDevices(audioOutputs);
            
            const savedMicId = localStorage.getItem('selectedMicId');
            if (savedMicId && audioInputs.some(d => d.deviceId === savedMicId)) setSelectedMicId(savedMicId);
            else if (audioInputs.length > 0) setSelectedMicId(audioInputs[0].deviceId);

            const savedSpeakerId = localStorage.getItem('selectedSpeakerId');
            if (savedSpeakerId && audioOutputs.some(d => d.deviceId === savedSpeakerId)) setSelectedSpeakerId(savedSpeakerId);
            else if (audioOutputs.length > 0) setSelectedSpeakerId(audioOutputs[0].deviceId);
        });

        return () => {
            ['connect', 'disconnect', 'status', 'ai_connection_status', 'audio_data', 'transcription', 'tool_confirmation_request', 'kasa_devices', 'project_update', 'kasa_update', 'error'].forEach(evt => socket.off(evt));
            stopMicVisualizer();
        };
    }, []);

    useEffect(() => { if (selectedMicId) localStorage.setItem('selectedMicId', selectedMicId); }, [selectedMicId]);
    useEffect(() => { if (selectedSpeakerId) localStorage.setItem('selectedSpeakerId', selectedSpeakerId); }, [selectedSpeakerId]);
    useEffect(() => { if (selectedMicId) startMicVisualizer(selectedMicId); }, [selectedMicId]);

    const startMicVisualizer = async (deviceId) => {
        stopMicVisualizer();
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: deviceId } } });
            audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
            analyserRef.current = audioContextRef.current.createAnalyser();
            analyserRef.current.fftSize = 64;
            sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
            sourceRef.current.connect(analyserRef.current);

            const updateMicData = () => {
                if (!analyserRef.current) return;
                const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
                analyserRef.current.getByteFrequencyData(dataArray);
                setMicAudioData(Array.from(dataArray));
                animationFrameRef.current = requestAnimationFrame(updateMicData);
            };
            updateMicData();
        } catch (err) { console.error("Error mic:", err); }
    };

    const stopMicVisualizer = () => {
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        if (sourceRef.current) sourceRef.current.disconnect();
        if (audioContextRef.current) audioContextRef.current.close();
    };

    const addMessage = (sender, text) => setMessages(prev => [...prev, { sender, text, time: new Date().toLocaleTimeString() }]);

    const toggleMute = () => {
        if (isMuted) { socket.emit('resume_audio'); setIsMuted(false); } 
        else { socket.emit('pause_audio'); setIsMuted(true); }
    };

    const handleSend = (e) => {
        if (e.key === 'Enter' && inputValue.trim()) {
            socket.emit('user_input', { text: inputValue });
            addMessage('Chef', inputValue);
            setInputValue('');
        }
    };

    const handleMinimize = () => ipcRenderer.send('window-minimize');
    const handleMaximize = () => ipcRenderer.send('window-maximize');
    const handleCloseRequest = () => {
        const closeWindow = () => ipcRenderer.send('window-close');
        if (socket.connected) { socket.emit('shutdown', {}, () => closeWindow()); setTimeout(closeWindow, 500); } 
        else closeWindow();
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const textContent = event.target.result;
            if (typeof textContent === 'string' && textContent.length > 0) {
                socket.emit('upload_memory', { memory: textContent });
                addMessage('System', 'Uploading memory block...');
            }
        };
        reader.readAsText(file);
    };

    const handleConfirmTool = () => { if (confirmationRequest) { socket.emit('confirm_tool', { id: confirmationRequest.id, confirmed: true }); setConfirmationRequest(null); } };
    const handleDenyTool = () => { if (confirmationRequest) { socket.emit('confirm_tool', { id: confirmationRequest.id, confirmed: false }); setConfirmationRequest(null); } };

    const handleMouseDown = (e, id) => {
        if (['visualizer', 'chat', 'tools'].includes(id) && !isModularMode) return;
        bringToFront(id);
        const tagName = e.target.tagName.toLowerCase();
        if (['input', 'button', 'textarea', 'canvas'].includes(tagName) || e.target.closest('button')) return;
        if (!e.target.closest('[data-drag-handle]') && !isModularModeRef.current) return;
        
        const elPos = elementPositions[id];
        if (!elPos) return;
        dragOffsetRef.current = { x: e.clientX - elPos.x, y: e.clientY - elPos.y };
        setActiveDragElement(id);
        activeDragElementRef.current = id;
        isDraggingRef.current = true;
        window.addEventListener('mousemove', handleMouseDrag);
        window.addEventListener('mouseup', handleMouseUp);
    };

    const handleMouseDrag = (e) => {
        if (!isDraggingRef.current || !activeDragElementRef.current) return;
        const id = activeDragElementRef.current;
        setElementPositions(prev => {
            const size = elementSizes[id] || { w: 100, h: 100 };
            return {
                ...prev,
                [id]: {
                    x: Math.max(size.w / 2, Math.min(window.innerWidth - size.w / 2, e.clientX - dragOffsetRef.current.x)),
                    y: Math.max(size.h / 2, Math.min(window.innerHeight - size.h / 2, e.clientY - dragOffsetRef.current.y))
                }
            };
        });
    };

    const handleMouseUp = () => {
        isDraggingRef.current = false;
        setActiveDragElement(null);
        activeDragElementRef.current = null;
        window.removeEventListener('mousemove', handleMouseDrag);
        window.removeEventListener('mouseup', handleMouseUp);
    };

    const audioAmp = aiAudioData.reduce((a, b) => a + b, 0) / aiAudioData.length / 255;

    return (
        <div className="h-screen w-screen bg-[#020202] text-gray-300 font-mono overflow-hidden flex flex-col relative selection:bg-red-900 selection:text-white">
            
            {/* O Abismo de Fundo */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_#0a0000_0%,_#000000_100%)] z-0 pointer-events-none"></div>
            
            {/* Efeito CRT (Scanlines) - Dá o aspeto "Macabro e Tecnológico" */}
            <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_4px,3px_100%] pointer-events-none z-50 mix-blend-overlay opacity-30"></div>
            <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.03] z-0 pointer-events-none mix-blend-screen"></div>

            {/* Barra de Topo Elegante & Furtiva */}
            <div className="z-50 flex items-center justify-between p-3 border-b border-red-900/10 bg-black/40 backdrop-blur-2xl select-none sticky top-0" style={{ WebkitAppRegion: 'drag' }}>
                <div className="flex items-center gap-5 pl-4">
                    <h1 className="text-2xl font-black tracking-[0.4em] text-red-700 drop-shadow-[0_0_20px_rgba(220,38,38,0.6)]">
                        LUNA
                    </h1>
                    <div className="flex items-center gap-2">
                        <Cpu size={14} className="text-red-900" />
                        <span className="text-[10px] uppercase tracking-widest text-red-900 font-bold">
                            {status}
                        </span>
                    </div>
                </div>

                <div className="flex-1 flex justify-center mx-4 opacity-30 mix-blend-screen">
                    <TopAudioBar audioData={micAudioData} />
                </div>

                <div className="flex items-center gap-4 pr-4" style={{ WebkitAppRegion: 'no-drag' }}>
                    <div className="flex items-center gap-2 text-[11px] text-red-500/40 font-mono">
                        <Clock size={12} />
                        <span>{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="h-4 w-px bg-red-900/30 mx-2"></div>
                    <button onClick={handleMinimize} className="p-1 hover:text-red-400 text-red-900/50 transition-colors"><Minus size={16} /></button>
                    <button onClick={handleMaximize} className="p-1 hover:text-red-400 text-red-900/50 transition-colors"><div className="w-[12px] h-[12px] border border-current rounded-[1px]" /></button>
                    <button onClick={handleCloseRequest} className="p-1 hover:text-red-500 text-red-900/50 transition-all"><X size={16} /></button>
                </div>
            </div>

            <div className="flex-1 relative z-10">
                {/* O Núcleo Orgânico (Visualizer) */}
                <div
                    id="visualizer"
                    className="absolute flex items-center justify-center pointer-events-none"
                    style={{
                        left: elementPositions.visualizer.x,
                        top: elementPositions.visualizer.y,
                        transform: 'translate(-50%, -50%)',
                        width: elementSizes.visualizer.w,
                        height: elementSizes.visualizer.h
                    }}
                >
                    <Visualizer
                        audioData={aiAudioData}
                        isListening={!isMuted}
                        intensity={audioAmp}
                        width={elementSizes.visualizer.w}
                        height={elementSizes.visualizer.h}
                    />
                </div>

                {showSettings && (
                    <SettingsWindow socket={socket} micDevices={micDevices} speakerDevices={speakerDevices} selectedMicId={selectedMicId} setSelectedMicId={setSelectedMicId} selectedSpeakerId={selectedSpeakerId} setSelectedSpeakerId={setSelectedSpeakerId} handleFileUpload={handleFileUpload} onClose={() => setShowSettings(false)} />
                )}

                {/* Chat Redesenhado Minimalista */}
                <div 
                    id="chat"
                    className="absolute pointer-events-auto transition-transform"
                    style={{
                        left: elementPositions.chat.x,
                        top: elementPositions.chat.y,
                        transform: 'translate(-50%, -50%)',
                        width: elementSizes.chat.w,
                        height: elementSizes.chat.h
                    }}
                >
                    <ChatModule
                        messages={messages}
                        inputValue={inputValue}
                        setInputValue={setInputValue}
                        handleSend={handleSend}
                        isModularMode={false}
                        activeDragElement={activeDragElement}
                        position={{x: elementSizes.chat.w/2, y: elementSizes.chat.h/2}} 
                        width={elementSizes.chat.w}
                        height={elementSizes.chat.h}
                        onMouseDown={(e) => handleMouseDown(e, 'chat')}
                    />
                </div>

                <div className="z-20 absolute bottom-10 left-1/2 -translate-x-1/2 pointer-events-none">
                    <ToolsModule
                        isMuted={isMuted}
                        showSettings={showSettings}
                        onToggleMute={toggleMute}
                        onToggleSettings={() => setShowSettings(!showSettings)}
                        onToggleKasa={() => { setShowKasaWindow(!showKasaWindow); if (!showKasaWindow) socket.emit('discover_kasa'); }}
                        showKasaWindow={showKasaWindow}
                        aiConnectionStatus={aiConnectionStatus} 
                        activeDragElement={activeDragElement}
                        position={{x: 0, y: 0}}
                        onMouseDown={(e) => handleMouseDown(e, 'tools')}
                    />
                </div>

                {showKasaWindow && (
                    <KasaWindow socket={socket} position={elementPositions.kasa} activeDragElement={activeDragElement} setActiveDragElement={setActiveDragElement} devices={kasaDevices} onClose={() => setShowKasaWindow(false)} onMouseDown={(e) => handleMouseDown(e, 'kasa')} zIndex={getZIndex('kasa')} />
                )}

                <ConfirmationPopup request={confirmationRequest} onConfirm={handleConfirmTool} onDeny={handleDenyTool} />
            </div>
        </div>
    );
}

export default App;