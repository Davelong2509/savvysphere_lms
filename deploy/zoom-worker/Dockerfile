FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY scripts/zoom-worker.mjs ./scripts/
COPY src/features/zoom/policy.ts ./src/features/zoom/
USER node
CMD ["node","scripts/zoom-worker.mjs"]
