# Builds the game, then runs the server that hosts it and online multiplayer.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src ./src
USER node
ENV PORT=8787
EXPOSE 8787
CMD ["node", "--import", "tsx", "server/index.ts"]
