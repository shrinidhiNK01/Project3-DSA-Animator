import json
import os
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Optional

import boto3
import redis
from botocore.exceptions import ClientError
from fastapi import Depends, FastAPI, Header, HTTPException
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field

app = FastAPI(title="codeverse-platform-api", version="2.0.0")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
jwt_secret = os.getenv("JWT_SECRET", "change-me")
jwt_exp_minutes = int(os.getenv("JWT_EXPIRE_MINUTES", "30"))
region = os.getenv("AWS_REGION", "ap-south-1")
endpoint_url = os.getenv("AWS_ENDPOINT_URL")

users_table_name = os.getenv("DDB_USERS_TABLE", "codeverse-users")
projects_table_name = os.getenv("DDB_PROJECTS_TABLE", "codeverse-projects")
runs_table_name = os.getenv("DDB_RUNS_TABLE", "codeverse-runs")
s3_bucket = os.getenv("S3_BUCKET", "codeverse-project-files")

runtime_engine_url = os.getenv("RUNTIME_ENGINE_URL", "http://runtime-engine:9000")
redis_url = os.getenv("REDIS_URL", "redis://redis:6379")
redis_client = redis.Redis.from_url(redis_url, decode_responses=True)

dynamodb = boto3.resource("dynamodb", region_name=region, endpoint_url=endpoint_url)
s3_client = boto3.client("s3", region_name=region, endpoint_url=endpoint_url)

users_table = dynamodb.Table(users_table_name)
projects_table = dynamodb.Table(projects_table_name)
runs_table = dynamodb.Table(runs_table_name)


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    language: str
    initial_code: Optional[str] = ""


class RunRequest(BaseModel):
    project_id: str
    language: str
    code: str
    stdin: Optional[str] = None


def now_iso() -> str:
    return datetime.now(UTC).isoformat()


def create_access_token(user_id: str, email: str) -> str:
    exp = datetime.now(UTC) + timedelta(minutes=jwt_exp_minutes)
    payload = {"sub": user_id, "email": email, "exp": exp}
    return jwt.encode(payload, jwt_secret, algorithm="HS256")


def get_current_user(authorization: str = Header(default="")) -> dict[str, Any]:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.replace("Bearer ", "", 1)
    try:
        payload = jwt.decode(token, jwt_secret, algorithms=["HS256"])
    except JWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid token") from exc
    return {"id": payload["sub"], "email": payload["email"], "token": token}


@app.get("/health")
def health():
    return {"status": "ok", "service": "platform-api", "timestamp": now_iso()}


@app.get("/ready")
def ready():
    return {"status": "ready", "service": "platform-api", "timestamp": now_iso()}


@app.post("/api/auth/signup")
def signup(body: SignupRequest):
    user_id = str(uuid.uuid4())
    existing = users_table.get_item(Key={"email": body.email})
    if "Item" in existing:
        raise HTTPException(status_code=409, detail="Email already exists")
    hashed = pwd_context.hash(body.password)
    users_table.put_item(
        Item={
            "email": body.email,
            "id": user_id,
            "password_hash": hashed,
            "plan": "free",
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
    )
    token = create_access_token(user_id=user_id, email=body.email)
    return {"user": {"id": user_id, "email": body.email, "plan": "free"}, "access_token": token}


@app.post("/api/auth/login")
def login(body: LoginRequest):
    result = users_table.get_item(Key={"email": body.email})
    user = result.get("Item")
    if not user or not pwd_context.verify(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(user_id=user["id"], email=user["email"])
    return {"user": {"id": user["id"], "email": user["email"], "plan": user["plan"]}, "access_token": token}


@app.get("/api/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"]}


@app.post("/api/projects")
def create_project(body: ProjectCreateRequest, user: dict[str, Any] = Depends(get_current_user)):
    project_id = str(uuid.uuid4())
    project = {
        "id": project_id,
        "user_id": user["id"],
        "name": body.name,
        "language": body.language,
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    projects_table.put_item(Item=project)
    if body.initial_code:
        s3_client.put_object(
            Bucket=s3_bucket,
            Key=f"projects/{project_id}/main.{body.language}",
            Body=body.initial_code.encode("utf-8"),
            ContentType="text/plain",
        )
    return project


@app.get("/api/projects")
def list_projects(user: dict[str, Any] = Depends(get_current_user)):
    response = projects_table.scan(
        FilterExpression="user_id = :user_id",
        ExpressionAttributeValues={":user_id": user["id"]},
    )
    return response.get("Items", [])


@app.post("/api/run")
def run_code(body: RunRequest, user: dict[str, Any] = Depends(get_current_user)):
    run_id = str(uuid.uuid4())
    run = {
        "id": run_id,
        "user_id": user["id"],
        "project_id": body.project_id,
        "language": body.language,
        "status": "queued",
        "created_at": now_iso(),
    }
    runs_table.put_item(Item=run)
    redis_client.publish(f"run:{run_id}:status", json.dumps({"runId": run_id, "status": "queued"}))
    return {"runId": run_id, "status": "queued", "runtimeEngineUrl": runtime_engine_url}


@app.get("/api/runs/{run_id}")
def get_run(run_id: str, user: dict[str, Any] = Depends(get_current_user)):
    try:
        result = runs_table.get_item(Key={"id": run_id, "user_id": user["id"]})
        item = result.get("Item")
        if not item:
            raise HTTPException(status_code=404, detail="Run not found")
        return item
    except ClientError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
