# ---- Build stage ----
FROM node:22-alpine AS build
WORKDIR /app

# Install dependencies (including dev) for the TypeScript build.
COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations
RUN npm run build

# ---- Runtime stage ----
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Only production dependencies in the final image.
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Compiled output + SQL migrations (read at runtime by the migrator).
COPY --from=build /app/dist ./dist
COPY migrations ./migrations

# Run as the unprivileged node user.
USER node

EXPOSE 8080
# Lightweight container healthcheck against the public /health endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]
