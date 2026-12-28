# The jar is the same on every CPU, so it is built once and only the runtime image differs
FROM --platform=$BUILDPLATFORM node:26-slim AS node

FROM --platform=$BUILDPLATFORM eclipse-temurin:25-jdk AS build
# unzip: the Maven wrapper's checksum is for the zip, which it only downloads if it can unpack it
# libatomic1: needed by Node
RUN apt-get update -qq && apt-get install -y -qq unzip libatomic1 >/dev/null && rm -rf /var/lib/apt/lists/*
# Quinoa builds the React frontend during the Maven build, so it needs Node
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
WORKDIR /build
COPY . .
RUN --mount=type=cache,target=/root/.m2 --mount=type=cache,target=/root/.npm \
    ./mvnw -B -q package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /build/target/quarkus-app/ ./
USER 1001
EXPOSE 8080
CMD ["java", "-XX:MaxRAMPercentage=75", "-jar", "quarkus-run.jar"]
