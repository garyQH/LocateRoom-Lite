FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
COPY server/package.json ./server/
RUN npm ci
COPY apps/web ./apps/web
# 生产同源 wss：/signal 由 Nginx 反代到信令容器
ENV VITE_SIGNAL_URL=
RUN npm run build --workspace=@locate-room/web

FROM nginx:1.27-alpine
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
