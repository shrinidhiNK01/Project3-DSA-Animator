# CodeVerse Backend (AWS First)

AWS-first backend architecture for CodeVerse 3D IDE.

## Active services

- `services/platform-api`: FastAPI core API (auth, projects, run orchestration)
- `services/runtime-engine`: FastAPI runtime event generator/executor
- `redis`: event fanout and transient queue state
- `localstack`: local AWS emulation for DynamoDB and S3

## Cloud target architecture

- API deployment target: AWS EC2 (Dockerized FastAPI)
- Database: AWS DynamoDB
- Object storage: AWS S3
- Infra as code: Terraform (`infra/terraform`)
- CI/CD: GitHub Actions + Jenkins

## Local setup

1. Copy env files:
   - `cp .env.example .env`
   - `cp services/platform-api/.env.example services/platform-api/.env`
2. Start all local dependencies and AWS bootstrap:
   - `docker compose up -d --build`
3. API endpoint:
   - `http://localhost:8080`
4. Runtime endpoint:
   - `http://localhost:9000`

## Main endpoints

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/projects`
- `GET /api/projects`
- `POST /api/run`
- `GET /api/runs/{run_id}`

## DevOps stack

- Dockerfiles in `services/platform-api` and `services/runtime-engine`
- Terraform modules for EC2/S3/DynamoDB in `infra/terraform`
- Jenkins pipeline in `Jenkinsfile`
- GitHub Actions workflow in `.github/workflows/backend-ci.yml`
