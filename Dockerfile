# ---- build ----
FROM node:18-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ---- runtime ----
FROM node:18-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist/ ./dist/
COPY --from=build /app/src/web/public/ ./dist/web/public/
COPY bin/ ./bin/
COPY config/ ./config/
COPY examples/ ./examples/
# 模板无 lockfile 且 jest 位于 devDependencies（scripts.test = jest），
# 沙箱内需运行 npm test → 必须保留 devDependencies，故用 npm install 而非 --omit=dev
WORKDIR /app/examples/simple-bug
RUN npm install
WORKDIR /app/examples/complex-bug
RUN npm install
WORKDIR /app
ENV NODE_ENV=production
EXPOSE 3000
ENTRYPOINT ["node", "dist/web/server.js"]