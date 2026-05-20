FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server ./server
RUN npm ci --workspace=@locate-room/server && npm run build --workspace=@locate-room/server

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV SIGNAL_PORT=8787
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/server/package.json ./
RUN npm install --omit=dev ws
EXPOSE 8787
CMD ["node", "dist/index.js"]
