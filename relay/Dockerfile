# Build context is relay/ (docker build relay/). `import type` from ../../src/contracts.ts is
# erased by Node's type stripping, so that file is not needed at run time.
FROM node:26-alpine
WORKDIR /app/relay
RUN echo '{"type":"module"}' > package.json
COPY src ./src
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "src/main.ts"]
