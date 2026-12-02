import asyncio
import websockets
import json

async def test_ws_heartbeat():
    uri = 'ws://localhost:8000/ws/stream'
    async with websockets.connect(uri) as ws:
        msg = await ws.recv()
        data = json.loads(msg)
        payload = data["payload"]
        count = len(payload) if isinstance(payload, list) else 1
        print(f'Received: {data["type"]}, indicators: {count}')

        # Wait for heartbeat
        print("Waiting for heartbeat (30s)...")
        for i in range(3):
            msg = await ws.recv()
            data = json.loads(msg)
            print(f'Received: {data["type"]} - {data.get("payload")}')
            await asyncio.sleep(1)

asyncio.run(test_ws_heartbeat())