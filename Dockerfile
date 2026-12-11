FROM node:26-alpine AS builder

WORKDIR /app

# Electron 바이너리 다운로드 불필요 (웹 번들만 필요)
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./
ARG VITE_API_BASE_URL
RUN npm run build

FROM nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
