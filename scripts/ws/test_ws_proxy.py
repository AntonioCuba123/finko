import asyncio
import websockets
import json

async def test_ws_proxy():
    uri = 'ws://localhost:3001/ws/stream'
    async with websockets.connect(uri) as ws:
        msg = await ws.recv()
        data = json.loads(msg)
        payload = data["payload"]
        count = len(payload) if isinstance(payload, list) else 1
        print(f'Received via proxy: {data["type"]}, indicators: {count}')

        await ws.send(json.dumps({"type": "ping"}))
        pong = await ws.recv()
        print(f'Pong: {pong}')

asyncio.run(test_ws_proxy())