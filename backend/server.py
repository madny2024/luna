import sys
import asyncio
import os

if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'

import socketio
import uvicorn
from fastapi import FastAPI
import threading
import json
from datetime import datetime
from pathlib import Path
from contextlib import asynccontextmanager
import signal

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

import ada
from kasa_agent import KasaAgent

sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins='*')
app = FastAPI()
app_socketio = socketio.ASGIApp(sio, app)

def signal_handler(sig, frame):
    print(f"\n[SERVER] Caught signal {sig}. Exiting gracefully...")
    if audio_loop:
        try:
            print("[SERVER] Stopping Audio Loop...")
            audio_loop.stop() 
        except:
            pass
    print("[SERVER] Force exiting...")
    os._exit(0)

signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

audio_loop = None
loop_task = None
kasa_agent = KasaAgent()
SETTINGS_FILE = "settings.json"

DEFAULT_SETTINGS = {
    "face_auth_enabled": False, 
    "tool_permissions": {
        "write_file": True,
        "read_directory": True,
        "read_file": True,
        "create_project": True,
        "switch_project": True,
        "list_projects": True,
        "control_light": True,
        "list_smart_devices": True
    },
    "kasa_devices": [], 
    "camera_flipped": False 
}

SETTINGS = DEFAULT_SETTINGS.copy()

def load_settings():
    global SETTINGS
    if os.path.exists(SETTINGS_FILE):
        try:
            with open(SETTINGS_FILE, 'r') as f:
                loaded = json.load(f)
                for k, v in loaded.items():
                    if k == "tool_permissions" and isinstance(v, dict):
                         SETTINGS["tool_permissions"].update(v)
                    else:
                        SETTINGS[k] = v
            print(f"Loaded settings: {SETTINGS}")
        except Exception as e:
            print(f"Error loading settings: {e}")

def save_settings():
    try:
        with open(SETTINGS_FILE, 'w') as f:
            json.dump(SETTINGS, f, indent=4)
        print("Settings saved.")
    except Exception as e:
        print(f"Error saving settings: {e}")

load_settings()

kasa_agent = KasaAgent(known_devices=SETTINGS.get("kasa_devices"))

@app.on_event("startup")
async def startup_event():
    print(f"[SERVER DEBUG] Startup Event Triggered")
    print("[SERVER] Startup: Initializing Kasa Agent...")
    await kasa_agent.initialize()

@app.get("/status")
async def status():
    return {"status": "running", "service": "LUNA Backend"}

@sio.event
async def connect(sid, environ):
    print(f"Client connected: {sid}")
    await sio.emit('status', {'msg': 'Connected to LUNA Backend'}, room=sid)
    await sio.emit('auth_status', {'authenticated': True})

@sio.event
async def disconnect(sid):
    print(f"Client disconnected: {sid}")

