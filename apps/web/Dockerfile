FROM node:22-alpine

WORKDIR /workspace
COPY apps/web/package*.json ./apps/web/
COPY packages/contracts ./packages/contracts

WORKDIR /workspace/apps/web
RUN test -f package-lock.json || { echo "ERROR: apps/web/package-lock.json is required for a reproducible image. Run npm install from apps/web on a network-enabled machine and commit the lockfile."; exit 1; } \
    && npm ci --no-audit --no-fund

WORKDIR /workspace
COPY apps/web ./apps/web/
WORKDIR /workspace/apps/web

ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}

EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]
