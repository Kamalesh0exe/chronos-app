# Deployment & Pre-Deployment Guide

> This guide documents infrastructure sizing, memory optimization, hosting considerations, and pre-deployment steps for running **Chronos AI**.

---

## Memory & Hosting Considerations

If you plan to deploy on a lightweight server (like an AWS Free Tier `t2.micro` or `t3.micro` with 1GB RAM):

- **Running MongoDB locally in Docker uses ~250MB–400MB of RAM.**
- **The best solution:** Use **MongoDB Atlas Free Tier (M0 Sandbox)**:
  - **512 MB free cloud storage forever**.
  - **Zero local RAM usage** on your hosting instance.
  - Gives you a connection string:
    ```env
    MONGODB_URL="mongodb+srv://<username>:<password>@cluster0.mongodb.net/aetheris_rag?retryWrites=true&w=majority"
    ```
- **Or, for pure local offline development:**
  - We add `mongo:6.0` to `docker-compose.yml` with memory limits:
    ```yaml
    mongodb:
      image: mongo:6.0
      container_name: enterprise_rag_mongodb
      restart: unless-stopped
      ports:
        - "27017:27017"
      volumes:
        - mongo_storage:/data/db
      command: mongod --wiredTigerCacheSizeGB 0.25
    ```

---

## Essential Pre-Deployment Checklist

### 1. Configure 2GB Swap Memory (Crucial for 1GB RAM Instances)
To prevent out-of-memory (OOM) kills during Python dependency initialization or cross-encoder reranking:

```bash
# Check existing swap
free -h

# Create a 2GB swap file
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# Make swap persistent across reboots
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 2. Environment Configuration
Create a production `.env` file in the root directory:

```env
# Application Settings
PROJECT_NAME="Chronos AI Enterprise"
ENVIRONMENT="production"
ALLOW_ALL_ORIGINS=false
ALLOWED_ORIGINS=["https://yourdomain.com"]

# Qdrant Vector Store
QDRANT_HOST="http://localhost:6333"
QDRANT_COLLECTION="documents"

# MongoDB (Choose Atlas M0 or Local)
# Atlas M0:
# MONGODB_URL="mongodb+srv://<user>:<password>@cluster0.mongodb.net/aetheris_rag?retryWrites=true&w=majority"
# Local:
MONGODB_URL="mongodb://localhost:27017"
MONGODB_DB_NAME="aetheris_rag"

# Security & Authentication
JWT_SECRET_KEY="generate-a-strong-random-64-char-secret-key"
JWT_ALGORITHM="HS256"
ACCESS_TOKEN_EXPIRE_MINUTES=10080

# External LLM Inference (Offloaded to API to save RAM)
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-2.0-flash-lite"
EMBEDDING_MODEL="bge-small-en-v1.5"
```

---

## Service Architecture & Port Map

| Component | Default Port | Internal / Public | Memory Footprint (Approx.) |
|---|---|---|---|
| **FastAPI Backend** | `8001` | Reverse proxied | ~180MB |
| **Next.js Frontend** | `3000` | Reverse proxied | ~120MB (Production Standalone) |
| **Qdrant Vector DB** | `6333` | Internal localhost | ~150MB |
| **MongoDB (Local Docker)** | `27017` | Internal localhost | ~250MB–400MB (Zero if Atlas M0 used) |

---

## Production Nginx Reverse Proxy Example

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    # Frontend UI
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Backend API & SSE Streaming
    location /api/ {
        proxy_pass http://localhost:8001/api/;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # Disable buffering for Server-Sent Events (SSE)
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 600s;
    }
}
```
