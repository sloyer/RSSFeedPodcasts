# X Filtered Stream worker (always-on)
FROM node:20-alpine
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY lib ./lib
COPY workers ./workers

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["node", "workers/twitter-filtered-stream.mjs"]
