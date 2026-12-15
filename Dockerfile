FROM node:24-alpine AS editor
WORKDIR /source
COPY *.html *.css *.js *.mjs editorial-rubric.json LICENSE ./
COPY evaluation/ ./evaluation/
COPY hosting/public-editor-assets.mjs hosting/stage-editor.mjs ./hosting/
RUN node hosting/stage-editor.mjs /editor

FROM node:24-alpine
WORKDIR /app
COPY hosting/package.json hosting/package-lock.json ./hosting/
COPY article-input/package.json article-input/package-lock.json ./article-input/
RUN npm ci --prefix hosting --omit=dev --ignore-scripts --no-audit --no-fund
RUN npm ci --prefix article-input --omit=dev --ignore-scripts --no-audit --no-fund
COPY --from=editor /editor/ ./
COPY _headers ./
COPY evaluation/ ./evaluation/
COPY saved-view.html saved-reviews.mjs saved-review.css ./
COPY hosting/provenance-file.py ./hosting/
COPY article-input/*.mjs ./article-input/
COPY hosting/*.mjs hosting/quota.sql ./hosting/
COPY hosting/schema/ ./hosting/schema/
COPY publisher-sources/schema/ ./publisher-sources/schema/
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "hosting/server.mjs"]
