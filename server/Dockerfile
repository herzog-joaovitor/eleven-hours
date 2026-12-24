# Built from the root of the repository, because the server reads the page's road file:
# docker build -f server/Dockerfile .
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /code/server
COPY server/pom.xml .
RUN mvn -q -B dependency:go-offline
COPY web/public/data/roads.json ../web/public/data/
COPY server/src src
# CI runs the tests, against a real database.
RUN mvn -q -B package -DskipTests \
  && java -Djarmode=tools -jar target/server.jar extract --layers --destination /layers

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
COPY --chmod=755 server/health.sh .
RUN useradd --system app
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=60", "-jar", "server.jar"]
