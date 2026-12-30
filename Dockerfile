ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE}
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node config ./config
COPY --chown=node:node tests ./tests
RUN mkdir -p data && chown node:node data && node --version
USER node
ENV BIND_HOST=0.0.0.0 PORT=8780
EXPOSE 8780
CMD ["node","src/server.mjs"]
