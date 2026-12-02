import asyncio
import websockets
import json

async def test_ws_proxy_port(port):
    uri = f'ws://localhost:{port}/ws/stream'
    try:
        async with websockets.connect(uri) as ws:
            msg = await ws.recv()
            data = json.loads(msg)
            payload = data["payload"]
            count = len(payload) if isinstance(payload, list) else 1
            print(f'Port {port}: Received {data["type"]}, indicators: {count}')
            return True
    except Exception as e:
        print(f'Port {port}: Error - {e}')
        return False

async def main():
    for port in [3000, 3001]:
        await test_ws_proxy_port(port)

asyncio.run(main())