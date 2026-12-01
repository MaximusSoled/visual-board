FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y \
    ffmpeg \
    python3 \
    curl \
    ca-certificates \
  && curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npm ci --omit=dev && npx playwright install chromium --with-deps

COPY server ./server
RUN mkdir -p /app/downloads && chmod -R 777 /app/downloads /app/server /ms-playwright
ENV PORT=7860
ENV CAPTURE_PORT=7860
EXPOSE 7860

CMD ["node", "server/capture-server.mjs"]
