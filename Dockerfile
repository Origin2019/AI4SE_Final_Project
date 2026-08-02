FROM node:18-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --production

COPY dist/ ./dist/
COPY bin/ ./bin/
COPY config/ ./config/

ENV NODE_ENV=production

ENTRYPOINT ["node", "bin/coding-agent"]
CMD ["--help"]