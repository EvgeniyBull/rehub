FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json package-lock.json openapi.json ./
RUN npm ci --omit=dev
COPY --chown=node:node migrations ./migrations
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
COPY --chown=node:node scripts/db.mjs ./scripts/db.mjs
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV BIND_HOST=0.0.0.0
ENV DB_PATH=/app/data/rehub.sqlite
EXPOSE 3000
CMD ["sh", "-c", "if [ \"$DEMO_DATA\" = true ]; then node scripts/db.mjs seed || exit 1; fi; exec node src/server.mjs"]

