FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev --registry=https://registry.npmmirror.com

COPY server.js ./
COPY public ./public

# 数据目录（uploads + meta.json），建议挂载卷持久化
RUN mkdir -p /app/data
VOLUME ["/app/data"]

EXPOSE 3000

# 镜像说明（中文）
LABEL org.opencontainers.image.title="SyncBoard 跨设备同步板" \
      org.opencontainers.image.description="手机/电脑互传文字、图片、文件" \
      cn.name="同步板 · SyncBoard"

ENV NODE_ENV=production
CMD ["node", "server.js"]
