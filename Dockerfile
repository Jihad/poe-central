FROM node:24-trixie-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Path of Building uses newer syntax than the LuaJIT in Debian understands, so it is built here from its own source.
FROM base AS luajit
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git make gcc libc6-dev && rm -rf /var/lib/apt/lists/*
ARG LUAJIT=b82d612fe6d4d9901e63cb9fb9d7ddd201b03180
RUN git init -q /src && cd /src && git fetch -q --depth 1 https://github.com/LuaJIT/LuaJIT.git "$LUAJIT" && git checkout -q FETCH_HEAD \
  && make -s -j"$(nproc)" BUILDMODE=static && make -s install DESTDIR=/out && ln -sf "$(basename /out/usr/local/bin/luajit-*)" /out/usr/local/bin/luajit

# Path of Building, the game data in it and the passive pictures. Fetched here, so none of it is in the repository.
FROM base AS engine
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git imagemagick && rm -rf /var/lib/apt/lists/*
COPY --from=luajit /out/usr/local /usr/local
COPY scripts/setup-engine.sh scripts/tree-icons.mjs scripts/
COPY engine engine
RUN mkdir data
ARG POB_VERSION
RUN sh scripts/setup-engine.sh "$POB_VERSION" && rm -rf engine/pob/.git

FROM base AS site
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM base
COPY --from=luajit /out/usr/local /usr/local
RUN install -d -o node -g node /saved
ENV NODE_ENV=production POE_CENTRAL_ONLINE=1 POE_CENTRAL_SAVED=/saved
COPY --from=site /app ./
COPY --from=engine /app/engine engine
COPY --from=engine /app/data/ data/
RUN chown -R node:node .next
USER node
VOLUME /saved
EXPOSE 3737
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3737"]