@sio.event
async def start_audio(sid, data=None):
    global audio_loop, loop_task
    
    print("Starting Audio Loop...")
    
    device_index = None
    device_name = None
    if data:
        if 'device_index' in data:
            device_index = data['device_index']
        if 'device_name' in data:
            device_name = data['device_name']
            
    print(f"Using input device: Name='{device_name}', Index={device_index}")
    
    if audio_loop:
        if loop_task and (loop_task.done() or loop_task.cancelled()):
             print("Audio loop task appeared finished/cancelled. Clearing and restarting...")
             audio_loop = None
             loop_task = None
        else:
             print("Audio loop already running. Re-connecting client to session.")
             await sio.emit('status', {'msg': 'LUNA Already Running'})
             return

    def on_audio_data(data_bytes):
        asyncio.create_task(sio.emit('audio_data', {'data': list(data_bytes)}))
        
    def on_transcription(data):
        asyncio.create_task(sio.emit('transcription', data))

    def on_tool_confirmation(data):
        print(f"Requesting confirmation for tool: {data.get('tool')}")
        asyncio.create_task(sio.emit('tool_confirmation_request', data))

    def on_project_update(project_name):
        print(f"Sending Project Update: {project_name}")
        asyncio.create_task(sio.emit('project_update', {'project': project_name}))

    def on_device_update(devices):
        print(f"Sending Kasa Device Update: {len(devices)} devices")
        asyncio.create_task(sio.emit('kasa_devices', devices))

    def on_error(msg):
        print(f"Sending Error to frontend: {msg}")
        asyncio.create_task(sio.emit('error', {'msg': msg}))

    def on_mute_toggle(is_muted):
        print(f"[SERVER] LUNA Wake Status Change: {'Sleeping' if is_muted else 'Awake'}")
        asyncio.create_task(sio.emit('mute_status', {'isMuted': is_muted}))

    def on_status_update(state):
        print(f"[SERVER] AI Connection Status: {state}")
        asyncio.create_task(sio.emit('ai_connection_status', {'status': state}))

    try:
        print(f"Initializing AudioLoop with device_index={device_index}")
        audio_loop = ada.AudioLoop(
            video_mode="none", 
            on_audio_data=on_audio_data,
            on_transcription=on_transcription,
            on_tool_confirmation=on_tool_confirmation,
            on_project_update=on_project_update,
            on_device_update=on_device_update,
            on_error=on_error,
            on_mute_toggle=on_mute_toggle,
            on_status_update=on_status_update,
            input_device_index=device_index,
            input_device_name=device_name,
            kasa_agent=kasa_agent
        )
        print("AudioLoop initialized successfully.")

        audio_loop.update_permissions(SETTINGS["tool_permissions"])
        
        if data and data.get('muted', False):
            print("Starting with Audio Paused")
            audio_loop.set_paused(True)

        print("Creating asyncio task for AudioLoop.run()")
        loop_task = asyncio.create_task(audio_loop.run())
        
        def handle_loop_exit(task):
            try:
                task.result()
            except asyncio.CancelledError:
                print("Audio Loop Cancelled")
            except Exception as e:
                print(f"Audio Loop Crashed: {e}")
        
        loop_task.add_done_callback(handle_loop_exit)
        
        print("Emitting 'LUNA Started'")
        await sio.emit('status', {'msg': 'LUNA Started'})
        
    except Exception as e:
        print(f"CRITICAL ERROR STARTING LUNA: {e}")
        import traceback
        traceback.print_exc()
        await sio.emit('error', {'msg': f"Failed to start: {str(e)}"})
        audio_loop = None 

@sio.event
async def stop_audio(sid):
    global audio_loop, loop_task
    
    print("[SERVER] Stopping Audio request received from interface...")
    
    if audio_loop:
        audio_loop.stop() 
        audio_loop = None
        
    if loop_task and not loop_task.done():
        print("[SERVER] Cancelling background task...")
        loop_task.cancel()
        loop_task = None
        
    await sio.emit('status', {'msg': 'LUNA Stopped'})

@sio.event
async def pause_audio(sid):
    global audio_loop
    if audio_loop:
        audio_loop.set_paused(True)
        print("Pausing Audio")
        await sio.emit('status', {'msg': 'Audio Paused'})

@sio.event
async def resume_audio(sid):
    global audio_loop
    if audio_loop:
        audio_loop.set_paused(False)
        print("Resuming Audio")
        await sio.emit('status', {'msg': 'Audio Resumed'})

@sio.event
async def confirm_tool(sid, data):
    request_id = data.get('id')
    confirmed = data.get('confirmed', False)
    if audio_loop:
        audio_loop.resolve_tool_confirmation(request_id, confirmed)

@sio.event
async def shutdown(sid, data=None):
    global audio_loop, loop_task
    if audio_loop:
        audio_loop.stop()
        audio_loop = None
    if loop_task and not loop_task.done():
        loop_task.cancel()
        loop_task = None
    os._exit(0)

@sio.event
async def user_input(sid, data):
    text = data.get('text')
    if not audio_loop or not audio_loop.session:
        return
    if text:
        if audio_loop and audio_loop.project_manager:
            audio_loop.project_manager.log_chat("User", text)
        if audio_loop and hasattr(audio_loop, '_latest_image_payload') and audio_loop._latest_image_payload:
            try:
                await audio_loop.session.send(input=audio_loop._latest_image_payload, end_of_turn=False)
            except Exception as e:
                pass
        await audio_loop.session.send(input=text, end_of_turn=True)

@sio.event
async def video_frame(sid, data):
    image_data = data.get('image')
    if image_data and audio_loop and hasattr(audio_loop, 'send_frame'):
        asyncio.create_task(audio_loop.send_frame(image_data))

