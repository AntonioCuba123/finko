import asyncio
import json
import time
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from ws.manager import manager
from services.data_loader import data_loader
from models.schemas import WSMessage


router = APIRouter()

# Heartbeat interval in seconds
HEARTBEAT_INTERVAL = 25


@router.websocket("/ws/stream")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    conn_id = await manager.connect(websocket)
    hb_task = None

    try:
        # Send initial data
        indicators = data_loader.load_all_indicators()
        await manager.send_init_data(conn_id, indicators)

        # Start heartbeat task
        async def heartbeat():
            while True:
                await asyncio.sleep(HEARTBEAT_INTERVAL)
                try:
                    hb_msg = WSMessage(type="heartbeat", payload={"ts": time.time()})
                    await manager.send_personal_message(conn_id, hb_msg)
                    print(f"[WS] Heartbeat sent to {conn_id}")
                except Exception as e:
                    print(f"[WS] Heartbeat error for {conn_id}: {e}")
                    break

        hb_task = asyncio.create_task(heartbeat())

        # Keep connection alive, handle incoming messages
        while True:
            try:
                data = await websocket.receive_text()
                msg = json.loads(data)

                if msg.get("type") == "ping":
                    pong = WSMessage(type="pong", payload={"message": "pong"})
                    await manager.send_personal_message(conn_id, pong)

            except WebSocketDisconnect:
                break
            except json.JSONDecodeError:
                continue
            except Exception as e:
                print(f"[WS] Error in message loop for {conn_id}: {e}")
                break

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[WS] Connection error for {conn_id}: {e}")
    finally:
        if hb_task is not None:
            hb_task.cancel()
        await manager.disconnect(conn_id)


@router.get("/ws/stats")
async def websocket_stats():
    return {
        "connections": manager.get_connection_count(),
        "timestamp": asyncio.get_event_loop().time(),
    }