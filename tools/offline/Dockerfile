# The simulator as a small web server, for a classroom without internet.
# Build it from the root of the project: docker build -f tools/offline/Dockerfile -t simulator .
FROM node:24-alpine AS build
WORKDIR /project
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY index.html tsconfig.json vite.config.ts ./
COPY public public
COPY src src
RUN npx vite build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY tools/offline/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /project/dist /usr/share/nginx/html
EXPOSE 8080