@sio.event
async def save_memory(sid, data):
    try:
        messages = data.get('messages', [])
        if not messages: return
        memory_dir = Path("long_term_memory")
        memory_dir.mkdir(exist_ok=True)
        provided_name = data.get('filename')
        if provided_name:
            if not provided_name.endswith('.txt'): provided_name += '.txt'
            filename = memory_dir / Path(provided_name).name 
        else:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = memory_dir / f"memory_{timestamp}.txt"
        with open(filename, 'w', encoding='utf-8') as f:
            for msg in messages:
                f.write(f"[{msg.get('sender', 'Unknown')}]: {msg.get('text', '')}\n")
        await sio.emit('status', {'msg': 'Memory Saved Successfully'})
    except Exception as e:
        await sio.emit('error', {'msg': f"Failed to save memory: {str(e)}"})

@sio.event
async def upload_memory(sid, data):
    try:
        memory_text = data.get('memory', '')
        if not memory_text: return
        if not audio_loop or not audio_loop.session: return
        context_msg = f"System Notification: The user has uploaded a long-term memory file. Please load the following context into your understanding:\n\n{memory_text}"
        await audio_loop.session.send(input=context_msg, end_of_turn=True)
        await sio.emit('status', {'msg': 'Memory Loaded into Context'})
    except Exception as e:
        await sio.emit('error', {'msg': f"Failed to upload memory: {str(e)}"})

@sio.event
async def discover_kasa(sid):
    try:
        devices = await kasa_agent.discover_devices()
        await sio.emit('kasa_devices', devices)
        await sio.emit('status', {'msg': f"Found {len(devices)} Kasa devices"})
        saved_devices = []
        for d in devices:
            saved_devices.append({"ip": d["ip"], "alias": d["alias"], "model": d["model"]})
        SETTINGS["kasa_devices"] = saved_devices
        save_settings()
    except Exception as e:
        await sio.emit('error', {'msg': f"Kasa Discovery Failed: {str(e)}"})

@sio.event
async def control_kasa(sid, data):
    ip = data.get('ip')
    action = data.get('action')
    try:
        success = False
        if action == "on": success = await kasa_agent.turn_on(ip)
        elif action == "off": success = await kasa_agent.turn_off(ip)
        elif action == "brightness":
            val = data.get('value')
            success = await kasa_agent.set_brightness(ip, val)
        elif action == "color":
            h = data.get('value', {}).get('h', 0)
            s = data.get('value', {}).get('s', 100)
            v = data.get('value', {}).get('v', 100)
            success = await kasa_agent.set_color(ip, (h, s, v))
        
        if success:
            await sio.emit('kasa_update', {
                'ip': ip,
                'is_on': True if action == "on" else (False if action == "off" else None),
                'brightness': data.get('value') if action == "brightness" else None,
            })
        else:
             await sio.emit('error', {'msg': f"Failed to control device {ip}"})
    except Exception as e:
         await sio.emit('error', {'msg': f"Kasa Control Error: {str(e)}"})

@sio.event
async def get_settings(sid):
    await sio.emit('settings', SETTINGS)

@sio.event
async def update_settings(sid, data):
    if "tool_permissions" in data:
        SETTINGS["tool_permissions"].update(data["tool_permissions"])
        if audio_loop:
            audio_loop.update_permissions(SETTINGS["tool_permissions"])
            
    if "camera_flipped" in data:
        SETTINGS["camera_flipped"] = data["camera_flipped"]

    save_settings()
    await sio.emit('settings', SETTINGS)

@sio.event
async def get_tool_permissions(sid):
    await sio.emit('tool_permissions', SETTINGS["tool_permissions"])

@sio.event
async def update_tool_permissions(sid, data):
    SETTINGS["tool_permissions"].update(data)
    save_settings()
    if audio_loop:
        audio_loop.update_permissions(SETTINGS["tool_permissions"])
    await sio.emit('tool_permissions', SETTINGS["tool_permissions"])

if __name__ == "__main__":
    uvicorn.run(
        "server:app_socketio", 
        host="127.0.0.1", 
        port=8000, 
        reload=False,
        loop="asyncio"
    )