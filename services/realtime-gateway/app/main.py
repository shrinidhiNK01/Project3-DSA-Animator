import asyncio
import os
import json
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
import redis.asyncio as redis

app = FastAPI(title="codeverse-realtime-gateway")

redis_url = os.getenv("REDIS_URL", "redis://redis:6379")
redis_client = redis.from_url(redis_url, decode_responses=True)

@app.get("/health")
async def health():
    return {"status": "ok", "service": "realtime-gateway"}

@app.websocket("/ws/run/{run_id}")
async def websocket_endpoint(websocket: WebSocket, run_id: str):
    await websocket.accept()
    pubsub = redis_client.pubsub()
    channel_name = f"run:{run_id}:events"
    
    await pubsub.subscribe(channel_name)
    
    try:
        # We need a loop to continuously listen for messages from redis
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
            if message:
                data = message["data"]
                await websocket.send_text(data)
                
                # If we get a completion or error event, we can safely close the socket
                # but it's usually better to let the client close it.
            
            # Allow other tasks to run
            await asyncio.sleep(0.01)
            
    except WebSocketDisconnect:
        print(f"Client disconnected from run {run_id}")
    except Exception as e:
        print(f"Error in websocket for run {run_id}: {e}")
    finally:
        await pubsub.unsubscribe(channel_name)
        await pubsub.close()
