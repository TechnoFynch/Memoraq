# Memoraq

Memoraq is a document knowledge app. Upload files, organize them into projects, and ask questions about a project's documents with retrieval-augmented generation (RAG).

## Features

- Email-verified registration, sign-in, and password reset
- Document upload, processing status, preview, retry, and download
- Projects that group documents
- Project chat backed by Ollama
- Background document processing with BullMQ

## Stack

- Web: Next.js, React, TypeScript
- API and workers: NestJS, TypeScript
- Data: PostgreSQL 17 with pgvector, Drizzle ORM, Redis, BullMQ
- Object storage: RustFS (S3 compatible)
- Document parsing: Docling Serve
- AI: Ollama

## Local setup

### Requirements

- Node.js 20.9 or later and npm
- Docker Engine with the Compose plugin
- Ollama running on the host, with one chat model and one embedding model available

### 1. Install JavaScript dependencies

From the repository root:

```bash
npm ci
```

### 2. Configure the environment

```bash
cp -n .env.example .env
```

The example file contains local development values for the database, Redis, Mailpit, Docling, RustFS, and the web app. `cp -n` leaves an existing `.env` untouched; if you already have one, compare it with `.env.example` and add any missing settings. Change the development secrets before sharing the environment or exposing services beyond your machine.

The default Ollama settings expect Ollama at `http://localhost:11434`, an embedding model named `nomic-embed-text` with 768 dimensions, and a chat model named `llama3.2`. Start Ollama and pull those models before starting the API:

```bash
ollama pull nomic-embed-text
ollama pull llama3.2
```

If you use other model names, update `EMBEDDING_MODEL` and `LANGUAGE_MODEL` in `.env`. Keep `EMBEDDING_DIMENSIONS` in sync with the embedding model's output size.

### 3. Start services, migrate, and run the app

```bash
npm run start:local
```

This single command starts the Compose services, waits for them, applies database migrations, and launches the API and web development servers. Use `Ctrl+C` to stop the two app servers; Docker containers stay running.

Before first upload, create a bucket named `memoraq` in the RustFS console at <http://localhost:9003>, using the access key and secret from `.env`. The API uses the S3 endpoint at `http://localhost:9002`. Docling can take a while to become ready after its container starts.

Open <http://localhost:3000>. The API listens on port 3001 and serves routes under `/api/v1`.

New accounts need email verification. Open the Mailpit inbox at <http://localhost:8025> to use verification and password reset links during local development.
Login JWTs are persisted in browser local storage and restored into application state after a page reload.

The migration enables the PostgreSQL `vector` extension before creating the embeddings table. The configured PostgreSQL image (`pgvector/pgvector:pg17`) includes that extension.

## Local service addresses

| Service | Address |
| --- | --- |
| Web app | <http://localhost:3000> |
| API | <http://localhost:3001> |
| PostgreSQL | `localhost:5434` |
| Redis | `localhost:6381` |
| Docling | <http://localhost:5001> |
| RustFS S3 endpoint | <http://localhost:9002> |
| RustFS console | <http://localhost:9003> |
| Mailpit inbox | <http://localhost:8025> |
| Ollama | <http://localhost:11434> |

## Useful commands

```bash
npm run dev:api       # API in watch mode
npm run dev:web       # Next.js development server
npm run start:local   # services, migrations, API, and web app
npm run db:migrate    # apply checked-in migrations
npm run db:generate   # generate a migration from schema changes
npm run docker:up     # start all Compose services
```

`docker compose down` removes the containers but keeps the named data volumes. `docker compose down -v` also deletes those volumes and their data.

## Notes for deployment

The Compose file is for local development. It does not build or run the web app or API, and its Mailpit, RustFS, and Docling services are local dependencies. A production deployment still needs deployment-specific configuration for TLS, secret management, backups, monitoring, resource limits, and managed or secured service endpoints. Do not use the example credentials in a deployed environment.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
