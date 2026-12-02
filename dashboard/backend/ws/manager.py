import asyncio
import json
from typing import Dict, Set, List, Optional
from datetime import datetime
from fastapi import WebSocket
from models.schemas import IndicatorData, WSMessage


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.connection_id_counter = 0
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> str:
        # WebSocket already accepted in endpoint with custom ping settings
        async with self._lock:
            self.connection_id_counter += 1
            conn_id = f"conn_{self.connection_id_counter}"
            self.active_connections[conn_id] = websocket
        print(f"[WS] Client connected: {conn_id} (total: {len(self.active_connections)})")
        return conn_id

    async def disconnect(self, conn_id: str):
        async with self._lock:
            if conn_id in self.active_connections:
                del self.active_connections[conn_id]
        print(f"[WS] Client disconnected: {conn_id} (total: {len(self.active_connections)})")

    async def send_personal_message(self, conn_id: str, message: WSMessage):
        websocket = self.active_connections.get(conn_id)
        if websocket:
            try:
                await websocket.send_text(message.model_dump_json())
            except Exception as e:
                print(f"[WS] Error sending to {conn_id}: {e}")
                await self.disconnect(conn_id)

    async def broadcast(self, message: WSMessage):
        """Broadcast to all connected clients"""
        disconnected = []
        for conn_id, websocket in self.active_connections.items():
            try:
                await websocket.send_text(message.model_dump_json())
            except Exception as e:
                print(f"[WS] Error broadcasting to {conn_id}: {e}")
                disconnected.append(conn_id)

        for conn_id in disconnected:
            await self.disconnect(conn_id)

    async def send_init_data(self, conn_id: str, indicators: List[IndicatorData]):
        """Send initial full dataset to newly connected client"""
        msg = WSMessage(type="init", payload=indicators)
        await self.send_personal_message(conn_id, msg)

    async def send_update(self, indicator_data: IndicatorData):
        """Send single indicator update to all clients"""
        msg = WSMessage(type="update", payload=indicator_data)
        await self.broadcast(msg)

    def get_connection_count(self) -> int:
        return len(self.active_connections)


# Global instance
manager = ConnectionManager()