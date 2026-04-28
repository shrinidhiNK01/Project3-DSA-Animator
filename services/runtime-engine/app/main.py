import os
import uuid
import tempfile
import time
from datetime import datetime, timezone
from typing import Literal, Optional

import redis
import docker
from fastapi import FastAPI, BackgroundTasks
from pydantic import BaseModel

app = FastAPI(title="codeverse-runtime-engine")
redis_client = redis.Redis.from_url(
    os.getenv("REDIS_URL", "redis://redis:6379"), decode_responses=True
)
try:
    docker_client = docker.from_env()
except Exception as e:
    print(f"Warning: Docker not available. Error: {e}")
    docker_client = None

class ExecuteRequest(BaseModel):
    runId: str
    projectId: str
    language: str
    code: str
    stdin: Optional[str] = None


def publish_event(run_id: str, event_type: str, step: int, payload: dict):
    envelope = {
        "type": event_type,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "runId": run_id,
        "step": step,
        "payload": payload,
    }
    redis_client.publish(f"run:{run_id}:events", str(envelope).replace("'", '"'))


def run_code_in_docker(run_id: str, language: str, code: str):
    publish_event(run_id, "run.started", 0, {"language": language})
    
    if not docker_client:
        publish_event(run_id, "run.error", 1, {"error": "Docker is not available on the runtime engine host."})
        return

    # Create temporary directory for code
    work_dir = tempfile.mkdtemp(prefix=f"codeverse_run_{run_id}_")
    
    # Determine image and command
    if language == "python":
        image = "python:3.11-slim"
        file_path = os.path.join(work_dir, "main.py")
        command = ["python", "/workspace/main.py"]
    elif language == "javascript":
        image = "node:20-alpine"
        file_path = os.path.join(work_dir, "main.js")
        command = ["node", "/workspace/main.js"]
    elif language == "cpp":
        image = "gcc:13"
        file_path = os.path.join(work_dir, "main.cpp")
        command = ["sh", "-c", "g++ /workspace/main.cpp -o /workspace/main && /workspace/main"]
    else:
        publish_event(run_id, "run.error", 1, {"error": f"Unsupported language: {language}"})
        return
        
    with open(file_path, "w") as f:
        f.write(code)

    try:
        # Pull image if not exists
        try:
            docker_client.images.get(image)
        except docker.errors.ImageNotFound:
            docker_client.images.pull(image)

        # Run container
        container = docker_client.containers.run(
            image,
            command,
            volumes={work_dir: {"bind": "/workspace", "mode": "rw"}},
            working_dir="/workspace",
            detach=True,
            mem_limit="256m",
            cpu_quota=50000,
            network_disabled=True # Isolated
        )
        
        # Wait for completion (with timeout)
        result = container.wait(timeout=10)
        logs = container.logs().decode("utf-8")
        
        publish_event(run_id, "run.step", 1, {"memoryState": {"stack": [{"codePreview": code[:80]}], "heap": []}})
        
        if result["StatusCode"] != 0:
            publish_event(run_id, "run.error", 2, {"stderr": logs, "exitCode": result["StatusCode"]})
        else:
            publish_event(run_id, "run.completed", 2, {"stdout": logs})
            
        container.remove(force=True)

    except Exception as e:
        publish_event(run_id, "run.error", 2, {"error": str(e)})


@app.get("/health")
def health():
    return {"status": "ok", "service": "runtime-engine", "docker": docker_client is not None}


@app.get("/ready")
def ready():
    return {"status": "ready", "service": "runtime-engine"}


@app.post("/execute")
def execute(payload: ExecuteRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(run_code_in_docker, payload.runId, payload.language, payload.code)
    return {
        "runId": payload.runId,
        "status": "queued_in_engine"
    }
